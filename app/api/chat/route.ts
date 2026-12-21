import { NextRequest, NextResponse } from 'next/server'
import { requireUserAsync } from '@/app/lib/currentUser'
import { DEFAULT_MODEL, isKnownModel } from '@/app/config/models'
import { bedrockChatAsync, createBedrockClient } from '@/app/lib/bedrockChat'
import { aiLimitResponseAsync } from '@/app/lib/aiUsage'
import { getBedrockConfigAsync } from '@/app/lib/bedrockSettings'

export async function POST(req: NextRequest) {
  const currentUser = await requireUserAsync()
  if (currentUser.response) return currentUser.response

  const current = await getBedrockConfigAsync()
  if (!current) {
    console.error('[/api/chat] No Bedrock key in Instellingen or aiProviders.bedrock in app/config.json.')
    return NextResponse.json({ error: 'Server misconfiguration: Bedrock is not configured.' }, { status: 500 })
  }

  let body: { text?: string; prompt?: string; model?: string }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  const { text, prompt, model } = body

  if (!prompt) {
    return NextResponse.json({ error: 'Prompt is required.' }, { status: 400 })
  }

  const limited = await aiLimitResponseAsync(currentUser.user, currentUser.store)
  if (limited) return limited

  const selectedModel = model && isKnownModel(model) ? model : DEFAULT_MODEL
  try {
    const response = await bedrockChatAsync(createBedrockClient(current.bedrock), selectedModel, prompt, text ?? '')
    console.log(`[/api/chat] Responding with ${selectedModel}`)
    return NextResponse.json({ response })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error(`[/api/chat] ${message}`)
    return NextResponse.json({ error: 'AI request niet gelukt.' }, { status: 502 })
  }
}
