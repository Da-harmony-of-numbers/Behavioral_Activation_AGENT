import { useCallback, useEffect, useRef, useState } from 'react'
import { Icon } from '@/components/ui/icon'

/** 로고 하나가 페이드인 → 유지 → 페이드아웃하는 시간(초) */
const LOGO_FADE_MS = 1500
const CURTAIN_FADE_MS = 900

type IntroSplashProps = {
  /** 이미 이번 앱 세션에서 시작 연출을 마쳤는지 여부 */
  alreadyDone?: boolean
  /** 두 로고 시퀀스가 끝나는 즉시 뒤 화면(튜토리얼·세계)을 페이드인시킬 때 호출 */
  onReveal: () => void
}

/**
 * 초기 진입 시 흰색 화면 위에서 기존 Activator 로고들을 1.5초씩
 * 페이드인-페이드아웃한 뒤 뒤 화면을 부드럽게 드러내는 시작 연출.
 * OS 동작 줄이기 설정과 무관하게 순수 투명도(opacity) 전환으로 재생된다.
 */
export function IntroSplash({ alreadyDone = false, onReveal }: IntroSplashProps) {
  const [phase, setPhase] = useState<'logo1' | 'logo2' | 'curtain' | 'gone'>(() =>
    alreadyDone ? 'gone' : 'logo1',
  )
  const advancedRef = useRef<'logo1' | 'logo2' | 'curtain' | null>(null)

  const advance = useCallback(
    (from: 'logo1' | 'logo2') => {
      if (advancedRef.current === from) return
      advancedRef.current = from
      if (from === 'logo1') {
        setPhase('logo2')
      } else {
        setPhase('curtain')
        onReveal()
      }
    },
    [onReveal],
  )

  // 탭 비활성화나 테스트 환경에서도 멈추지 않도록 안전 타이머를 함께 둔다.
  useEffect(() => {
    if (phase === 'logo1' || phase === 'logo2') {
      const timer = window.setTimeout(() => advance(phase), LOGO_FADE_MS + 120)
      return () => window.clearTimeout(timer)
    }
    if (phase === 'curtain') {
      const timer = window.setTimeout(() => setPhase('gone'), CURTAIN_FADE_MS)
      return () => window.clearTimeout(timer)
    }
  }, [phase, advance])

  if (phase === 'gone') return null

  return (
    <div
      role="status"
      aria-label="Activator 시작 화면"
      className={`fixed inset-0 z-50 flex items-center justify-center bg-white transition-opacity duration-900 ease-out select-none ${
        phase === 'curtain' ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {phase === 'logo1' && (
        <div
          key="logo-brand-wordmark"
          onAnimationEnd={() => advance('logo1')}
          className="flex animate-logo-fade items-center justify-center px-8"
        >
          <img
            src="/activator-logo.png"
            alt="Activator"
            loading="eager"
            decoding="sync"
            className="h-14 w-auto max-w-[78vw] object-contain sm:h-16"
          />
        </div>
      )}
      {phase === 'logo2' && (
        <div
          key="logo-world-emblem"
          onAnimationEnd={() => advance('logo2')}
          className="flex animate-logo-fade items-center gap-3.5 px-8"
        >
          <Icon name="world" className="size-13 sm:size-15" />
          <span className="font-sans text-4xl tracking-tight text-ink sm:text-5xl">
            Activator
          </span>
        </div>
      )}
    </div>
  )
}
