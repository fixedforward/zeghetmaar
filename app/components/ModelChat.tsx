'use client'

import { useEffect, useRef, useState } from 'react'
import { useModelChat, type ModelChatMessage, type ModelInfo } from '../hooks/useModelChat'

function ServerLine({ info }: { info: ModelInfo | null }) {
  if (!info) return null
  if (!info.configured) {
    return (
      <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded px-3 py-2">
        Je eigen model is niet ingesteld. Zet <code>aiProviders.selfHosted</code> met <code>baseUrl</code>, <code>model</code> en
        eventueel <code>apiKey</code> in <code>app/config.json</code> en start de app opnieuw.
      </p>
    )
  }
  return (
    <div className="text-sm text-gray-700 space-y-0.5">
      <p>Server: <code className="break-all">{info.baseUrl}</code> · model <code>{info.model}</code></p>
      <p className="text-xs text-gray-500">Zolang dit model is ingesteld, gebruikt de hele app het in plaats van Amazon Bedrock.</p>
    </div>
  )
}

function Bubble({ message }: { message: ModelChatMessage }) {
  const mine = message.role === 'user'
  return (
    <div className={mine ? 'flex justify-end' : 'flex justify-start'}>
      <div className={`max-w-[85%] rounded-xl px-3 py-2 text-sm whitespace-pre-wrap break-words text-gray-800 ${mine ? 'bg-blue-50' : 'bg-gray-100'}`}>
        {message.reasoning && (
          <details className="mb-1 text-xs text-gray-500">
            <summary className="cursor-pointer">Denkstappen</summary>
            <p className="mt-1 whitespace-pre-wrap">{message.reasoning}</p>
          </details>
        )}
        {message.content}
        {message.ms !== undefined && <p className="mt-1 text-[11px] text-gray-500">{(message.ms / 1000).toFixed(1)} s</p>}
      </div>
    </div>
  )
}

export function ModelChat() {
  const { info, messages, sending, error, sendAsync, clear } = useModelChat()
  const [draft, setDraft] = useState('')
  const endRef = useRef<HTMLDivElement>(null)
  const notConfigured = info?.configured === false

  useEffect(() => { endRef.current?.scrollIntoView?.({ block: 'end' }) }, [messages, sending])

  const send = () => {
    if (!draft.trim() || sending) return
    const text = draft
    setDraft('')
    sendAsync(text)
  }

  return (
    <div className="space-y-3">
      <ServerLine info={info} />
      <div className="border rounded-xl bg-white p-3 space-y-3 min-h-[240px]" aria-live="polite">
        {messages.length === 0 && <p className="text-sm text-gray-400">Stuur een bericht om te testen of je model antwoordt.</p>}
        {messages.map((message, i) => <Bubble key={i} message={message} />)}
        {sending && <p className="text-sm text-gray-400">Wacht op antwoord…</p>}
        <div ref={endRef} />
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2 whitespace-pre-wrap break-words">
          {error}
        </p>
      )}
      <textarea
        aria-label="Bericht"
        rows={3}
        value={draft}
        disabled={notConfigured}
        onChange={e => setDraft(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            send()
          }
        }}
        placeholder="Typ een bericht (Enter = versturen, Shift+Enter = nieuwe regel)"
        className="w-full text-sm border rounded px-3 py-2 disabled:opacity-50"
      />
      <div className="flex gap-2">
        <button
          onClick={send}
          disabled={sending || notConfigured || !draft.trim()}
          className="px-4 py-1.5 rounded bg-blue-500 text-white text-sm hover:bg-blue-600 disabled:opacity-50"
        >
          {sending ? 'Bezig…' : 'Verzenden'}
        </button>
        <button
          onClick={clear}
          disabled={sending || messages.length === 0}
          className="px-3 py-1.5 rounded border text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          Gesprek wissen
        </button>
      </div>
    </div>
  )
}
