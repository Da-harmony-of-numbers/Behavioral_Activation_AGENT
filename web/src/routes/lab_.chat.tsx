import { createFileRoute, notFound } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import { z } from 'zod'
import { Panel } from '@/components/game/panel'
import { ScreenFrame } from '@/components/game/screen-frame'
import { RadioGroup, RadioItem } from '@/components/ui/radio-group'
import { CharacterStage } from '@/features/chat/character-stage'
import { type Preset, presetSchema } from '@/features/chat/schemas'
import { PRESET_LABEL } from '@/features/chat/expression'
import { eras } from '@/features/world/eras'
import { PlayerPortrait } from '@/features/world/people/portrait'
import { WorldView } from '@/features/world/world-view'

const phaseSchema = z.enum(['listening', 'thinking', 'speaking'])
const PHASE_LABEL = { listening: '듣기', thinking: '생각', speaking: '말하기' } as const

const searchSchema = z.object({
  phase: phaseSchema.default('speaking').catch('speaking'),
  preset: presetSchema.default('encourage').catch('encourage'),
})

/** 개발할 때만 여는 음성 무대 미리보기. 마이크 없이 상태와 표정을 바꿔 보고, 말하기는 가짜 목소리로 움직인다. */
export const Route = createFileRoute('/lab_/chat')({
  validateSearch: searchSchema,
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound()
  },
  component: StageLab,
})

function StageLab() {
  const { phase, preset } = Route.useSearch()
  const navigate = Route.useNavigate()
  const level = useRef(0)
  useEffect(() => {
    let frame = 0
    const tick = (time: number) => {
      // 말소리처럼 크기가 오르내리는 가짜 목소리
      const voice = Math.abs(Math.sin(time / 90) * Math.sin(time / 370))
      level.current = phase === 'speaking' ? voice : 0
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [phase])
  const era = eras[0]!
  return (
    <>
      <WorldView era={era} unlocked={era.upgrades.length} />
      <ScreenFrame>
        <Panel
          tone="torn"
          className="pointer-events-auto absolute inset-x-3 bottom-5 mx-auto flex max-w-xl flex-col gap-3"
        >
          <CharacterStage
            portrait={<PlayerPortrait />}
            phase={phase}
            preset={preset}
            level={level}
            ground={era.palette.ground}
          />
          <RadioGroup
            orientation="horizontal"
            aria-label="통화 상태"
            value={phase}
            onValueChange={(value) =>
              void navigate({ search: (s) => ({ ...s, phase: phaseSchema.parse(value) }) })
            }
          >
            {phaseSchema.options.map((option) => (
              <RadioItem key={option} value={option}>
                {PHASE_LABEL[option]}
              </RadioItem>
            ))}
          </RadioGroup>
          <RadioGroup
            orientation="horizontal"
            aria-label="답의 태도"
            value={preset}
            onValueChange={(value) =>
              void navigate({
                search: (s) => ({ ...s, preset: presetSchema.parse(value) as Preset }),
              })
            }
          >
            {presetSchema.options.map((option) => (
              <RadioItem key={option} value={option}>
                {PRESET_LABEL[option]}
              </RadioItem>
            ))}
          </RadioGroup>
        </Panel>
      </ScreenFrame>
    </>
  )
}
