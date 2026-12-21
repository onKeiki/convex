export const agentId = 'replace-with-your-synced-agent-id'
export const toolNames = { 'api.tasks.solve': 'tasks_solve' } as const

export type AgentTools = {
  'api.tasks.solve': {
    input: { left: number; operator: '+' | '-' | '*'; right: number }
    output: { answer: number }
  }
}
