import { ClientOnly } from '@tanstack/react-router'
import { motion } from 'motion/react'
import { Component, lazy, type ReactNode, Suspense, useState } from 'react'
import type { Insets } from './scene/miniature'
import type { Era } from './schemas'
import { useWorldStore } from './world-store'

const loadCanvas = () => import('./scene/world-canvas')
const WorldCanvas = lazy(loadCanvas)
// 화면이 준비되기를 기다리지 않고 3D 코드를 바로 받기 시작한다.
if (!import.meta.env.SSR) void loadCanvas()

/**
 * 세계를 맞출 때 UI가 가린다고 보는 높이(px). 실제 UI 높이를 따라가면
 * 카드가 바뀔 때마다 배경이 움직이므로 모든 화면에서 이 값을 그대로 쓴다.
 */
const FRAME: Insets = { top: 72, bottom: 196 }

class SceneBoundary extends Component<
  { children: ReactNode; onError: () => void },
  { failed: boolean }
> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onError()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

type WorldViewProps = {
  era: Era
  unlocked: number
  paused?: boolean
  /** 내 캐릭터와 미션 동료를 마을에 세운다. */
  cast?: boolean
}

/**
 * 화면 맨 뒤의 세계. 화면을 옮겨도 다시 만들지 않도록 _world.tsx에서 한 번만 그린다.
 * 3D는 브라우저에서만 불러오고, 실패해도 나머지 화면은 그대로 쓸 수 있다.
 */
export function WorldView({ era, unlocked, paused = false, cast = false }: WorldViewProps) {
  const failed = useWorldStore((state) => state.sceneFailed)
  const markFailed = useWorldStore((state) => state.markSceneFailed)
  const [readyEra, setReadyEra] = useState<Era['id'] | null>(null)
  const ready = failed || readyEra === era.id
  const built = era.upgrades.slice(0, unlocked).map((upgrade) => upgrade.name)
  const summary = built.length
    ? `지금까지 생긴 것: ${built.join(', ')}`
    : '아직 시작하는 땅이에요.'
  return (
    <div className="fixed inset-0 overflow-clip bg-forest">
      <div role="img" aria-label={`${era.name}. ${summary}`} className="absolute inset-0">
        <ClientOnly>
          <SceneBoundary onError={markFailed}>
            <Suspense fallback={null}>
              <WorldCanvas
                era={era}
                unlocked={unlocked}
                insets={FRAME}
                paused={paused}
                cast={cast}
                onReady={setReadyEra}
              />
            </Suspense>
          </SceneBoundary>
        </ClientOnly>
      </div>
      {/* 처음 열거나 시대가 바뀔 때 막이 걷히듯 세계를 보여준다. */}
      <motion.div
        aria-hidden="true"
        data-slot="curtain"
        initial={false}
        animate={{ opacity: ready ? 0 : 1 }}
        transition={{ duration: ready ? 0.7 : 0.2, ease: 'easeOut' }}
        className="pointer-events-none absolute inset-0 bg-forest"
      />
      {failed && (
        <div className="absolute inset-0 grid place-content-center gap-2 p-8 text-center text-parchment">
          <p className="text-2xl">{era.name}</p>
          <p>{summary}</p>
          <p className="text-sm">
            이 기기에서는 3D를 열 수 없지만 실천과 기록은 그대로 쓸 수 있어요.
          </p>
        </div>
      )}
    </div>
  )
}
