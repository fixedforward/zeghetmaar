import { useCallback, useEffect, useState } from 'react'

export interface ModelInfo {
  configured: boolean
  baseUrl?: string
  model?: string
}

export interface ModelChatMessage {
  role: 'user' | 'assistant'
  content: string
  reasoning?: string
  ms?: number
}

const API = '/api/self-hosted-model'
const NO_CONNECTION = 'Geen verbinding met de app.'

// The chat page for your own model: which server it talks to, the conversation, and why an answer failed.
export function useModelChat() {
  const [info, setInfo] = useState<ModelInfo | null>(null)
  const [messages, setMessages] = useState<ModelChatMessage[]>([])
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    fetch(API)
      .then(async res => {
        const data = await res.json()
        if (cancelled) return
        if (res.ok) setInfo(data)
        else setError(data.error ?? 'Kon niet laden welk model je gebruikt.')
      })
      .catch(err => {
        console.error('[useModelChat] Failed to load the model info:', err)
        if (!cancelled) setError(NO_CONNECTION)
      })
    return () => { cancelled = true }
  }, [])

  const sendAsync = useCallback(async (text: string) => {
    const content = text.trim()
    if (!content || sending) return
    const conversation: ModelChatMessage[] = [...messages, { role: 'user', content }]
    setMessages(conversation)
    setError('')
    setSending(true)
    try {
      const res = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: conversation.map(({ role, content }) => ({ role, content })) }),
      })
      const data = await res.json()
      if (!res.ok) {
        console.error('[useModelChat] The model did not answer:', data.error)
        setError(data.error ?? 'Geen antwoord van je model.')
        return
      }
      setMessages(previous => [
        ...previous,
        { role: 'assistant', content: data.text, ...(data.reasoning ? { reasoning: data.reasoning } : {}), ms: data.ms },
      ])
    } catch (err) {
      console.error('[useModelChat] Request failed:', err)
      setError(NO_CONNECTION)
    } finally {
      setSending(false)
    }
  }, [messages, sending])

  const clear = useCallback(() => {
    setMessages([])
    setError('')
  }, [])

  return { info, messages, sending, error, sendAsync, clear }
}
