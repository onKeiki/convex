# Math Todo with Convex

This recipe calls a synced Keiki sandbox tool through `createKeikiConvex`.
Convex owns the todo list: the React page subscribes to each equation's status
and result, and the list persists across reloads.

1. Start with a React app connected to a Convex deployment with
   [Convex authentication](https://docs.convex.dev/auth). Install
   `@onkeiki/convex`, the compatible `@onkeiki/agents` and `effect` versions
   listed in the [package README](../../README.md#invoke-a-synced-tool), and the
   Keiki CLI.
2. Copy `keiki.config.ts` and `keiki/tasks.ts` into the app. Copy
   `convex/todos.ts` and add the example's `todos` table and `todoStatus` export
   to the app's `convex/schema.ts`. Use your app's Convex-generated bindings.
3. From the app root, with a Keiki API key authorized to sync the development
   agent and read its tools, sync the agent created by `Agent.create` and
   generate the tool manifest:

   ```sh
   bun -e 'import { agent } from "./keiki.config.ts"; console.log(await agent.sync())'
   keiki codegen --agent <agent-ref> --output convex/keiki.generated.ts
   ```

   Use the agent reference returned by sync. Codegen replaces the checked-in
   manifest stub, which only supports local type checking. Set a server-side
   `KEIKI_API_KEY` with `tools:write` for the agent in your Convex deployment.
   For a self-hosted platform, set `KEIKI_PLATFORM_URL` for the CLI and Convex.
4. Copy `src/routes/index.tsx` and `todo.css` into the app and render
   `MathTodoPage` under the authenticated Convex provider. From the app root,
   run `bunx convex dev` and start your React app's dev server. Sign in, click
   **Add example todos**, then **Solve todos**.

The browser solves queued or failed todos one at a time to avoid overlapping
Keiki calls for the same user. Each action claims the caller's todo, invokes
`api.tasks.solve` in the sandbox, then runs the internal `completeTodo`
mutation to save the answer. If the call fails, the todo shows an error and
**Solve todos** can retry it. Only the signed-in owner can see or solve their
todos.
