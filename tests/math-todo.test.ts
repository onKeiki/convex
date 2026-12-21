import { expect, spyOn, test } from 'bun:test'
import { convexTest } from 'convex-test'
import { api } from '../examples/math-todo/convex/_generated/api.js'
import { agentId, toolNames } from '../examples/math-todo/convex/keiki.generated.js'
import schema from '../examples/math-todo/convex/schema.js'

function setup() {
  const t = convexTest({ schema, modules: {
    './_generated/api.js': () => import('../examples/math-todo/convex/_generated/api.js'),
    './todos.ts': () => import('../examples/math-todo/convex/todos.js'),
  } })
  const owner = t.withIdentity({ tokenIdentifier: 'issuer|owner' })
  const other = t.withIdentity({ tokenIdentifier: 'other-issuer|owner' })
  return { t, owner, other }
}

test('starts empty, seeds once per owner, and rejects anonymous or cross-owner access', async () => {
  const { t, owner, other } = setup()
  expect(await owner.query(api.todos.list, {})).toEqual([])
  await expect(t.query(api.todos.list, {})).rejects.toThrow('Sign in required')
  await expect(t.mutation(api.todos.seed, {})).rejects.toThrow('Sign in required')
  await owner.mutation(api.todos.seed, {})
  await owner.mutation(api.todos.seed, {})

  const todos = await owner.query(api.todos.list, {})
  expect(todos.map(({ left, operator, right, status }) => [left, operator, right, status])).toEqual([
    [18, '+', 24, 'queued'],
    [17, '*', 13, 'queued'],
    [1000, '-', 376, 'queued'],
  ])
  expect(await other.query(api.todos.list, {})).toEqual([])
  const todoId = todos[0]!._id
  await expect(t.action(api.todos.solve, { todoId })).rejects.toThrow('Sign in required')
  await expect(other.action(api.todos.solve, { todoId })).rejects.toThrow('Todo not found')
})

test('records running, retries a failed invocation, and stores the sandbox answer', async () => {
  const { owner } = setup()
  const previousKey = process.env.KEIKI_API_KEY
  const previousUrl = process.env.KEIKI_PLATFORM_URL
  process.env.KEIKI_API_KEY = 'fixture-key'
  process.env.KEIKI_PLATFORM_URL = 'https://keiki.test'
  let fail = true
  const inputs: unknown[] = []
  const upstream = spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
    inputs.push(JSON.parse(String(init?.body)).input)
    return fail ? Response.json({ error: 'Sandbox unavailable' }, { status: 400 })
      : Response.json({ result: { answer: 42 } })
  })

  try {
    await owner.mutation(api.todos.seed, {})
    const todoId = (await owner.query(api.todos.list, {}))[0]!._id
    const todo = async () => (await owner.query(api.todos.list, {})).find(row => row._id === todoId)
    const solve = () => owner.action(api.todos.solve, { todoId })

    await solve()
    expect(await todo()).toMatchObject({ status: 'error', result: 'Could not solve this todo. Try again.' })

    fail = false
    const success = upstream.getMockImplementation()!
    let signalStarted!: () => void
    let release!: () => void
    const started = new Promise<void>(resolve => { signalStarted = resolve })
    const proceed = new Promise<void>(resolve => { release = resolve })
    upstream.mockImplementationOnce(async (...args) => {
      signalStarted()
      await proceed
      return success(...args)
    })
    const running = solve()
    try {
      await Promise.race([started, running])
      expect(await todo()).toMatchObject({ status: 'running' })
      expect((await todo())?.result).toBeUndefined()
      await solve()
    } finally {
      release()
      await running
    }
    expect(await todo()).toMatchObject({ status: 'done', result: '42' })
    await solve()

    expect(upstream).toHaveBeenCalledTimes(2)
    expect(upstream.mock.calls[0]?.[0]).toBe(
      `https://keiki.test/api/v1/developer/agents/${agentId}/tools/${toolNames['api.tasks.solve']}/invoke`,
    )
    expect(inputs).toEqual([
      { left: 18, operator: '+', right: 24 },
      { left: 18, operator: '+', right: 24 },
    ])
  } finally {
    upstream.mockRestore()
    if (previousKey === undefined) delete process.env.KEIKI_API_KEY
    else process.env.KEIKI_API_KEY = previousKey
    if (previousUrl === undefined) delete process.env.KEIKI_PLATFORM_URL
    else process.env.KEIKI_PLATFORM_URL = previousUrl
  }
})
