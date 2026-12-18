import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import {
  addVocabularyPictureAsync, BIN_FOLDER_NAME, getVocabularyFolderId, getVocabularyTopicsAsync, VOCABULARY_FOLDER_NOT_SET,
  VocabularyNameTakenError,
} from '@/app/lib/driveVocabularyStore'
import { GOOGLE_LOGIN_AGAIN, isInvalidGrantError } from '@/app/lib/googleDriveAuth'
import { isValidPictureName, readUploadedPictureAsync } from '@/app/lib/pictureUpload'
import { store } from '@/app/lib/store'

export async function GET() {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Login om feature te gebruiken.' }, { status: 401 })

  const folderId = getVocabularyFolderId()
  if (!folderId) {
    return NextResponse.json({ error: VOCABULARY_FOLDER_NOT_SET }, { status: 501 })
  }

  try {
    return NextResponse.json(await getVocabularyTopicsAsync(folderId))
  } catch (err) {
    console.error('[/api/vocabulary] Failed to list the vocabulary folder:', err)
    return NextResponse.json({ error: 'Kon de afbeeldingenmap niet laden.' }, { status: 500 })
  }
}

// Adds a picture and its .txt to my Drive folder; form fields file, name, topic and text.
export async function POST(req: NextRequest) {
  const session = await auth()
  const email = session?.user?.email
  if (!session || !email) return NextResponse.json({ error: 'Login om feature te gebruiken.' }, { status: 401 })

  const folderId = getVocabularyFolderId()
  if (!folderId) return NextResponse.json({ error: VOCABULARY_FOLDER_NOT_SET }, { status: 501 })

  let form: FormData
  try {
    form = await req.formData()
  } catch {
    return NextResponse.json({ error: 'Ongeldig formulier.' }, { status: 400 })
  }

  const picture = await readUploadedPictureAsync(form)
  if ('error' in picture) return NextResponse.json({ error: picture.error }, { status: picture.status })

  const name = String(form.get('name') ?? '').trim()
  const topic = String(form.get('topic') ?? '').trim()
  const text = String(form.get('text') ?? '').trim()
  if (!isValidPictureName(name)) {
    return NextResponse.json({ error: 'Geef een naam met alleen letters, cijfers, spaties, - of _.' }, { status: 400 })
  }
  if (!isValidPictureName(topic) || topic.toLocaleLowerCase('nl') === BIN_FOLDER_NAME.toLocaleLowerCase('nl')) {
    return NextResponse.json({ error: 'Kies een geldig onderwerp.' }, { status: 400 })
  }
  if (!text) return NextResponse.json({ error: 'Schrijf de betekenis.' }, { status: 400 })

  const refreshToken = await store.settings.getGoogleRefreshTokenAsync(email)
  if (!refreshToken) return NextResponse.json({ error: GOOGLE_LOGIN_AGAIN }, { status: 403 })

  try {
    await addVocabularyPictureAsync(folderId, refreshToken, { topic, name, text, ...picture })
    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof VocabularyNameTakenError) return NextResponse.json({ error: err.message }, { status: 409 })
    if (isInvalidGrantError(err)) return NextResponse.json({ error: GOOGLE_LOGIN_AGAIN }, { status: 403 })
    console.error('[/api/vocabulary] Failed to add a picture:', err)
    return NextResponse.json({ error: 'Kon de afbeelding niet opslaan in Drive.' }, { status: 500 })
  }
}
