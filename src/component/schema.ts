import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

export const receipt = v.union(v.literal('accepted'), v.literal('queued'),
  v.literal('delivery_unknown'), v.literal('failed'))
export const status = v.union(v.literal('idle'), v.literal('running'), v.literal('ready'), v.literal('error'))
export const role = v.union(v.literal('user'), v.literal('agent'), v.literal('event'))
export const runIds = { sessionId: v.id('sessions'), replyId: v.id('messages') }

export default defineSchema({
  sessions: defineTable({
    ownerId: v.string(),
    title: v.string(),
    conversationId: v.string(),
    activeReplyId: v.optional(v.id('messages')),
    activeJobId: v.optional(v.id('_scheduled_functions')),
    status,
  }).index('by_owner', ['ownerId']),
  messages: defineTable({
    sessionId: v.id('sessions'),
    role,
    text: v.string(),
    notification: v.optional(receipt),
  }).index('by_session', ['sessionId']),
  verifiedIMessage: defineTable({
    ownerId: v.string(),
    conversationId: v.string(),
  }).index('by_owner', ['ownerId']),
})
