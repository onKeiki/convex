import { invokeSyncedTool } from '@onkeiki/agents/cloud'
import type { Auth } from 'convex/server'

export { workspace } from './workspace.js'

/** Bind the generated types and tool names for one agent to a Convex action. */
export function createKeikiConvex<Tools extends { [Path in keyof Tools]: { input: unknown; output: unknown } }>(options: {
  readonly agentId: string
  readonly toolNames: { readonly [Path in keyof Tools]: string }
  readonly apiKey?: string
  readonly platformUrl?: string
}) {
  return {
    async invoke<Path extends Extract<keyof Tools, string>>(
      ctx: { readonly auth: Auth },
      path: Path,
      input: NoInfer<Tools[Path]['input']>,
    ): Promise<Tools[Path]['output']> {
      const identity = await ctx.auth.getUserIdentity()
      if (!identity) throw new Error('Authentication required to invoke a Keiki tool')
      const name = Object.hasOwn(options.toolNames, path) ? options.toolNames[path] : undefined
      if (!name) throw new Error('Unknown Keiki tool path')
      const apiKey = (options.apiKey ?? process.env.KEIKI_API_KEY)?.trim()
      if (!apiKey) throw new Error('Set KEIKI_API_KEY in the Convex deployment')

      // A 224-bit prefix of the issuer-scoped identifier fits Keiki's 60-character userId limit.
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(identity.tokenIdentifier))
      const userId = 'cvx_' + Array.from(new Uint8Array(digest, 0, 28), (byte) => byte.toString(16).padStart(2, '0')).join('')
      // SAFETY: The generated types and tool names describe the same synced agent manifest.
      return await invokeSyncedTool({
        agentId: options.agentId, name, userId, input, apiKey,
        platformUrl: options.platformUrl ?? process.env.KEIKI_PLATFORM_URL,
      }) as Tools[Path]['output']
    },
  }
}
