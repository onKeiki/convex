/* eslint-disable */
/**
 * Generated `ComponentApi` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type { FunctionReference } from "convex/server";

/**
 * A utility for referencing a Convex component's exposed API.
 *
 * Useful when expecting a parameter like `components.myComponent`.
 * Usage:
 * ```ts
 * async function myFunction(ctx: QueryCtx, component: ComponentApi) {
 *   return ctx.runQuery(component.someFile.someQuery, { ...args });
 * }
 * ```
 */
export type ComponentApi<Name extends string | undefined = string | undefined> =
  {
    notifications: {
      setVerifiedIMessage: FunctionReference<
        "mutation",
        "internal",
        { conversationId: string | null; ownerId: string },
        null,
        Name
      >;
    };
    sessions: {
      create: FunctionReference<
        "mutation",
        "internal",
        { ownerId: string; title: string },
        string,
        Name
      >;
      list: FunctionReference<
        "query",
        "internal",
        { ownerId: string },
        Array<{
          _id: string;
          status: "idle" | "running" | "ready" | "error";
          title: string;
        }>,
        Name
      >;
      messages: FunctionReference<
        "query",
        "internal",
        { ownerId: string; sessionId: string },
        Array<{
          _id: string;
          notification?: "accepted" | "queued" | "delivery_unknown" | "failed";
          role: "user" | "agent" | "event";
          text: string;
        }>,
        Name
      >;
      send: FunctionReference<
        "mutation",
        "internal",
        { ownerId: string; sessionId: string; text: string },
        null,
        Name
      >;
    };
  };
