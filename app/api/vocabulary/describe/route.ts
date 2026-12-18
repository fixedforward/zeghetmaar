import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { DEFAULT_MODEL } from '@/app/config/models'
import { bedrockChatAsync, createBedrockClient } from '@/app/lib/bedrockChat'
import { getBedrockConfigAsync } from '@/app/lib/bedrockSettings'
import {
  parsePictureDescription, PICTURE_DESCRIPTION_PROMPT, PICTURE_DESCRIPTION_REQUEST, readUploadedPictureAsync,
} from '@/app/lib/pictureUpload'

// Claude looks at the picture and drafts its file name and meaning: { name, text }.
export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Login om feature te gebruiken.' }, { status: 401 })

  const current = await getBedrockConfigAsync()
  if (!current) return NextResponse.json({ error: 'Bedrock is niet ingesteld (Instellingen → Amazon Bedrock).' }, { status: 500 })

  let form: FormData
  try {
    form = await req.formData()
  } catch {
    return NextResponse.json({ error: 'Ongeldig formulier.' }, { status: 400 })
  }

  const picture = await readUploadedPictureAsync(form)
  if ('error' in picture) return NextResponse.json({ error: picture.error }, { status: picture.status })

  try {
    const response = await bedrockChatAsync(createBedrockClient(current.bedrock), DEFAULT_MODEL, PICTURE_DESCRIPTION_PROMPT, [
      { type: 'image', source: { type: 'base64', media_type: picture.mimeType, data: picture.data.toString('base64') } },
      { type: 'text', text: PICTURE_DESCRIPTION_REQUEST },
    ])
    return NextResponse.json(parsePictureDescription(response))
  } catch (err) {
    console.error(`[/api/vocabulary/describe] ${err instanceof Error ? err.message : String(err)}`)
    return NextResponse.json({ error: 'AI request niet gelukt.' }, { status: 502 })
  }
}
