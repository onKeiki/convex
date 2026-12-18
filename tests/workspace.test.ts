import { afterAll, afterEach, beforeEach, expect, spyOn, test } from 'bun:test'
import { convexTest } from 'convex-test'
import { api } from '../example/convex/_generated/api.js'
import type { ComponentApi } from '../src/component/_generated/component.js'
import schema from '../src/component/schema.js'

const env = { KEIKI_API_KEY: 'fixture-key', KEIKI_AGENT_ID: 'fixture-agent', KEIKI_MESSAGING_KEY: 'fixture-messaging' }
const originalEnv = { ...process.env }
const originalFetch = Object.getOwnPropertyDescriptor(globalThis, 'fetch')!
afterAll(() => Object.defineProperty(globalThis, 'fetch', originalFetch))
beforeEach(() => Object.assign(process.env, env))
afterEach(() => {
  for (const key of Object.keys(env)) {
    if (originalEnv[key] === undefined) delete process.env[key]
    else process.env[key] = originalEnv[key]
  }
})

function setup(loadWorker = () => import('../src/component/worker.js')) {
  const t = convexTest({ modules: {
    './_generated/api.js': () => import('../example/convex/_generated/api.js'),
    './workspace.ts': () => import('../example/convex/workspace.js'),
  } })
  const component = t.registerComponent<ComponentApi>('keiki', schema, {
    './_generated/api.ts': () => import('../src/component/_generated/api.js'),
    './sessions.ts': () => import('../src/component/sessions.js'),
    './notifications.ts': () => import('../src/component/notifications.js'),
    './worker.ts': loadWorker,
  })
  return { t, component, owner: t.withIdentity({ tokenIdentifier: 'issuer|owner' }) }
}

function stream(complete: boolean) {
  const wire = [
    { keiki: { tool: { id: 'tool-1', name: 'workspace_command', status: 'started' } } },
    { choices: [{ delta: { content: 'Streaming ✓' } }] },
    ...(complete ? [{ choices: [{ finish_reason: 'stop' }] }] : []),
  ].map(event => `data: ${JSON.stringify(event)}\r\n\r\n`).join('')
    + (complete ? 'data: [DONE]\r\n\r\n' : '')
  const bytes = new TextEncoder().encode(wire)
  return new Response(new ReadableStream({ start(controller) {
    for (let i = 0; i < bytes.length; i += 3) controller.enqueue(bytes.slice(i, i + 3))
    controller.close()
  } }), { headers: { 'content-type': 'text/event-stream' } })
}

test('host functions authenticate and scope reads and writes by verified identity', async () => {
  const { t, owner } = setup()
  const another = t.withIdentity({ tokenIdentifier: 'other-issuer|owner' })
  const sessionId = await owner.mutation(api.workspace.create, { title: 'Project' })
  expect(await owner.query(api.workspace.list, {})).toEqual([{ _id: sessionId, title: 'Project', status: 'idle' }])
  expect(await another.query(api.workspace.list, {})).toEqual([])
  await expect(t.query(api.workspace.list, {})).rejects.toThrow('Sign in required')
  await expect(another.query(api.workspace.messages, { sessionId })).rejects.toThrow('Session not found')
  await expect(another.mutation(api.workspace.send, { sessionId, text: 'Task' })).rejects.toThrow('Session not found')
})

test('a failed scheduled action releases the session for the next send', async () => {
  let crash = true
  const { t, owner } = setup(async () => {
    if (crash) throw new Error('Action stopped before recording completion')
    return import('../src/component/worker.js')
  })
  const sessionId = await owner.mutation(api.workspace.create, { title: 'Project' })
  const fetch = globalThis.fetch
  globalThis.fetch = async () => stream(true)
  const log = spyOn(console, 'error').mockImplementation(() => {})
  try {
    await owner.mutation(api.workspace.send, { sessionId, text: 'Interrupted task' })
    await t.finishAllScheduledFunctions(() => {})
    expect((await owner.query(api.workspace.list, {}))[0].status).toBe('error')
    crash = false
    await owner.mutation(api.workspace.send, { sessionId, text: 'Next task' })
    await t.finishAllScheduledFunctions(() => {})
    expect((await owner.query(api.workspace.list, {}))[0].status).toBe('ready')
  } finally {
    globalThis.fetch = fetch
    log.mockRestore()
  }
})

