import { useQueryClient } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { AnimatePresence, motion } from 'motion/react'
import { type ReactNode, useEffect, useState } from 'react'
import { StepTitle } from '@/components/game/step-title'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { saveArea, saveBasics, saveProfile } from '@/features/game/game.functions'
import { gameQuery } from '@/features/game/game-query'
import type { Profile } from '@/features/game/schemas'
import { useTutorial } from '@/features/game/tutorial-store'
import { useCommand } from '@/features/game/use-command'
import { stepSlide } from '@/lib/motion'
import { localDay } from '@/lib/time'
import { AREAS } from './areas'
import { HelperVoice } from './helper-voice'
import { looksLikeAction } from './looks-like-action'
import {
  CUSTOM,
  formOf,
  needsAnswer,
  noteOf,
  preferenceOf,
  routineOf,
  valueOf,
} from './profile-form'
import { type Page, useProfileForm } from './profile-form-store'
import {
  ActionStep,
  AreaStep,
  BasicsStep,
  NameStep,
  PreferenceStep,
  RoutineStep,
  ValueStep,
} from './profile-steps'
import { TUTORIAL_SCRIPT } from './tutorial-script'

type ProfileFlowProps = {
  profile: Profile
  timezone: string
  /** 처음 보여줄 화면. resume은 저장한 영역에서 이어갈지 묻는다. */
  first: Page | 'resume'
  /** 시작할 때는 저장한 뒤 바로 첫 행동을 찾고, 고칠 때는 저장만 한다. */
  mode: 'start' | 'edit'
  onSaved?: () => void
}

