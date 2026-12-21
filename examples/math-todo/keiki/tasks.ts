import { defineTool } from '@onkeiki/agents'
import { Effect, Schema } from 'effect'

export const solve = defineTool({
  description: 'Solve an arithmetic todo in the sandbox',
  input: Schema.Struct({
    left: Schema.Int, operator: Schema.Literals(['+', '-', '*']), right: Schema.Int,
  }),
  output: Schema.Struct({ answer: Schema.Int }),
  execute: ({ left, operator, right }, ctx) => Effect.promise(async () => {
    const result = await ctx.sandbox.exec(`printf '%s\\n' "$(( (${left}) ${operator} (${right}) ))"`)
    if (result.exitCode !== 0) throw new Error('Sandbox arithmetic failed')
    return { answer: Schema.decodeUnknownSync(Schema.Int)(Number(result.stdout.trim())) }
  }),
})
