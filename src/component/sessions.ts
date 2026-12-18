import { ConvexError, v } from 'convex/values'
import { internal } from './_generated/api.js'
import type { Doc, Id } from './_generated/dataModel.js'
import { env, internalMutation, internalQuery, mutation, query } from './_generated/server.js'
import type { QueryCtx } from './_generated/server.js'
import { receipt, role, runIds, status } from './schema.js'

async function ownedSession(ctx: QueryCtx, ownerId: string, sessionId: Id<'sessions'>) {
  const session = await ctx.db.get(sessionId)
  if (!session || session.ownerId !== ownerId) throw new ConvexError('Session not found')
  return session
}

async function sessionStatus(ctx: QueryCtx, session: Doc<'sessions'>): Promise<Doc<'sessions'>['status']> {
  if (session.status !== 'running') return session.status
  if (!session.activeJobId) {
    const reply = session.activeReplyId && await ctx.db.get(session.activeReplyId)
    return reply && Date.now() - reply._creationTime < 600_000 ? 'running' : 'error'
  }
  const job = await ctx.db.system.get('_scheduled_functions', session.activeJobId)
  return job?.state.kind === 'pending' || job?.state.kind === 'inProgress' ? 'running' : 'error'
}

export const list = query({
  args: { ownerId: v.string() },
  returns: v.array(v.object({ _id: v.id('sessions'), title: v.string(), status })),
  handler: async (ctx, { ownerId }) => {
    const sessions = await ctx.db.query('sessions')
      .withIndex('by_owner', q => q.eq('ownerId', ownerId)).order('desc').take(50)
    return Promise.all(sessions.map(async session => ({
      _id: session._id, title: session.title, status: await sessionStatus(ctx, session),
    })))
  },
})

export const create = mutation({
  args: { ownerId: v.string(), title: v.string() },
  returns: v.id('sessions'),
  handler: (ctx, { ownerId, title }) => {
    title = title.trim()
    if (!title || title.length > 120) throw new ConvexError('Invalid title')
    return ctx.db.insert('sessions', {
      ownerId, title, status: 'idle', conversationId: crypto.randomUUID().replaceAll('-', ''),
    })
  },
})

export const messages = query({
  args: { ownerId: v.string(), sessionId: v.id('sessions') },
  returns: v.array(v.object({ _id: v.id('messages'), role, text: v.string(), notification: v.optional(receipt) })),
  handler: async (ctx, { ownerId, sessionId }) => {
    await ownedSession(ctx, ownerId, sessionId)
    const messages = await ctx.db.query('messages').withIndex('by_session', q => q.eq('sessionId', sessionId))
      .order('desc').take(100)
    return messages.reverse().map(({ _id, role, text, notification }) => ({ _id, role, text, notification }))
  },
})

export const send = mutation({
  args: { ownerId: v.string(), sessionId: v.id('sessions'), text: v.string() },
  returns: v.null(),
  handler: async (ctx, { ownerId, sessionId, text }) => {
    const session = await ownedSession(ctx, ownerId, sessionId)
    if (await sessionStatus(ctx, session) === 'running') throw new ConvexError('Session busy')
    text = text.trim()
    if (!text || text.length > 2000) throw new ConvexError('Invalid message')
    await ctx.db.insert('messages', { sessionId, role: 'user', text })
    const replyId = await ctx.db.insert('messages', { sessionId, role: 'agent', text: '' })
    const activeJobId = await ctx.scheduler.runAfter(0, internal.worker.run, { sessionId, replyId, text })
    await ctx.db.patch(sessionId, { status: 'running', activeReplyId: replyId, activeJobId })
  },
})

async function activeSession(ctx: QueryCtx, sessionId: Id<'sessions'>, replyId: Id<'messages'>) {
  const session = await ctx.db.get(sessionId)
  return session?.status === 'running' && session.activeReplyId === replyId ? session : null
}

export const conversation = internalQuery({
  args: runIds,
  handler: async (ctx, { sessionId, replyId }) => (await activeSession(ctx, sessionId, replyId))?.conversationId ?? null,
})

export const project = internalMutation({
  args: { ...runIds, event: v.union(
    v.object({ type: v.literal('text'), text: v.string() }),
    v.object({ type: v.literal('tool'), text: v.string() }),
    v.object({ type: v.literal('finish'), ok: v.boolean() }),
  ) },
  handler: async (ctx, { sessionId, replyId, event }) => {
    if (!await activeSession(ctx, sessionId, replyId)) return
    switch (event.type) {
      case 'text': await ctx.db.patch(replyId, { text: event.text }); break
      case 'tool': await ctx.db.insert('messages', { sessionId, role: 'event', text: event.text }); break
      case 'finish':
        await ctx.db.patch(sessionId, { status: event.ok ? 'ready' : 'error', activeReplyId: undefined, activeJobId: undefined })
        if (!event.ok) {
          const notice = 'The run did not complete. Check server logs before retrying.'
          const reply = await ctx.db.get(replyId)
          await ctx.db.patch(replyId, { text: reply?.text ? `${reply.text}\n\n${notice}` : notice })
        } else if (env.KEIKI_MESSAGING_KEY) {
          await ctx.scheduler.runAfter(0, internal.worker.notify, { sessionId, replyId })
        }
    }
  },
})
