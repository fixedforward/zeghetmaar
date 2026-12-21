import { useCallback, useEffect, useState } from 'react'
import { DEFAULT_VIDEO_SIZE, isVideoSize, type VideoSize } from '../lib/videoSize'
import { usePreferences } from './usePreferences'

export function useVideoSize() {
  const { preferences, loaded, setPreference } = usePreferences()
  const [size, setSizeState] = useState<VideoSize>(DEFAULT_VIDEO_SIZE)

  useEffect(() => {
    if (loaded && isVideoSize(preferences.videoSize)) setSizeState(preferences.videoSize)
  }, [loaded, preferences.videoSize])

  const setSize = useCallback((next: VideoSize) => {
    setSizeState(next)
    setPreference('videoSize', next)
  }, [setPreference])

  return { size, setSize }
}
