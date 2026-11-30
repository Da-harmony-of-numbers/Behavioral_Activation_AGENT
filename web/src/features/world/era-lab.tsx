import { Panel } from '@/components/game/panel'
import { ScreenFrame } from '@/components/game/screen-frame'
import { Button } from '@/components/ui/button'
import { RadioGroup, RadioItem } from '@/components/ui/radio-group'
import { eras } from './eras'
import { type EraId, eraIdSchema } from './schemas'
import { WorldView } from './world-view'

type EraLabProps = {
  eraId: EraId
  step: number | undefined
  bare: boolean
  onChange: (next: { era?: EraId; step?: number }) => void
}

export function EraLab({ eraId, step, bare, onChange }: EraLabProps) {
  const era = eras.find((item) => item.id === eraId) ?? eras[0]!
  const total = era.upgrades.length
  const unlocked = Math.min(step ?? total, total)
  return (
    <>
      <WorldView era={era} unlocked={unlocked} />
      <ScreenFrame
        bottom={
          !bare && (
            <Panel padding="compact" className="flex flex-col gap-3">
              <RadioGroup
                orientation="horizontal"
                aria-label="시대"
                value={era.id}
                onValueChange={(value) =>
                  onChange({ era: eraIdSchema.parse(value), step: undefined })
                }
              >
                {eras.map((item) => (
                  <RadioItem key={item.id} value={item.id}>
                    {item.name}
                  </RadioItem>
                ))}
              </RadioGroup>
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
                </p>
                <Button
                  size="compact"
                  disabled={unlocked === total}
                  onClick={() => onChange({ step: unlocked + 1 })}
                >
                  다음
                </Button>
              </div>
            </Panel>
          )
        }
      />
    </>
  )
}
