import { useCallback, useEffect, useState } from 'react'

// A per-card countdown: `restart` starts it again, and it only ticks while `running`.
export function useCardCountdown(seconds: number, running: boolean) {
  const [deadline, setDeadline] = useState(0)
  const [now, setNow] = useState(0)

  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [running])

  const restart = useCallback(() => {
    const t = Date.now()
    setNow(t)
    setDeadline(t + seconds * 1000)
  }, [seconds])

  return {
    secondsLeft: Math.max(0, Math.ceil((deadline - now) / 1000)),
    expired: running && now >= deadline,
    restart,
  }
}
