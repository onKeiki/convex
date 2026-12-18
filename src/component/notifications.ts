import { v } from 'convex/values'
import { internalMutation, internalQuery, mutation } from './_generated/server.js'
import type { QueryCtx } from './_generated/server.js'
import { receipt } from './schema.js'

function verifiedTarget(ctx: QueryCtx, ownerId: string) {
  return ctx.db.query('verifiedIMessage').withIndex('by_owner', q => q.eq('ownerId', ownerId)).unique()
}

export const setVerifiedIMessage = mutation({
  args: { ownerId: v.string(), conversationId: v.union(v.string(), v.null()) },
  returns: v.null(),
  handler: async (ctx, { ownerId, conversationId }) => {
    const target = await verifiedTarget(ctx, ownerId)
    if (conversationId === null) {
      if (target) await ctx.db.delete(target._id)
    } else if (target) await ctx.db.patch(target._id, { conversationId })
    else await ctx.db.insert('verifiedIMessage', { ownerId, conversationId })
  },
})

export const target = internalQuery({
  args: { sessionId: v.id('sessions') },
  handler: async (ctx, { sessionId }) => {
    const session = await ctx.db.get(sessionId)
    if (!session) return null
    const target = await verifiedTarget(ctx, session.ownerId)
    return target ? { conversationId: target.conversationId, title: session.title } : null
  },
})

export const record = internalMutation({
  args: { replyId: v.id('messages'), notification: receipt },
  handler: (ctx, { replyId, notification }) => ctx.db.patch(replyId, { notification }),
})
