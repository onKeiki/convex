# Keiki for Convex

Call a synced Keiki tool from an authenticated Convex action. The generated
manifest supplies the tool names and TypeScript input and output types.

```sh
npm install @onkeiki/convex @onkeiki/agents@^0.2.1 effect@^4.2.1
keiki codegen --agent <agent-ref> --output convex/keiki.generated.ts
```

Run codegen with a Keiki key that has `agents:read` and `tools:read`. Give the
Convex deployment a server-side `KEIKI_API_KEY` with `tools:write` for the agent
under **Settings → Environment Variables** in the Convex dashboard.
Set `KEIKI_PLATFORM_URL` for a self-hosted platform.

For an agent with a synced `api.greet` tool that takes a name:

```ts
import { createKeikiConvex } from '@onkeiki/convex'
import { v } from 'convex/values'
import { action } from './_generated/server'
import { agentId, toolNames, type AgentTools } from './keiki.generated'

const keiki = createKeikiConvex<AgentTools>({ agentId, toolNames })

export const greet = action({
  args: { name: v.string() },
  handler: (ctx, input) => keiki.invoke(ctx, 'api.greet', input),
})
```

Configure [Convex authentication](https://docs.convex.dev/auth) for your app.
The adapter derives a stable Keiki user ID from the caller's verified Convex
`tokenIdentifier`. An auth issuer change produces a new Keiki user ID. Other
Keiki integrations share the same tool state only if they use the same derived
ID. Use one action per tool to validate the action arguments and apply any
application-specific permissions before invoking it.

## Development

After `@onkeiki/agents@0.2.1` is available on npm, run these commands with Bun.

```sh
bun install
bun run build
bun run check-types
bun run lint
bun test
```
