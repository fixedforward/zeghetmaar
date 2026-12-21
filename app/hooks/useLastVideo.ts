import { parsePreferences } from '../lib/preferences'
import { usePreferences } from './usePreferences'

export interface LastVideo {
  folderId: string
  fileId: string
  name: string
}

export function useLastVideo(): LastVideo | null {
  const { preferences, loaded } = usePreferences()
  return (loaded && parsePreferences({ lastVideo: preferences.lastVideo }).lastVideo) || null
}
