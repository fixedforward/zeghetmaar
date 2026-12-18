// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { isValidAwsRegion, parseBedrockKey } from '../lib/bedrockKey'

function shortTermKey(credentialRegion: string, signedAt = '20261218T154632Z', lifetimeSeconds = 43200): string {
  const url = `bedrock.amazonaws.com/?Action=CallWithBearerToken&X-Amz-Credential=ASIAEXAMPLE%2F20261218%2F${credentialRegion}%2Fbedrock%2Faws4_request`
    + `&X-Amz-Date=${signedAt}&X-Amz-Expires=${lifetimeSeconds}&X-Amz-Signature=abc`
  return `bedrock-api-key-${Buffer.from(url).toString('base64')}`
}

describe('parseBedrockKey', () => {
  it('reads the region and the expiry from a short-term key', () => {
    expect(parseBedrockKey(shortTermKey('eu-west-1'))).toEqual({ region: 'eu-west-1', expiresAt: '2026-12-19T03:46:32.000Z' })
  })

  it('gives nothing for a long-term key', () => {
    expect(parseBedrockKey('ABSKQmVkcm9ja0FQSUtleS1leGFtcGxl')).toEqual({ region: null, expiresAt: null })
  })

  it('gives nothing for a short-term key it cannot read', () => {
    expect(parseBedrockKey('bedrock-api-key-bm90IGEgdXJs')).toEqual({ region: null, expiresAt: null })
  })
})

describe('isValidAwsRegion', () => {
  it('accepts AWS region names only', () => {
    expect(isValidAwsRegion('eu-west-1')).toBe(true)
    expect(isValidAwsRegion('us-gov-west-1')).toBe(true)
    expect(isValidAwsRegion('<e.g. us-east-1>')).toBe(false)
    expect(isValidAwsRegion('Ireland')).toBe(false)
  })
})

