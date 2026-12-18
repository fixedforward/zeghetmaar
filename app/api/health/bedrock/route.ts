import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { DEFAULT_MODEL } from '@/app/config/models'
import { bedrockChatAsync, createBedrockClient } from '@/app/lib/bedrockChat'
import { getBedrockConfigAsync } from '@/app/lib/bedrockSettings'

const UNAUTHORIZED = { error: 'Login om feature te gebruiken.' }

// Sends one tiny real request, so it costs a fraction of a cent.
export async function GET() {
  if (!(await auth())) return NextResponse.json(UNAUTHORIZED, { status: 401 })

  const current = await getBedrockConfigAsync()
  if (!current) return NextResponse.json({ ok: false, error: 'Bedrock is niet ingesteld.' }, { status: 503 })

  const startedAt = Date.now()
  try {
    await bedrockChatAsync(createBedrockClient(current.bedrock), DEFAULT_MODEL, 'Antwoord met één woord.', 'ping')
    return NextResponse.json({ ok: true, ms: Date.now() - startedAt })
  } catch (err) {
    console.error('[/api/health/bedrock] Bedrock request failed:', err)
    const message = err instanceof Error ? err.message.slice(0, 200) : String(err)
    return NextResponse.json({ ok: false, error: `Geen verbinding met Bedrock: ${message}` }, { status: 503 })
  }
}
