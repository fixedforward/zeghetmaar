import { NextRequest, NextResponse } from 'next/server'
import { store } from '@/app/lib/store'
import { config } from '@/app/lib/config'
import { getBedrockConfigAsync } from '@/app/lib/bedrockSettings'
import { isValidAwsRegion, parseBedrockKey } from '@/app/lib/bedrockKey'
import { readJsonBody } from '@/app/lib/requestBody'
import { requireAdminAsync } from '@/app/lib/currentUser'

// Never returns the key itself.
async function bedrockStatusAsync() {
  const current = await getBedrockConfigAsync()
  const hasConfigKey = !!config.aiProviders?.bedrock
  if (!current) return { source: null, region: null, expiresAt: null, hasConfigKey }
  return {
    source: current.source,
    region: current.bedrock.region,
    expiresAt: parseBedrockKey(current.bedrock.apiKey).expiresAt,
    hasConfigKey,
  }
}

export async function GET() {
  const current = await requireAdminAsync()
  if (current.response) return current.response
  return NextResponse.json(await bedrockStatusAsync())
}

export async function PUT(req: NextRequest) {
  const current = await requireAdminAsync()
  if (current.response) return current.response

  const body = await readJsonBody(req)
  const apiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : ''
  if (!apiKey) return NextResponse.json({ error: 'Vul een API-key in.' }, { status: 400 })

  const keyInfo = parseBedrockKey(apiKey)
  const region = (typeof body.region === 'string' ? body.region.trim() : '') || keyInfo.region
  if (!region) return NextResponse.json({ error: 'Vul de regio in, bijvoorbeeld eu-west-1.' }, { status: 400 })
  if (!isValidAwsRegion(region)) return NextResponse.json({ error: `"${region}" is geen AWS-regio.` }, { status: 400 })
  if (keyInfo.region && keyInfo.region !== region) {
    return NextResponse.json({ error: `Deze key hoort bij regio ${keyInfo.region}, niet ${region}.` }, { status: 400 })
  }
  if (keyInfo.expiresAt && new Date(keyInfo.expiresAt) <= new Date()) {
    return NextResponse.json({ error: 'Deze key is al verlopen.' }, { status: 400 })
  }

  await store.settings.setBedrockAsync({ apiKey, region })
  return NextResponse.json(await bedrockStatusAsync())
}

export async function DELETE() {
  const current = await requireAdminAsync()
  if (current.response) return current.response
  await store.settings.clearBedrockAsync()
  return NextResponse.json(await bedrockStatusAsync())
}
