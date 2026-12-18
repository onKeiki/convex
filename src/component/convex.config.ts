import { defineComponent } from 'convex/server'
import { v } from 'convex/values'

export default defineComponent('keiki', { env: {
  KEIKI_API_KEY: v.string(),
  KEIKI_AGENT_ID: v.string(),
  KEIKI_MESSAGING_KEY: v.optional(v.string()),
} })
