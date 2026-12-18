import { useState } from 'react'
import { Authenticated, AuthLoading, Unauthenticated, useMutation, useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api.js'

export default function WorkspacePage() {
  return <>
    <AuthLoading>Connecting…</AuthLoading>
    <Unauthenticated>Sign in to view your sessions.</Unauthenticated>
    <Authenticated><Workspace /></Authenticated>
  </>
}

function Workspace() {
  const sessions = useQuery(api.workspace.list)
  const [selected, select] = useState<string>()
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const create = useMutation(api.workspace.create)
  const send = useMutation(api.workspace.send)
  const session = sessions?.find(s => s._id === selected) ?? sessions?.[0]
  const messages = useQuery(api.workspace.messages, session ? { sessionId: session._id } : 'skip')

  return <main>
    <button onClick={async () => {
      try { select(await create({ title: 'Coding session' })); setError('') }
      catch { setError('Could not create a session.') }
    }}>New session</button>
    {sessions?.map(s => <button key={s._id} aria-current={s._id === session?._id} onClick={() => select(s._id)}>
      {s.title} · {s.status}
    </button>)}
    <div role="log">{messages?.map(m => <p key={m._id}>
      {m.role}: {m.text || 'Agent working…'}
      {m.notification && <small> · iMessage: {m.notification} (not delivery confirmation)</small>}
    </p>)}</div>
    {session && <form onSubmit={async event => {
      event.preventDefault()
      try { await send({ sessionId: session._id, text }); setText(''); setError('') }
      catch { setError('Could not send this task.') }
    }}>
      <textarea aria-label="Task" value={text} maxLength={2000} onChange={e => setText(e.target.value)} />
      <button disabled={!text.trim() || session.status === 'running'}>Send</button>
    </form>}
    {error && <p role="alert">{error}</p>}
  </main>
}
