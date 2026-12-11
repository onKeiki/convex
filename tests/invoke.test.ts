import { expect, spyOn, test } from 'bun:test'
import type { UserIdentity } from 'convex/server'
import { createKeikiConvex } from '@onkeiki/convex'

const keiki = createKeikiConvex<{
  'api.greet': { input: { name: string }; output: { message: string } }
}>({
  agentId: 'agent-1',
  toolNames: { 'api.greet': 'greet' },
  apiKey: ' test-key\n',
  platformUrl: 'https://keiki.test',
})

const ctx = (identity: UserIdentity | null) => ({ auth: { getUserIdentity: async () => identity } })
const identity = (issuer: string): UserIdentity => ({ issuer, subject: 'user', tokenIdentifier: `${issuer}|user` })

test('anonymous actions never send an upstream request', async () => {
  const upstream = spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ result: {} }))
  try {
    await expect(keiki.invoke(ctx(null), 'api.greet', { name: 'Ada' })).rejects.toThrow()
    expect(upstream).not.toHaveBeenCalled()
  } finally {
    upstream.mockRestore()
  }
})

test('uses the generated tool name and scopes repeated calls by Convex identity', async () => {
  const requests: { userId: string; input: unknown }[] = []
  const upstream = spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
    requests.push(JSON.parse(String(init?.body)))
    return Response.json({ result: { message: 'Hello Ada' } })
  })
  try {
    const input = { name: 'Ada', userId: 'caller-supplied' }
    const first = ctx(identity('https://auth-a.test'))
    const second = ctx(identity('https://auth-b.test'))
    expect(await keiki.invoke(first, 'api.greet', input)).toEqual({ message: 'Hello Ada' })
    await keiki.invoke(second, 'api.greet', input)
    await keiki.invoke(first, 'api.greet', input)

    expect(upstream).toHaveBeenCalledTimes(3)
    expect(upstream.mock.calls[0]?.[0]).toBe('https://keiki.test/api/v1/developer/agents/agent-1/tools/greet/invoke')
    expect(new Headers(upstream.mock.calls[0]?.[1]?.headers).get('Authorization')).toBe('Bearer test-key')
    expect(requests[0]?.input).toEqual(input)
    expect(requests[0]?.userId).toMatch(/^cvx_[0-9a-f]{56}$/)
    expect(requests[0]?.userId).toBe(requests[2]?.userId)
    expect(requests[0]?.userId).not.toBe(requests[1]?.userId)
  } finally {
    upstream.mockRestore()
  }
})
