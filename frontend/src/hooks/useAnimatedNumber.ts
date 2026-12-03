import { useEffect, useRef, useState } from 'react'

export function useAnimatedNumber(target: number, durationMs = 750): number {
  const [display, setDisplay] = useState(target)
  const previousRef = useRef(target)

  useEffect(() => {
    const startVal = previousRef.current
    const endVal = Number.isFinite(target) ? target : 0
    if (startVal === endVal) {
      setDisplay(endVal)
      return
    }

    let rafId = 0
    const startTime = performance.now()

    const tick = (now: number) => {
      const elapsed = now - startTime
      const t = Math.min(1, elapsed / durationMs)
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3)
      const current = startVal + (endVal - startVal) * eased
      setDisplay(current)

      if (t < 1) {
        rafId = requestAnimationFrame(tick)
      } else {
        previousRef.current = endVal
        setDisplay(endVal)
      }
    }

    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [target, durationMs])

  return display
}
