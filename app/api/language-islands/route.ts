import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { store } from '@/app/lib/store'
import type { LanguageIslandUpdate } from '@/app/lib/store/types'
import { readJsonBody } from '@/app/lib/requestBody'
import { mergeIslandOptions } from '@/app/lib/languageIslands'

const UNAUTHORIZED = { error: 'Login om feature te gebruiken.' }

export async function GET() {
  const session = await auth()
  if (!session) return NextResponse.json(UNAUTHORIZED, { status: 401 })

  try {
    return NextResponse.json({ islands: await store.languageIslands.getAllAsync() })
  } catch (err) {
    console.error('[/api/language-islands] Failed to read islands:', err)
    return NextResponse.json({ error: 'Kon taaleilanden niet laden.' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json(UNAUTHORIZED, { status: 401 })

  const body = await readJsonBody(req)
  const english = typeof body.english === 'string' ? body.english.trim() : ''
  if (!english) return NextResponse.json({ error: 'Vul een Engelse frase in.' }, { status: 400 })
  if ('options' in body && (!Array.isArray(body.options) || !body.options.every(o => typeof o === 'string'))) {
    return NextResponse.json({ error: 'options must be a list of strings.' }, { status: 400 })
  }
  // Empty and duplicate options are left out.
  const options = mergeIslandOptions([], (body.options as string[] | undefined) ?? [])

  try {
    return NextResponse.json({ islands: await store.languageIslands.addAsync(english, options) })
  } catch (err) {
    console.error('[/api/language-islands] Failed to add island:', err)
    return NextResponse.json({ error: 'Kon taaleiland niet opslaan.' }, { status: 500 })
  }
}

export async function PUT(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json(UNAUTHORIZED, { status: 401 })

  const body = await readJsonBody(req)
  const id = typeof body.id === 'string' ? body.id : ''
  if (!id) return NextResponse.json({ error: 'id is required.' }, { status: 400 })

  const update: LanguageIslandUpdate = {}
  if ('english' in body) {
    const english = typeof body.english === 'string' ? body.english.trim() : ''
    if (!english) return NextResponse.json({ error: 'Vul een Engelse frase in.' }, { status: 400 })
    update.english = english
  }
  if ('options' in body) {
    if (!Array.isArray(body.options) || !body.options.every(o => typeof o === 'string' && o.trim())) {
      return NextResponse.json({ error: 'options must be a list of non-empty strings.' }, { status: 400 })
    }
    update.options = body.options.map(o => (o as string).trim())
  }

  try {
    return NextResponse.json({ islands: await store.languageIslands.updateAsync(id, update) })
  } catch (err) {
    console.error('[/api/language-islands] Failed to update island:', err)
    return NextResponse.json({ error: 'Kon taaleiland niet bijwerken.' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json(UNAUTHORIZED, { status: 401 })

  const body = await readJsonBody(req)
  const id = typeof body.id === 'string' ? body.id : ''
  if (!id) return NextResponse.json({ error: 'id is required.' }, { status: 400 })

  try {
    return NextResponse.json({ islands: await store.languageIslands.deleteAsync(id) })
  } catch (err) {
    console.error('[/api/language-islands] Failed to delete island:', err)
    return NextResponse.json({ error: 'Kon taaleiland niet verwijderen.' }, { status: 500 })
  }
}
