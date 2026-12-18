import { createCloudClient } from '@onkeiki/agents/cloud'
import { createMessagingClient } from '@onkeiki/agents/messaging'
import { v } from 'convex/values'
import { internal } from './_generated/api.js'
import { env, internalAction } from './_generated/server.js'
import { runIds } from './schema.js'

async function withTimeout<T>(ms: number, run: (signal: AbortSignal) => Promise<T>) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), ms)
  try { return await run(controller.signal) }
  finally { clearTimeout(timer) }
}

export const run = internalAction({
  args: { ...runIds, text: v.string() },
  handler: async (ctx, { text, ...ids }): Promise<void> => {
    const conversationId = await ctx.runQuery(internal.sessions.conversation, ids)
    if (!conversationId) return
    let ok = false
    try {
      const cloud = createCloudClient({ apiKey: env.KEIKI_API_KEY })
      await withTimeout(480_000, async signal => {
        for await (const event of cloud.streamTurn({
          agentId: env.KEIKI_AGENT_ID, conversationId, messages: [{ role: 'user', content: text }], signal,
        })) {
          await ctx.runMutation(internal.sessions.project, { ...ids, event: event.type === 'text'
            ? event : { type: 'tool', text: `${event.tool.name} · ${event.tool.status}` } })
        }
      })
      ok = true
    } catch (error) {
      console.error('Keiki turn failed', error instanceof Error ? error.message : 'Unknown stream failure')
    }
    await ctx.runMutation(internal.sessions.project, { ...ids, event: { type: 'finish', ok } })
  },
})

export const notify = internalAction({
  args: runIds,
  handler: async (ctx, { sessionId, replyId }): Promise<void> => {
    const apiKey = env.KEIKI_MESSAGING_KEY
    if (!apiKey) return
    const target = await ctx.runQuery(internal.notifications.target, { sessionId })
    if (!target) return
    let notification: 'accepted' | 'queued' | 'delivery_unknown' | 'failed' = 'failed'
    try {
      const receipt = await withTimeout(15_000, signal => createMessagingClient({
        apiKey,
        fetch: ((input, init) => fetch(input, { ...init, signal })) as typeof fetch,
      }).sendMessage({
        target: { conversationId: target.conversationId },
        text: `Your coding session “${target.title}” finished.`,
        idempotencyKey: `keiki-convex-${replyId}-complete`,
      }))
      if (receipt.status && receipt.status !== 'rejected') notification = receipt.status
    } catch { /* A failed notification does not fail the turn. */ }
    await ctx.runMutation(internal.notifications.record, { replyId, notification })
  },
})
