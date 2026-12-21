import { useState } from 'react'
import { Authenticated, AuthLoading, Unauthenticated, useAction, useMutation, useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api.js'
import './todo.css'

export default function MathTodoPage() {
  return <main className="math-todo">
    <h1>Math Todo</h1>
    <p>Solve arithmetic in a Keiki sandbox and watch the todos update in Convex.</p>
    <AuthLoading>Connecting…</AuthLoading>
    <Unauthenticated>Sign in to view your todos.</Unauthenticated>
    <Authenticated><Todos /></Authenticated>
  </main>
}

function Todos() {
  const todos = useQuery(api.todos.list)
  const seed = useMutation(api.todos.seed)
  const solve = useAction(api.todos.solve)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!todos) return <p>Loading todos…</p>

  const queue = todos.filter(todo => todo.status === 'queued' || todo.status === 'error')

  async function run(work: () => Promise<unknown>, errorMessage: string) {
    setBusy(true)
    setError('')
    try { await work() }
    catch { setError(errorMessage) }
    finally { setBusy(false) }
  }

  return <>
    {todos.length === 0 ? <>
      <p>No todos yet.</p>
      <button disabled={busy} onClick={() => run(() => seed(), 'Could not add example todos.')}>Add example todos</button>
    </> : <>
      <button disabled={busy || queue.length === 0} onClick={() => run(async () => {
        await Promise.all(queue.map(async ({ _id }) => {
          try { await solve({ todoId: _id }) }
          catch { setError('Could not submit a todo. Try again.') }
        }))
      }, 'Could not solve the todos.')}>Solve todos</button>
      <ul aria-live="polite">
        {todos.map(todo => <li key={todo._id}>
          <span>{todo.left} {todo.operator} {todo.right}</span>
          <span>
            {todo.status}{todo.result !== undefined && (todo.status === 'done' ? `: ${todo.result}` : ` · ${todo.result}`)}
          </span>
        </li>)}
      </ul>
    </>}
    {error && <p role="alert">{error}</p>}
  </>
}
