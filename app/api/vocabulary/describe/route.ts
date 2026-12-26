import { NextRequest, NextResponse } from 'next/server'
import { requireUserAsync } from '@/app/lib/currentUser'
import { DEFAULT_MODEL } from '@/app/config/models'
import { aiLimitResponseAsync } from '@/app/lib/aiUsage'
import { aiChatAsync, getAiProviderAsync, NO_AI_PROVIDER } from '@/app/lib/aiProvider'
import {
  parsePictureDescription, PICTURE_DESCRIPTION_PROMPT, PICTURE_DESCRIPTION_REQUEST, readUploadedPictureAsync,
} from '@/app/lib/pictureUpload'

// The AI looks at the picture and drafts its file name and meaning: { name, text }; your own model needs to see images (e.g. Qwen3-VL).
export async function POST(req: NextRequest) {
  const currentUser = await requireUserAsync()
  if (currentUser.response) return currentUser.response

  const provider = await getAiProviderAsync()
  if (!provider) return NextResponse.json({ error: NO_AI_PROVIDER }, { status: 500 })

  let form: FormData
  try {
    form = await req.formData()
  } catch {
    return NextResponse.json({ error: 'Ongeldig formulier.' }, { status: 400 })
  }

  const picture = await readUploadedPictureAsync(form)
  if ('error' in picture) return NextResponse.json({ error: picture.error }, { status: picture.status })

  const limited = await aiLimitResponseAsync(currentUser.user, currentUser.store)
  if (limited) return limited

  try {
    const response = await aiChatAsync(provider, DEFAULT_MODEL, PICTURE_DESCRIPTION_PROMPT, [
      { type: 'image', source: { type: 'base64', media_type: picture.mimeType, data: picture.data.toString('base64') } },
      { type: 'text', text: PICTURE_DESCRIPTION_REQUEST },
    ])
    return NextResponse.json(parsePictureDescription(response))
  } catch (err) {
    console.error(`[/api/vocabulary/describe] ${err instanceof Error ? err.message : String(err)}`)
    return NextResponse.json({ error: 'AI request niet gelukt.' }, { status: 502 })
  }
}
