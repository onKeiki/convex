import * as Agent from '@onkeiki/agents'
import { solve } from './keiki/tasks'

const apiKey = process.env.KEIKI_API_KEY
if (!apiKey) throw new Error('Set KEIKI_API_KEY')

export const agent = Agent.create({
  apiKey,
  name: 'Math Todo',
  agent: {
    model: 'openai/gpt-4.1-mini',
    maxSteps: 4,
    historyLimit: 10,
    systemPrompt: () => 'Solve arithmetic todos using the solve tool.',
    sandbox: { enabled: true },
    tools: [solve],
  },
})
