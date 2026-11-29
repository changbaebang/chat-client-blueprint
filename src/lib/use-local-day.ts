import { useEffect, useState } from 'react'

const startOfDay = (time: number) => new Date(time).setHours(0, 0, 0, 0)
/** Milliseconds until the next local midnight. Hour 24 of a day is that midnight, also across a clock change. */
const untilTomorrow = (time: number) => new Date(time).setHours(24, 0, 0, 0) - time

/**
 * The local midnight that began today, in epoch milliseconds. It changes when midnight passes, and is looked at
 * again when a hidden tab is shown, because timers wait while a computer sleeps (F-LIST-2).
 */
export function useLocalDay(): number {
  const [day, setDay] = useState(() => startOfDay(Date.now()))

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const look = () => {
      clearTimeout(timer)
      const now = Date.now()
      setDay(startOfDay(now))
      timer = setTimeout(look, untilTomorrow(now))
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') look()
    }
    look()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  return day
}
