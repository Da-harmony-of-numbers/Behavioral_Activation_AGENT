import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Icon } from '@/components/ui/icon'

/** 로고 하나가 페이드인 → 유지 → 페이드아웃하는 시간(초) */
const LOGO_FADE_SECONDS = 1.5
const LOGO_FADE_MS = LOGO_FADE_SECONDS * 1000

type IntroSplashProps = {
  onDone: () => void
}

/**
 * 초기 진입 시 흰색 화면 위에서 기존 Activator 로고들을 1.5초씩
 * 페이드인-페이드아웃한 뒤 튜토리얼로 자연스럽게 넘기는 시작 연출.
 */
export function IntroSplash({ onDone }: IntroSplashProps) {
  const [step, setStep] = useState<0 | 1>(0)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (step === 0) {
        setStep(1)
      } else {
        onDone()
      }
    }, LOGO_FADE_MS)
    return () => window.clearTimeout(timer)
  }, [step, onDone])

  return (
    <motion.div
      role="status"
      aria-label="Activator 시작 화면"
      initial={{ opacity: 1 }}
      animate={{ opacity: 1 }}
      exit={{
        opacity: 0,
        pointerEvents: 'none',
        transition: { duration: 0.9, ease: [0.22, 1, 0.36, 1] },
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-white select-none"
    >
      {step === 0 ? (
        <motion.div
          key="logo-brand-wordmark"
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: [0, 1, 1, 0], scale: [0.98, 1, 1, 1.01] }}
          transition={{
            duration: LOGO_FADE_SECONDS,
            times: [0, 0.32, 0.68, 1],
            ease: 'easeInOut',
          }}
          className="flex items-center justify-center px-8"
        >
          <img
            src="/activator-logo.png"
            alt="Activator"
            className="h-14 w-auto max-w-[78vw] object-contain sm:h-16"
          />
        </motion.div>
      ) : (
        <motion.div
          key="logo-world-emblem"
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: [0, 1, 1, 0], scale: [0.98, 1, 1, 1.01] }}
          transition={{
            duration: LOGO_FADE_SECONDS,
            times: [0, 0.32, 0.68, 1],
            ease: 'easeInOut',
          }}
          className="flex items-center gap-3.5 px-8"
        >
          <Icon name="world" className="size-13 sm:size-15" />
          <span className="font-sans text-4xl tracking-tight text-ink sm:text-5xl">
            Activator
          </span>
        </motion.div>
      )}
    </motion.div>
  )
}
