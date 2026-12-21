import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

export const todoStatus = v.union(v.literal('queued'), v.literal('running'), v.literal('done'), v.literal('error'))

export default defineSchema({
  todos: defineTable({
    ownerId: v.string(),
    left: v.number(),
    operator: v.union(v.literal('+'), v.literal('-'), v.literal('*')),
    right: v.number(),
    status: todoStatus,
    result: v.optional(v.string()),
  }).index('by_owner', ['ownerId']),
})
