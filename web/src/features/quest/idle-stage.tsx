import { Link } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useState } from 'react'
import { Field } from '@/components/game/field'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { RadioGroup, RadioItem } from '@/components/ui/radio-group'
import { Textarea } from '@/components/ui/textarea'
import { askForQuest, continueHabit, reviewQuest } from '@/features/game/game.functions'
import { energySchema, type Player, type StageOf } from '@/features/game/schemas'
import { useCommand } from '@/features/game/use-command'
import { localDay } from '@/lib/time'
import { useQuestDraft } from './quest-draft-store'

type IdleStageProps = {
  stage: StageOf<'idle'>
  /** 가치를 정하지 않은 기존 사용자는 null */
  player: Player | null
  timezone: string
  /** 최근의 한 장면을 묻는 질문 */
  sceneQuestion: string
  /** 내 정보를 고칠 수 있는 화면인지. 시작하는 중에는 고칠 수 없다. */
  editable: boolean
}

export function IdleStage({
  stage,
  player,
  timezone,
  sceneQuestion,
  editable,
}: IdleStageProps) {
  // 미리 적어 둔 행동이 있으면 첫 목표에서 그 문구부터 보여준다.
  const candidate = stage.hasHabit ? '' : (player?.actionCandidate ?? '')
  const [mode, setMode] = useState<'suggest' | 'direct'>(candidate ? 'direct' : 'suggest')
  const energy = useQuestDraft((draft) => draft.energy)
  const scene = useQuestDraft((draft) => draft.scene)
  const action = useQuestDraft((draft) => draft.action) ?? candidate
  const update = useQuestDraft((draft) => draft.update)
  const reset = useQuestDraft((draft) => draft.reset)
  const ask = useCommand(useServerFn(askForQuest))
  const resume = useCommand(useServerFn(continueHabit))
  const review = useCommand(useServerFn(reviewQuest))
  const { reviewDay } = stage

  if (reviewDay) {
    return (
      <>
        <p>정한 행동을 마쳤어요. 여기서 쉬어도 되고, 다음에 할 날을 정해도 돼요.</p>
        <Button
          block
          disabled={review.pending}
          onClick={() => void review.run({ day: reviewDay })}
        >
          <Icon name="growth" tone="paper" />
          다음 실천 정하기
        </Button>
      </>
    )
  }

  const direct = mode === 'direct'
  return (
    <form
      className="stagger-in flex flex-col gap-4"
      onSubmit={async (event) => {
        event.preventDefault()
        if (!player) return
        const { area, value, preference, routine } = player
        const about = { area, value, preference, routine }
        const day = localDay(timezone)
        if (await ask.run({ ...about, day, energy, mode, scene, action })) reset()
      }}
    >
      <RadioGroup
        orientation="horizontal"
        aria-label="오늘의 기운"
        value={energy}
        onValueChange={(next) => update({ energy: energySchema.parse(next) })}
      >
        <RadioItem value="regular">평소 기운이에요</RadioItem>
        <RadioItem value="low">기운이 낮아요</RadioItem>
      </RadioGroup>

      {stage.hasHabit && (
        <Button
          block
          disabled={resume.pending}
          onClick={() => void resume.run({ day: localDay(timezone), energy })}
        >
          <Icon name="today" tone="paper" />
          지난 행동 이어가기
        </Button>
      )}

      {player ? (
        <>
          <RadioGroup
            orientation="horizontal"
            aria-label="행동을 정하는 방법"
            value={mode}
            onValueChange={(next) => setMode(next === 'direct' ? 'direct' : 'suggest')}
          >
            <RadioItem value="suggest">추천받기</RadioItem>
            <RadioItem value="direct">직접 정하기</RadioItem>
          </RadioGroup>

          {direct ? (
            <Field label="해보고 싶은 행동" hint="어디까지 하면 끝인지 알 수 있게 적어 주세요.">
              {(field) => (
                <Input
                  {...field}
                  maxLength={160}
                  placeholder="예: 책 두 쪽 읽기"
                  value={action}
                  onChange={(event) => update({ action: event.target.value })}
                />
              )}
            </Field>
          ) : (
            <Field label={sceneQuestion} hint="떠오르지 않으면 비워 두세요.">
              {(field) => (
                <Textarea
                  {...field}
                  maxLength={500}
                  value={scene}
                  onChange={(event) => update({ scene: event.target.value })}
                />
              )}
            </Field>
          )}
          <Button
            type="submit"
            variant={stage.hasHabit ? 'secondary' : 'primary'}
            block
            disabled={ask.pending || (direct && !action.trim())}
          >
            <Icon
              name={direct ? 'write' : 'spark'}
              tone={stage.hasHabit ? 'forest' : 'paper'}
            />
            {ask.pending
              ? '행동을 고르고 있어요'
              : direct
                ? '이 행동 확인하기'
                : '행동 추천받기'}
          </Button>
          {editable && (
            <p className="text-center text-base text-ink-soft">
              {player.preference
                ? `편한 방식 · ${player.preference} `
                : '편한 방식도 알려주세요 '}
              <Link to="/profile" className="text-moss-deep underline underline-offset-4">
                {player.preference ? '바꾸기' : '정하기'}
              </Link>
            </p>
          )}
        </>
      ) : (
        <Button variant="secondary" block asChild>
          <Link to="/profile">소중하게 여기는 것 정하기</Link>
        </Button>
      )}
    </form>
  )
}
