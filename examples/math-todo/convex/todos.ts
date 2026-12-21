import { createKeikiConvex } from '@onkeiki/convex'
import type { Auth } from 'convex/server'
import { v } from 'convex/values'
import { internal } from './_generated/api.js'
import type { Id } from './_generated/dataModel.js'
import { action, internalMutation, mutation, query } from './_generated/server.js'
import type { MutationCtx, QueryCtx } from './_generated/server.js'
import { agentId, toolNames, type AgentTools } from './keiki.generated.js'

const keiki = createKeikiConvex<AgentTools>({ agentId, toolNames })

type Equation = AgentTools['api.tasks.solve']['input']

const equations: Equation[] = [
  { left: 18, operator: '+', right: 24 },
  { left: 17, operator: '*', right: 13 },
  { left: 1000, operator: '-', right: 376 },
]

async function requireOwner(auth: Auth) {
  const identity = await auth.getUserIdentity()
  if (!identity) throw new Error('Sign in required')
  return identity.tokenIdentifier
}

function ownerTodos(ctx: QueryCtx, ownerId: string) {
  return ctx.db.query('todos').withIndex('by_owner', q => q.eq('ownerId', ownerId))
}

async function ownedTodo(ctx: MutationCtx, ownerId: string, todoId: Id<'todos'>) {
  const todo = await ctx.db.get('todos', todoId)
  if (!todo || todo.ownerId !== ownerId) throw new Error('Todo not found')
  return todo
}

export const list = query({
  args: {},
  handler: async ctx => ownerTodos(ctx, await requireOwner(ctx.auth)).collect(),
})

export const seed = mutation({
  args: {},
  handler: async ctx => {
    const ownerId = await requireOwner(ctx.auth)
    if (await ownerTodos(ctx, ownerId).first()) return
    for (const equation of equations) {
      await ctx.db.insert('todos', { ownerId, ...equation, status: 'queued' })
    }
  },
})

export const setStatus = internalMutation({
  args: {
    todoId: v.id('todos'),
    ownerId: v.string(),
    status: v.union(v.literal('running'), v.literal('error')),
    result: v.optional(v.string()),
  },
  handler: async (ctx, { todoId, ownerId, status, result }): Promise<Equation | null> => {
    const todo = await ownedTodo(ctx, ownerId, todoId)
    if (status === 'running' && todo.status !== 'queued' && todo.status !== 'error') return null
    await ctx.db.patch('todos', todoId, { status, result })
    const { left, operator, right } = todo
    return { left, operator, right }
  },
})

export const completeTodo = internalMutation({
  args: { todoId: v.id('todos'), ownerId: v.string(), answer: v.number() },
  handler: async (ctx, { todoId, ownerId, answer }) => {
    await ownedTodo(ctx, ownerId, todoId)
    await ctx.db.patch('todos', todoId, { status: 'done', result: String(answer) })
  },
})

export const solve = action({
  args: { todoId: v.id('todos') },
  handler: async (ctx, { todoId }): Promise<void> => {
    const ownerId = await requireOwner(ctx.auth)
    const equation = await ctx.runMutation(internal.todos.setStatus, { todoId, ownerId, status: 'running' })
    if (!equation) return

    try {
      const { answer } = await keiki.invoke(ctx, 'api.tasks.solve', equation)
      await ctx.runMutation(internal.todos.completeTodo, { todoId, ownerId, answer })
    } catch {
      await ctx.runMutation(internal.todos.setStatus, {
        todoId, ownerId, status: 'error', result: 'Could not solve this todo. Try again.',
      })
    }
  },
})
