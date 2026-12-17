import type { Readable } from 'stream'

// An in-memory stand-in for the one Drive file the JSON store uses: its text and its appProperties.
const file = { text: '{}', appProperties: {} as Record<string, string> }

export function resetFakeDriveFile(text: string) {
  file.text = text
  file.appProperties = {}
}

async function readStreamAsync(body: Readable): Promise<string> {
  let text = ''
  for await (const chunk of body) text += String(chunk)
  return text
}

export const fakeDriveClient = {
  files: {
    get: async (params: { alt?: string; fields?: string }) =>
      params.alt === 'media'
        ? { data: file.text }
        : { data: { appProperties: { ...file.appProperties } } },
    update: async (params: { media?: { body: Readable }; requestBody?: { appProperties?: Record<string, string> } }) => {
      if (params.media) file.text = await readStreamAsync(params.media.body)
      if (params.requestBody?.appProperties) Object.assign(file.appProperties, params.requestBody.appProperties)
      return { data: {} }
    },
  },
}