test('projects fragmented SSE, reuses a server conversation, and marks incomplete turns as errors', async () => {
  const { t, owner } = setup()
  const sessionId = await owner.mutation(api.workspace.create, { title: 'Project' })
  const conversations: (string | null)[] = []
  const fetch = globalThis.fetch
  globalThis.fetch = async (_, init) => {
    conversations.push(new Headers(init?.headers).get('x-conversation-id'))
    return stream(conversations.length === 1)
  }
  const log = spyOn(console, 'error').mockImplementation(() => {})
  try {
    await owner.mutation(api.workspace.send, { sessionId, text: 'First task' })
    await t.finishAllScheduledFunctions(() => {})
    expect((await owner.query(api.workspace.list, {}))[0].status).toBe('ready')
    expect((await owner.query(api.workspace.messages, { sessionId })).map(m => m.text).sort()).toEqual(
      ['First task', 'Streaming ✓', 'workspace_command · started'],
    )
    await owner.mutation(api.workspace.send, { sessionId, text: 'Second task' })
    await t.finishAllScheduledFunctions(() => {})
    expect((await owner.query(api.workspace.list, {}))[0].status).toBe('error')
    expect(conversations[0]).toMatch(/^[a-f0-9]{32}$/)
    expect(conversations).toEqual([conversations[0], conversations[0]])
    const replies = (await owner.query(api.workspace.messages, { sessionId })).filter(message => message.role === 'agent')
    expect(replies.map(reply => reply.text)).toContain(
      'Streaming ✓\n\nThe run did not complete. Check server logs before retrying.',
    )
  } finally {
    globalThis.fetch = fetch
    log.mockRestore()
  }
})

test.each(['queued', 'rejected'] as const)('pings only the verified owner and handles a %s receipt independently', async status => {
  const { t, component, owner } = setup()
  const sessionId = await owner.mutation(api.workspace.create, { title: 'Project' })
  await t.mutation(component.notifications.setVerifiedIMessage, { ownerId: 'issuer|owner', conversationId: 'verified' })
  await t.mutation(component.notifications.setVerifiedIMessage, { ownerId: 'issuer|other', conversationId: 'wrong' })
  const requests: { url: string; target: unknown; key: string | null; hasSignal: boolean }[] = []
  const fetch = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith('/chat/completions')) return stream(true)
    requests.push({
      url: String(url),
      target: JSON.parse(String(init?.body)).target,
      key: new Headers(init?.headers).get('Idempotency-Key'),
      hasSignal: init?.signal instanceof AbortSignal,
    })
    return Response.json({ status }, { status: status === 'queued' ? 202 : 503 })
  }
  try {
    await owner.mutation(api.workspace.send, { sessionId, text: 'First task' })
    await t.finishAllScheduledFunctions(() => {})
    const reply = (await owner.query(api.workspace.messages, { sessionId })).find(m => m.role === 'agent')
    expect(reply?.notification).toBe(status === 'queued' ? 'queued' : 'failed')
    expect(requests).toEqual([{
      url: 'https://onkeiki.com/api/v1/developer/messaging/messages',
      target: { conversationId: 'verified' },
      key: `keiki-convex-${reply?._id}-complete`,
      hasSignal: true,
    }])
    expect((await owner.query(api.workspace.list, {}))[0].status).toBe('ready')
    await t.mutation(component.notifications.setVerifiedIMessage, { ownerId: 'issuer|owner', conversationId: null })
    await owner.mutation(api.workspace.send, { sessionId, text: 'After opting out' })
    await t.finishAllScheduledFunctions(() => {})
    expect(requests).toHaveLength(1)
  } finally {
    globalThis.fetch = fetch
  }
})
