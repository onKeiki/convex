import { workspace } from '@onkeiki/convex'
import { components } from './_generated/api.js'

export const { list, create, messages, send } = workspace(components.keiki)
