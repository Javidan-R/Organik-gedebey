import { useState, useEffect, useCallback, useRef } from "react"

const SHOW_AFTER_PX = 600;

// NEW: Scroll to top hook — rAF throttle + passive listener
export function useScrollToTop(): [boolean, () => void] {
  const [visible, setVisible] = useState(false)
  const frameRef = useRef<number | null>(null)

  useEffect(() => {
    const onScroll = () => {
      // Her scroll event-inde deyil, frame başına bir state update
      if (frameRef.current !== null) return
      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = null
        setVisible(window.scrollY > SHOW_AFTER_PX)
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll() // ilkin vəziyyət
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
    }
  }, [])

  const scrollToTop = useCallback(() => window.scrollTo({ top: 0, behavior: 'smooth' }), [])
  return [visible, scrollToTop]
}
