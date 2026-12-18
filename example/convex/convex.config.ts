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
