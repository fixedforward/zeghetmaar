export interface ResumableUploadRequest {
  name: string
  mimeType: string
  size: number
  parentId: string
  origin: string
}

export async function startResumableUploadAsync(_refreshToken: string, _request: ResumableUploadRequest): Promise<string> {
  throw new Error('Not implemented')
}
