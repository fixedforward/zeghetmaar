// `Les 14.mp4` → `Les 14`.
export function baseName(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '')
}
