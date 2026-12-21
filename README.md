# Keiki for Convex

Stream Keiki agent turns into Convex, or call a synced Keiki tool from an
authenticated action.

## Realtime workspace

Install `@onkeiki/convex` with Convex 1.49 or later and a version of
`@onkeiki/agents` that exposes `streamTurn()` and `createMessagingClient()`.
Install the component in your app's `convex/convex.config.ts`:

```ts
import { defineApp } from 'convex/server'
import { v } from 'convex/values'
import keiki from '@onkeiki/convex/convex.config'

const app = defineApp({ env: {
  KEIKI_API_KEY: v.string(),
  KEIKI_AGENT_ID: v.string(),
  KEIKI_MESSAGING_KEY: v.optional(v.string()),
} })
app.use(keiki, { env: {
  KEIKI_API_KEY: app.env.KEIKI_API_KEY,
  KEIKI_AGENT_ID: app.env.KEIKI_AGENT_ID,
  KEIKI_MESSAGING_KEY: app.env.KEIKI_MESSAGING_KEY,
} })
export default app
```

Set `KEIKI_AGENT_ID` and `KEIKI_API_KEY` in the Convex deployment, enable the
agent's API gateway, and grant the key `agents:chat`. Configure Convex JWT
authentication. Export the authenticated functions in `convex/workspace.ts`:

```ts
import { workspace } from '@onkeiki/convex'
import { components } from './_generated/api'

export const { list, create, messages, send } = workspace(components.keiki)
```

Create a session with `useMutation(api.workspace.create)`, send with
`useMutation(api.workspace.send)({ sessionId, text })`, and subscribe with
`useQuery(api.workspace.messages, { sessionId })`. See the
[three-file recipe](./example) for a React frontend. In your TanStack Start
route, register the page with `createFileRoute('/')({ component: WorkspacePage })`.
Keiki runs the agent; Convex projects text and tool progress. Only one turn per
session can run at a time. An incomplete stream marks the session as an error.

For optional iMessage completion pings, set `KEIKI_MESSAGING_KEY` with
`messaging:write` and access to an eligible line. In your trusted server-side
account-linking flow, call
`ctx.runMutation(components.keiki.notifications.setVerifiedIMessage, { ownerId, conversationId })`
after verification and explicit opt-in. Use the verified Convex identity's
`tokenIdentifier` as `ownerId`, and pass `conversationId: null` to remove a
mapping. Never expose this mutation to the browser or use a destination from a
prompt. A ping failure does not fail the turn, and acceptance is not delivery.

## Invoke a synced tool

The generated manifest supplies the tool names and TypeScript input and output
types.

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

See the [Math Todo example](./examples/math-todo) for sandboxed arithmetic
with reactive Convex status and results.

## Development

After `@onkeiki/agents@0.2.1` is available on npm, run these commands with Bun.

```sh
bun install
bun run build
bun run check-types
bun run lint
bun test
bun run check-example
```

To regenerate the checked-in bindings against a local Convex backend, run
`CONVEX_AGENT_MODE=anonymous bunx convex dev`, and set the required
`KEIKI_API_KEY` and `KEIKI_AGENT_ID` with `bunx convex env set` on that local
deployment. Dummy values are sufficient for generation.
