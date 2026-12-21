import { NextRequest, NextResponse } from 'next/server'
import { requireUserAsync } from '@/app/lib/currentUser'
import {
  addVocabularyPictureAsync, BIN_FOLDER_NAME, getVocabularyTopicsAsync, VocabularyNameTakenError,
} from '@/app/lib/driveVocabularyStore'
import { DRIVE_NOT_CONNECTED } from '@/app/lib/driveBucket'
import { isInvalidGrantError } from '@/app/lib/googleDriveAuth'
import { isValidPictureName, readUploadedPictureAsync } from '@/app/lib/pictureUpload'
import { store } from '@/app/lib/store'
import { storageFullResponseAsync } from '@/app/lib/storageQuota'
import { requireUserFoldersAsync } from '@/app/lib/userFolders'

export async function GET() {
  const current = await requireUserAsync()
  if (current.response) return current.response

  const userFolders = await requireUserFoldersAsync(current.user)
  if ('response' in userFolders) return userFolders.response
  const { folders } = userFolders

  try {
    return NextResponse.json(await getVocabularyTopicsAsync(folders.vocabulary))
  } catch (err) {
    console.error('[/api/vocabulary] Failed to list the vocabulary folder:', err)
    return NextResponse.json({ error: 'Kon de afbeeldingenmap niet laden.' }, { status: 500 })
  }
}

// Adds a picture and its .txt to my Drive folder; form fields file, name, topic and text.
export async function POST(req: NextRequest) {
  const current = await requireUserAsync()
  if (current.response) return current.response

  const userFolders = await requireUserFoldersAsync(current.user)
  if ('response' in userFolders) return userFolders.response
  const { folders } = userFolders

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

  const bucket = await store.settings.getDriveBucketAsync()
  if (!bucket) return NextResponse.json({ error: DRIVE_NOT_CONNECTED }, { status: 503 })

  const full = await storageFullResponseAsync(current.user, folders, picture.data.length)
  if (full) return full

  try {
    await addVocabularyPictureAsync(folders.vocabulary, bucket.refreshToken, { topic, name, text, ...picture })
    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof VocabularyNameTakenError) return NextResponse.json({ error: err.message }, { status: 409 })
    if (isInvalidGrantError(err)) return NextResponse.json({ error: DRIVE_NOT_CONNECTED }, { status: 503 })
    console.error('[/api/vocabulary] Failed to add a picture:', err)
    return NextResponse.json({ error: 'Kon de afbeelding niet opslaan in Drive.' }, { status: 500 })
  }
}
