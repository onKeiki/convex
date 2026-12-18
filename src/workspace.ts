import { mutationGeneric, queryGeneric } from 'convex/server'
import type { Auth } from 'convex/server'
import { ConvexError, v } from 'convex/values'
import type { ComponentApi } from './component/_generated/component.js'

async function ownerId(ctx: { auth: Auth }) {
  const identity = await ctx.auth.getUserIdentity()
  if (!identity) throw new ConvexError('Sign in required')
  return identity.tokenIdentifier
}

export function workspace(component: ComponentApi) {
  return {
    list: queryGeneric({
      args: {},
      handler: async ctx => ctx.runQuery(component.sessions.list, { ownerId: await ownerId(ctx) }),
    }),
    create: mutationGeneric({
      args: { title: v.string() },
      handler: async (ctx, args) => ctx.runMutation(component.sessions.create, { ...args, ownerId: await ownerId(ctx) }),
    }),
    messages: queryGeneric({
      args: { sessionId: v.string() },
      handler: async (ctx, args) => ctx.runQuery(component.sessions.messages, { ...args, ownerId: await ownerId(ctx) }),
    }),
    send: mutationGeneric({
      args: { sessionId: v.string(), text: v.string() },
      handler: async (ctx, args) => ctx.runMutation(component.sessions.send, { ...args, ownerId: await ownerId(ctx) }),
    }),
  }
}
