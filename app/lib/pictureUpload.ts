// The picture types Claude can read. The browser shrinks every upload to a .jpg anyway.
const PICTURE_EXTENSIONS = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
} as const

export type PictureMimeType = keyof typeof PICTURE_EXTENSIONS

export const MAX_PICTURE_UPLOAD_BYTES = 10 * 1024 * 1024

export const PICTURE_DESCRIPTION_PROMPT = `Je helpt iemand die Nederlands leert (B2, op weg naar C1) woorden te leren bij een afbeelding.
Antwoord alleen in dit formaat, zonder inleiding of uitleg:
naam: <het belangrijkste Nederlandse zelfstandig naamwoord op de afbeelding, zonder lidwoord, in kleine letters>
<3 tot 6 regels "lidwoord woord – English translation" met de nuttigste woorden bij de afbeelding; zonder lidwoord voor werkwoorden en bijvoeglijke naamwoorden>
<1 of 2 korte, natuurlijke Nederlandse zinnen over wat je ziet>

Voorbeeld:
naam: zon
de zon – the sun
zonnig – sunny
schijnen – to shine
De zon schijnt vandaag.`

export const PICTURE_DESCRIPTION_REQUEST = 'Maak de woordenlijst bij deze afbeelding.'

export function isPictureMimeType(type: string): type is PictureMimeType {
  return Object.hasOwn(PICTURE_EXTENSIONS, type)
}

export function pictureExtension(type: PictureMimeType): string {
  return PICTURE_EXTENSIONS[type]
}

// Letters, digits, spaces, - and _ only, so it is safe as a Drive file or folder name.
export function isValidPictureName(name: string): boolean {
  return /^[\p{L}\p{N}][\p{L}\p{N} _-]{0,59}$/u.test(name)
}

export function toPictureName(text: string): string {
  return text
    .toLocaleLowerCase('nl')
    .replace(/[^\p{L}\p{N} _-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)
}

// The AI puts "naam: zon" on one line and the meaning on the others.
export function parsePictureDescription(response: string): { name: string; text: string } {
  const lines = response.trim().split(/\r?\n/)
  const nameLine = lines.findIndex(line => /^\s*naam\s*:/i.test(line))
  if (nameLine === -1) return { name: '', text: response.trim() }
  return {
    name: toPictureName(lines[nameLine].replace(/^\s*naam\s*:/i, '')),
    text: lines.filter((_, i) => i !== nameLine).join('\n').trim(),
  }
}

// The "file" field of an upload form: the picture's bytes, or why it can't be used.
export async function readUploadedPictureAsync(
  form: FormData,
): Promise<{ data: Buffer; mimeType: PictureMimeType } | { error: string; status: number }> {
  const file = form.get('file')
  if (!(file instanceof Blob) || file.size === 0) return { error: 'Kies een afbeelding.', status: 400 }
  if (!isPictureMimeType(file.type)) return { error: 'Gebruik een jpg, png, gif of webp.', status: 415 }
  if (file.size > MAX_PICTURE_UPLOAD_BYTES) return { error: 'De afbeelding is te groot (max. 10 MB).', status: 413 }
  return { data: Buffer.from(await file.arrayBuffer()), mimeType: file.type }
}
