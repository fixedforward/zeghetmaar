export const MAX_PICTURE_SIDE = 1600

const SHRINK_ERROR = 'Kon deze afbeelding niet lezen. Gebruik een jpg of png.'

export function scaledSize(width: number, height: number, maxSide = MAX_PICTURE_SIDE): { width: number; height: number } {
  const scale = Math.min(1, maxSide / Math.max(width, height))
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

// A phone photo of several MB becomes a .jpg of at most 1600 px, so the upload and the AI call stay small.
export async function shrinkImageAsync(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error(SHRINK_ERROR)
  })
  const { width, height } = scaledSize(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error(SHRINK_ERROR)
  // A transparent .png would turn black as a .jpg.
  context.fillStyle = '#fff'
  context.fillRect(0, 0, width, height)
  context.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error(SHRINK_ERROR))), 'image/jpeg', 0.85)
  })
}
