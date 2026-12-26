import { NextRequest, NextResponse } from 'next/server'
import { requireUserAsync } from '@/app/lib/currentUser'
import { DEFAULT_MODEL, isKnownModel } from '@/app/config/models'
import { aiLimitResponseAsync } from '@/app/lib/aiUsage'
import { aiChatAsync, aiModelName, getAiProviderAsync } from '@/app/lib/aiProvider'

export async function POST(req: NextRequest) {
  const currentUser = await requireUserAsync()
  if (currentUser.response) return currentUser.response

  const provider = await getAiProviderAsync()
  if (!provider) {
    console.error('[/api/chat] No aiProviders.selfHosted in app/config.json and no Bedrock key.')
    return NextResponse.json({ error: 'Server misconfiguration: no AI is configured.' }, { status: 500 })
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
    const response = await aiChatAsync(provider, selectedModel, prompt, text ?? '')
    console.log(`[/api/chat] Responding with ${aiModelName(provider, selectedModel)}`)
    return NextResponse.json({ response })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error(`[/api/chat] ${message}`)
    return NextResponse.json({ error: 'AI request niet gelukt.' }, { status: 502 })
  }
}
