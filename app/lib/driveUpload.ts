import { getUserOAuthClient } from './driveClient'

export interface ResumableUploadRequest {
  name: string
  mimeType: string
  size: number
  parentId: string
  origin: string
}

const RESUMABLE_URL = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true'

// The Origin header makes Drive allow the browser's PUT to the returned session url.
export async function startResumableUploadAsync(refreshToken: string, request: ResumableUploadRequest): Promise<string> {
  const { token } = await getUserOAuthClient(refreshToken).getAccessToken()
  if (!token) throw new Error('Google gave no access token.')
  const res = await fetch(RESUMABLE_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': request.mimeType,
      'X-Upload-Content-Length': String(request.size),
      Origin: request.origin,
    },
    body: JSON.stringify({ name: request.name, parents: [request.parentId] }),
  })
  const location = res.headers.get('Location')
  if (!res.ok || !location) throw new Error(`Drive did not start the upload (${res.status}).`)
  return location
}
