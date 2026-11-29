import { useNavigate } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { Field } from '@/components/game/field'
import { Panel } from '@/components/game/panel'
import { Reveal } from '@/components/game/reveal'
import { ScreenFrame } from '@/components/game/screen-frame'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { RadioGroup, RadioItem } from '@/components/ui/radio-group'
import { beginJourney } from '@/features/game/game.functions'
import { type Area, areaSchema } from '@/features/game/schemas'
import { useCommand } from '@/features/game/use-command'
import { HelpButton } from '@/features/support/help-button'
import { paperCard, stepSlide } from '@/lib/motion'
import { AREAS } from './areas'

const CUSTOM = 'custom'

export function StartScreen() {
  const navigate = useNavigate()
  const begin = useCommand(useServerFn(beginJourney))
  const [name, setName] = useState('')
  const [area, setArea] = useState<Area | null>(null)
  /** 고른 문장 또는 '직접 쓸게요' */
  const [choice, setChoice] = useState('')
  const [custom, setCustom] = useState('')
  const value = (choice === CUSTOM ? custom : choice).trim()
  const direction = area === null ? -1 : 1

  return (
    <ScreenFrame
      top={
        <div className="flex items-center justify-between">
          <Panel
            tone="glass"
            padding="none"
            className="flex min-h-11 items-center gap-2 rounded-full px-4 text-lg"
          >
            <Icon name="world" />
            Activator
          </Panel>
          <HelpButton />
        </div>
      }
      bottom={
        <motion.form
          variants={paperCard}
          initial="hidden"
          animate="shown"
          onSubmit={async (event) => {
            event.preventDefault()
            if (area && value && (await begin.run({ name, area, value })))
              await navigate({ to: '/' })
          }}
        >
          <Panel tone="torn" padding="none">
            <div className="max-h-[calc(100dvh-7rem)] overflow-x-hidden overflow-y-auto overscroll-contain p-5">
              <AnimatePresence mode="wait" initial={false} custom={direction}>
                {area === null ? (
                  <motion.div
                    key="area"
                    custom={direction}
                    variants={stepSlide}
                    initial="hidden"
                    animate="shown"
                    exit="gone"
                    className="flex flex-col gap-4"
                  >
                    <h1 className="text-2xl">어떤 부분을 돌보고 싶나요?</h1>
                    <RadioGroup
                      aria-label="돌보고 싶은 부분"
                      value=""
                      onValueChange={(next) => setArea(areaSchema.parse(next))}
                    >
                      {areaSchema.options.map((id) => (
                        <RadioItem key={id} value={id}>
                          <span className="block">{AREAS[id].label}</span>
                          <span className="block text-base opacity-75">{AREAS[id].hint}</span>
                        </RadioItem>
                      ))}
                    </RadioGroup>
                  </motion.div>
                ) : (
                  <motion.div
                    key={area}
                    custom={direction}
                    variants={stepSlide}
                    initial="hidden"
                    animate="shown"
                    exit="gone"
                    className="flex flex-col"
                  >
                    <h1 className="mb-4 text-2xl">어떤 마음으로 지내고 싶나요?</h1>
                    <RadioGroup
                      aria-label={`${AREAS[area].label}에서 중요한 것`}
                      value={choice}
                      onValueChange={setChoice}
                    >
                      {AREAS[area].values.map((option) => (
                        <RadioItem key={option} value={option}>
                          {option}
                        </RadioItem>
                      ))}
                      <RadioItem value={CUSTOM}>직접 쓸게요</RadioItem>
                    </RadioGroup>
                    <Reveal show={choice === CUSTOM}>
                      <div className="pt-4">
                        <Field label="내게 중요한 것" hint="짧은 한 문장이면 충분해요.">
                          {(field) => (
                            <Input
                              {...field}
                              autoFocus
                              maxLength={240}
                              value={custom}
                              onChange={(event) => setCustom(event.target.value)}
                            />
                          )}
                        </Field>
                      </div>
                    </Reveal>
                    <Reveal show={!!value}>
                      <div className="pt-4">
                        <Field label="불러 줄 이름 (선택)">
                          {(field) => (
                            <Input
                              {...field}
                              maxLength={12}
                              value={name}
                              onChange={(event) => setName(event.target.value)}
                            />
                          )}
                        </Field>
                      </div>
                    </Reveal>
                    <div className="mt-5 flex flex-col gap-2">
                      <Button type="submit" block disabled={!value || begin.pending}>
                        <Icon name="gate" tone="paper" />
                        {begin.pending ? '준비하고 있어요' : '여정 시작하기'}
                      </Button>
                      <Button
                        variant="ghost"
                        block
                        onClick={() => {
                          setArea(null)
                          setChoice('')
                        }}
                      >
                        다른 부분 고르기
                      </Button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </Panel>
        </motion.form>
      }
    />
  )
}
