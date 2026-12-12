import { useEffect, useState } from 'react'

/** 기기의 '움직임 줄이기' 설정. 켜져 있으면 3D 장면을 멈춰 그린다. 브라우저에서만 쓴다. */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return reduced
}
