import { Panel } from '@/components/game/panel'
import { ScreenFrame } from '@/components/game/screen-frame'
import { Button } from '@/components/ui/button'
import { eras } from './eras'
import { TUTORIAL_ERAS } from './eras/tutorial'
import { hasVessel } from './progress'
import type { EraId } from './schemas'
import { playLaunch, useWorldStore } from './world-store'
import { SightCaption } from './sight-caption'
import { WorldView } from './world-view'

type EraLabProps = {
  eraId: EraId
  step: number | undefined
  bare: boolean
  onChange: (next: { era?: EraId; step?: number }) => void
}

/** 튜토리얼 장면부터 마지막 시대까지 차례로 넘겨 본다. */
const tutorial = Object.values(TUTORIAL_ERAS)
const all = [...tutorial, ...eras]

export function EraLab({ eraId, step, bare, onChange }: EraLabProps) {
  const index = Math.max(
    0,
    all.findIndex((item) => item.id === eraId),
  )
  const era = all[index]!
  const total = era.upgrades.length
  const unlocked = Math.min(step ?? total, total)
  const sight = era.upgrades[unlocked - 1]?.sight
  return (
    <>
      <WorldView era={era} unlocked={unlocked} />
      <SightCaption era={era} unlocked={unlocked} />
      <ScreenFrame
        bottom={
          !bare && (
            <Panel padding="compact" className="flex flex-col gap-3">
              {/* 시대가 많아 한 줄에 모두 놓지 않고 앞뒤로 넘긴다. */}
              <div className="flex items-center justify-between gap-3">
                <Button
                  variant="secondary"
                  size="compact"
                  disabled={index === 0}
                  onClick={() => onChange({ era: all[index - 1]!.id, step: undefined })}
                >
                  이전 시대
                </Button>
                <p className="text-center text-lg" role="status">
                  {era.name}
                  <span className="block text-sm text-ink-soft">
                    {index < tutorial.length
                      ? `튜토리얼 ${index + 1} · ${tutorial.length}개 중`
                      : `${index - tutorial.length + 1}번째 세계 · ${eras.length}개 중`}
                  </span>
                </p>
                <Button
                  variant="secondary"
                  size="compact"
                  disabled={index === all.length - 1}
                  onClick={() => onChange({ era: all[index + 1]!.id, step: undefined })}
                >
                  다음 시대
                </Button>
              </div>
              <div className="flex items-center justify-between gap-3">
                <Button
                  variant="secondary"
                  size="compact"
                  disabled={unlocked === 0}
                  onClick={() => onChange({ step: unlocked - 1 })}
                >
                  이전
                </Button>
                <p className="text-center text-sm">
                  {unlocked} / {total}
                  <br />
                  {era.upgrades[unlocked - 1]?.name ?? '시작'}
                  {sight && (
                    <span className="block text-ink-soft">
                      {sight.name} · {sight.distance}
                    </span>
                  )}
                </p>
                <Button
                  size="compact"
                  disabled={unlocked === total}
                  onClick={() => onChange({ step: unlocked + 1 })}
                >
                  다음
                </Button>
              </div>
              {hasVessel(era, unlocked) && (
                <Button
                  variant="secondary"
                  block
                  tilt={false}
                  onClick={async () => {
                    await playLaunch(true)
                    useWorldStore.getState().setLaunching(false)
                  }}
                >
                  발사 보기
                </Button>
              )}
            </Panel>
          )
        }
      />
    </>
  )
}
