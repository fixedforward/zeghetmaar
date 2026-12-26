import { NextRequest, NextResponse } from 'next/server'
import { config } from '@/app/lib/config'
import { requireAdminAsync } from '@/app/lib/currentUser'
import { readJsonBody } from '@/app/lib/requestBody'
import { SELF_HOSTED_NOT_CONFIGURED } from '@/app/lib/aiProvider'
import { selfHostedChatAsync, type SelfHostedMessage } from '@/app/lib/selfHostedChat'

const MAX_MESSAGES = 50
const MAX_MESSAGE_LENGTH = 20_000

// Which server and model the chat page talks to; the api key stays on the server.
export async function GET() {
  const admin = await requireAdminAsync()
  if (admin.response) return admin.response

  const selfHosted = config.aiProviders?.selfHosted
  if (!selfHosted) return NextResponse.json({ configured: false })
  return NextResponse.json({ configured: true, baseUrl: selfHosted.baseUrl, model: selfHosted.model })
}

// POST { messages: [{ role: 'user' | 'assistant', content }] }: chats with your own model to test the connection.
export async function POST(req: NextRequest) {
  const admin = await requireAdminAsync()
  if (admin.response) return admin.response

  const selfHosted = config.aiProviders?.selfHosted
  if (!selfHosted) return NextResponse.json({ error: SELF_HOSTED_NOT_CONFIGURED }, { status: 503 })

  const messages = parseConversation((await readJsonBody(req)).messages)
  if (!messages) {
    return NextResponse.json({ error: 'Stuur een gesprek dat eindigt met jouw bericht.' }, { status: 400 })
  }

  const startedAt = Date.now()
  try {
    const reply = await selfHostedChatAsync(selfHosted, messages)
    return NextResponse.json({ ...reply, model: selfHosted.model, ms: Date.now() - startedAt })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error(`[/api/self-hosted-model] ${message}`)
    return NextResponse.json({ error: `Geen antwoord van je model: ${message}`, ms: Date.now() - startedAt }, { status: 502 })
  }
}

function parseConversation(value: unknown): SelfHostedMessage[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_MESSAGES) return null
  const messages: SelfHostedMessage[] = []
  for (const item of value) {
    const { role, content } = (item ?? {}) as Record<string, unknown>
    if (role !== 'user' && role !== 'assistant') return null
    if (typeof content !== 'string' || !content.trim() || content.length > MAX_MESSAGE_LENGTH) return null
    messages.push({ role, content })
  }
  return messages[messages.length - 1].role === 'user' ? messages : null
}
