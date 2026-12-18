export interface BedrockKeyInfo {
  region: string | null
  expiresAt: string | null
}

const SHORT_TERM_PREFIX = 'bedrock-api-key-'
const REGION_PATTERN = /^[a-z]{2}(-[a-z]+)+-\d$/

export function isValidAwsRegion(region: string): boolean {
  return REGION_PATTERN.test(region)
}

// A short-term key is a presigned AWS URL in base64: it names the region it was made in
// and when it expires. A long-term key holds neither.
export function parseBedrockKey(apiKey: string): BedrockKeyInfo {
  const none = { region: null, expiresAt: null }
  if (!apiKey.startsWith(SHORT_TERM_PREFIX)) return none

  const url = Buffer.from(apiKey.slice(SHORT_TERM_PREFIX.length), 'base64').toString('utf-8')
  const query = url.split('?')[1]
  if (!query) return none
  const params = new URLSearchParams(query)

  const region = params.get('X-Amz-Credential')?.split('/')[2] ?? null
  const signedAt = params.get('X-Amz-Date')?.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/)
  const lifetimeSeconds = Number(params.get('X-Amz-Expires'))
  const expiresAt = signedAt && lifetimeSeconds > 0
    ? new Date(Date.UTC(+signedAt[1], +signedAt[2] - 1, +signedAt[3], +signedAt[4], +signedAt[5], +signedAt[6]) + lifetimeSeconds * 1000).toISOString()
    : null

  return { region: region && isValidAwsRegion(region) ? region : null, expiresAt }
}