/** 기본 정보 → 영역 → 가치 → 편한 방식. 처음 시작할 때와 나중에 고칠 때 함께 쓴다. */
export function ProfileFlow({ profile, timezone, first, mode, onSaved }: ProfileFlowProps) {
  const queryClient = useQueryClient()
  const changes = useProfileForm((state) => state.changes)
  const savedPage = useProfileForm((state) => state.page)
  const direction = useProfileForm((state) => state.direction)
  const update = useProfileForm((state) => state.update)
  const move = useProfileForm((state) => state.go)
  const reset = useProfileForm((state) => state.reset)
  const basics = useCommand(useServerFn(saveBasics))
  const pause = useCommand(useServerFn(saveArea))
  const finish = useCommand(useServerFn(saveProfile))
  const [failed, setFailed] = useState(false)
  const [keep, setKeep] = useState<boolean | null>(null)
  const [reason, setReason] = useState('')
  // 처음 시작할 때는 이름과 하루의 순간을 따로 묻는다.
  const [part, setPart] = useState<'name' | 'routine'>('name')
  const setStage = useTutorial((state) => state.setStage)

  const form = { ...formOf(profile), ...changes }
  const { area } = form
  const value = valueOf(form)
  const pending = basics.pending || pause.pending || finish.pending
  // 값이 빠진 채로 뒤 단계에 머물지 않게 한다.
  const wanted = savedPage ?? first
  const needsArea = wanted === 'value' || wanted === 'action' || wanted === 'preference'
  const page =
    needsArea && !area
      ? 'area'
      : (wanted === 'action' || wanted === 'preference') && !value
        ? 'value'
        : wanted

  // 처음 시작할 때는 조력자가 단계마다 말을 건네고, 단계마다 생물이 한 번씩 진화한다.
  const scene =
    mode !== 'start'
      ? null
      : page === 'basics'
        ? part === 'name'
          ? TUTORIAL_SCRIPT.name()
          : TUTORIAL_SCRIPT.routine(form.name)
        : page === 'area' || page === 'resume'
          ? TUTORIAL_SCRIPT.area(form.name)
          : page === 'value' || page === 'action'
            ? TUTORIAL_SCRIPT.value(form.name)
            : page === 'preference'
              ? TUTORIAL_SCRIPT.preference(form.name)
              : null
  const stage = scene?.stage
  useEffect(() => {
    if (stage) setStage(stage)
  }, [stage, setStage])

  function go(next: Page | null, way: 1 | -1 = 1) {
    setFailed(false)
    move(next, way)
  }

  /** 실패하면 화면과 입력을 그대로 둔다. 지원 모드가 시작됐다면 저장되지 않았으므로 넘어가지 않는다. */
  async function saved(request: Promise<boolean>) {
    const ok = await request
    setFailed(!ok)
    return ok && !queryClient.getQueryData(gameQuery.queryKey)?.support.hold
  }

  async function submit() {
    if (page === 'basics' && mode === 'start' && part === 'name') {
      setPart('routine')
    } else if (page === 'basics') {
      const { name } = form
      if (await saved(basics.run({ name, routine: routineOf(form) }))) go('area')
    } else if (page === 'area') {
      go('value')
    } else if (page === 'value') {
      if (form.actionAsked || !looksLikeAction(value)) return go('preference')
      setKeep(null)
      setReason('')
      go('action')
    } else if (page === 'action') {
      answerAction(reason.trim())
    } else if (page === 'preference' && area) {
      const request = finish.run({
        day: localDay(timezone),
        area,
        value,
        preference: preferenceOf(form),
        actionCandidate: form.actionCandidate,
        note: noteOf(form),
      })
      if (!(await saved(request))) return
      reset()
      onSaved?.()
    }
  }

  function answerAction(nextValue: string) {
    update({
      actionAsked: true,
      actionCandidate: keep ? value : '',
      ...(nextValue !== value && {
        valueChoice: CUSTOM,
        valueTexts: { ...form.valueTexts, [CUSTOM]: nextValue },
      }),
    })
    go('preference')
  }

  const label = (text: string) => (pending ? '저장하고 있어요' : failed ? '다시 저장' : text)
  const back = (to: Page, text = '이전') => (
    <Button variant="ghost" block disabled={pending} onClick={() => go(to, -1)}>
      {text}
    </Button>
  )
  const next = (text: string, enabled = true) => (
    <Button type="submit" block disabled={!enabled || pending}>
      {label(text)}
      <Icon name="next" tone="paper" />
    </Button>
  )

  let body: ReactNode
  let buttons: ReactNode
  if (page === 'basics' && mode === 'start') {
    if (part === 'name') {
      body = <NameStep form={form} update={update} />
      buttons = next(form.name.trim() ? '다음' : '건너뛰기')
    } else {
      body = <RoutineStep form={form} update={update} />
      buttons = (
        <>
          {next(routineOf(form) ? '다음' : '건너뛰기')}
          <Button variant="ghost" block disabled={pending} onClick={() => setPart('name')}>
            이전
          </Button>
        </>
      )
    }
  } else if (page === 'basics') {
    body = <BasicsStep form={form} update={update} />
    buttons = next(form.name.trim() || routineOf(form) ? '다음' : '건너뛰기')
  } else if (page === 'area') {
    body = <AreaStep form={form} update={update} />
    buttons = (
      <>
        {next('다음', !!area)}
        {back('basics')}
      </>
    )
  } else if (page === 'resume' && area) {
    body = (
      <StepTitle note="지난번에 고른 부분을 저장해 두었어요.">
        선택한 ‘{AREAS[area].label}’에서 소중한 가치를 정해볼까요?
      </StepTitle>
    )
    buttons = (
      <>
        <Button block onClick={() => go('value')}>
          이어서 정하기
          <Icon name="next" tone="paper" />
        </Button>
        <Button variant="ghost" block onClick={() => go('area', -1)}>
          다른 부분 고르기
        </Button>
      </>
    )
  } else if (page === 'value' && area) {
    body = <ValueStep form={form} update={update} area={area} />
    buttons = (
      <>
        {next('다음', !!value)}
        <div className="grid grid-cols-[2fr_3fr] gap-3">
          {back('area')}
          {mode === 'start' && (
            <Button
              variant="ghost"
              disabled={pending}
              onClick={async () => {
                // 쓰던 문장은 이번 방문 동안만 남겨 둔다.
                if (await saved(pause.run({ area }))) go(null, -1)
              }}
            >
              나중에 이어하기
            </Button>
          )}
        </div>
      </>
    )
  } else if (page === 'action') {
    body = (
      <ActionStep
        sentence={value}
        keep={keep}
        onKeep={setKeep}
        reason={reason}
        onReason={setReason}
      />
    )
    buttons = (
      <>
        {next('이 마음으로 정하기', keep !== null && !!reason.trim())}
        <Button
          variant="secondary"
          block
          disabled={keep === null}
          onClick={() => answerAction(value)}
        >
          처음 쓴 문장 그대로 쓰기
        </Button>
        {back('value')}
      </>
    )
  } else if (page === 'preference' && area) {
    body = <PreferenceStep form={form} update={update} area={area} />
    buttons = (
      <>
        {next(mode === 'start' ? '저장하고 첫 행동 찾기' : '저장하기', !needsAnswer(form))}
        {back('value', '수정하기')}
      </>
    )
  }

  return (
    <AnimatePresence mode="wait" initial={false} custom={direction}>
      <motion.form
        key={page === 'basics' ? `basics-${part}` : page}
        custom={direction}
        variants={stepSlide}
        initial="hidden"
        animate="shown"
        exit="gone"
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        {scene ? (
          <HelperVoice key={scene.id} scene={scene}>
            {body}
            <div className="mt-1 flex flex-col gap-2">{buttons}</div>
          </HelperVoice>
        ) : (
          <>
            {body}
            <div className="mt-1 flex flex-col gap-2">{buttons}</div>
          </>
        )}
      </motion.form>
    </AnimatePresence>
  )
}
