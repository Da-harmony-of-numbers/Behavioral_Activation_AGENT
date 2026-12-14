import { useCallback, useEffect, useRef, useState } from 'react'

/** 로고가 페이드인 → 유지 → 페이드아웃하는 시간(ms) */
const LOGO_FADE_MS = 1500
const CURTAIN_FADE_MS = 900

type IntroSplashProps = {
  /** 이미 이번 앱 세션에서 시작 연출을 마쳤는지 여부 */
  alreadyDone?: boolean
  /** 로고 페이드가 끝나는 즉시 뒤 화면(튜토리얼·세계)을 페이드인시킬 때 호출 */
  onReveal: () => void
}

/**
 * 초기 진입 시 흰색 화면 위에서 Activator 공식 로고를 1.5초 동안
 * 페이드인-페이드아웃한 뒤 뒤 화면을 부드럽게 드러내는 시작 연출.
 * OS 동작 줄이기 설정과 무관하게 순수 투명도(opacity) 전환으로 재생된다.
 */
export function IntroSplash({ alreadyDone = false, onReveal }: IntroSplashProps) {
  const [phase, setPhase] = useState<'logo' | 'curtain' | 'gone'>(() =>
    alreadyDone ? 'gone' : 'logo',
  )
  const revealedRef = useRef(false)

  const finishLogo = useCallback(() => {
    if (revealedRef.current) return
    revealedRef.current = true
    setPhase('curtain')
    onReveal()
  }, [onReveal])

  // 탭 비활성화나 테스트 환경에서도 멈추지 않도록 안전 타이머를 함께 둔다.
  useEffect(() => {
    if (phase === 'logo') {
      const timer = window.setTimeout(finishLogo, LOGO_FADE_MS + 120)
      return () => window.clearTimeout(timer)
    }
    if (phase === 'curtain') {
      const timer = window.setTimeout(() => setPhase('gone'), CURTAIN_FADE_MS)
      return () => window.clearTimeout(timer)
    }
  }, [phase, finishLogo])

  if (phase === 'gone') return null

  return (
    <div
      role="status"
      aria-label="Activator 시작 화면"
      className={`fixed inset-0 z-50 flex items-center justify-center bg-white transition-opacity duration-900 ease-out select-none ${
        phase === 'curtain' ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {phase === 'logo' && (
        <div
          key="logo-brand-wordmark"
          onAnimationEnd={finishLogo}
          className="flex animate-logo-fade items-center justify-center px-8"
        >
          <img
            src="/activator-logo.png"
            alt="Activator"
            loading="eager"
            decoding="sync"
            className="h-auto w-[60vw] max-w-60 object-contain sm:max-w-72"
          />
        </div>
      )}
    </div>
  )
}
