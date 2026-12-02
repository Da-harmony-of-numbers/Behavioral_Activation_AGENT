import { Field } from '@/components/game/field'
import { Panel } from '@/components/game/panel'
import { Reveal } from '@/components/game/reveal'
import { StepTitle } from '@/components/game/step-title'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { RadioGroup, RadioItem } from '@/components/ui/radio-group'
import { Textarea } from '@/components/ui/textarea'
import { ROUTINES, VARIED_ROUTINE } from '@/features/game/routines'
import { type Area, areaSchema } from '@/features/game/schemas'
import { AREAS } from './areas'
import {
  changeArea,
  chosenPreference,
  CUSTOM,
  type Form,
  noteOf,
  preferenceOf,
  UNSURE,
  valueOf,
} from './profile-form'

type StepProps = { form: Form; update: (patch: Partial<Form>) => void }
type AreaStepProps = StepProps & { area: Area }

/** 이름과 자주 반복되는 순간. 내 정보를 고칠 때는 한 화면에 함께 보여준다. */
export function BasicsStep({ form, update }: StepProps) {
  return (
    <>
      <NameStep form={form} update={update} />
      <RoutineStep form={form} update={update} />
    </>
  )
}

export function NameStep({ form, update }: StepProps) {
  return (
    <>
      <StepTitle note="선택 사항이에요. 비워 두고 넘어가도 돼요.">
        어떻게 불러드릴까요?
      </StepTitle>
      <Field label="이름이나 별명">
        {(field) => (
          <Input
            {...field}
            maxLength={12}
            autoComplete="off"
            value={form.name}
            onChange={(event) => update({ name: event.target.value })}
          />
        )}
      </Field>
    </>
  )
}

export function RoutineStep({ form, update }: StepProps) {
  return (
    <>
      <div className="flex flex-col gap-2">
        <p id="routine-label" className="text-lg">
          하루에서 자주 반복되는 순간이 있나요?
        </p>
        <p className="text-sm text-ink-soft">
          첫 행동을 정할 때 시작하기 좋은 순간으로 보여드려요.
        </p>
        <RadioGroup
          aria-labelledby="routine-label"
          value={form.routineChoice}
          onValueChange={(routineChoice) => update({ routineChoice })}
        >
          {[...ROUTINES, VARIED_ROUTINE].map((option) => (
            <RadioItem key={option} value={option}>
              {option}
            </RadioItem>
          ))}
          <RadioItem value={CUSTOM}>직접 쓰기</RadioItem>
        </RadioGroup>
        <Reveal show={form.routineChoice === CUSTOM}>
          <Field label="자주 반복되는 순간">
            {(field) => (
              <Input
                {...field}
                maxLength={160}
                placeholder="예: 저녁 산책을 마친 뒤"
                value={form.routineText}
                onChange={(event) => update({ routineText: event.target.value })}
              />
            )}
          </Field>
        </Reveal>
      </div>
    </>
  )
}

export function AreaStep({ form, update }: StepProps) {
  const name = form.name.trim()
  return (
    <>
      <StepTitle note="요즘 일상에서 한 가지 더 챙기고 싶은 부분은 어디인가요?">
        {name && `${name}님, `}요즘 무엇을 더 챙기고 싶나요?
      </StepTitle>
      <RadioGroup
        aria-label="챙기고 싶은 부분"
        value={form.area ?? ''}
        onValueChange={(next) => update(changeArea(areaSchema.parse(next)))}
      >
        {areaSchema.options.map((id) => (
          <RadioItem key={id} value={id}>
            <span className="block">{AREAS[id].label}</span>
            <span className="block text-base opacity-75">{AREAS[id].hint}</span>
          </RadioItem>
        ))}
      </RadioGroup>
    </>
  )
}

export function ValueStep({ form, update, area }: AreaStepProps) {
  const { valueQuestion, values } = AREAS[area]
  const { valueChoice, valueTexts } = form
  return (
    <>
      <StepTitle note="하나를 고른 뒤 내 말로 고쳐도 돼요.">{valueQuestion}</StepTitle>
      <RadioGroup
        aria-label={valueQuestion}
        value={valueChoice}
        onValueChange={(next) =>
          update({
            valueChoice: next,
            valueTexts: { [next]: next === CUSTOM ? '' : next, ...valueTexts },
          })
        }
      >
        {values.map((option) => (
          <RadioItem key={option} value={option}>
            {option}
          </RadioItem>
        ))}
        <RadioItem value={CUSTOM}>내 말로 쓰기</RadioItem>
      </RadioGroup>
      <Reveal show={!!valueChoice}>
        <Field label="내게 소중한 것" hint="짧은 한 문장이면 충분해요.">
          {(field) => (
            <Textarea
              {...field}
              className="min-h-16"
              maxLength={240}
              value={valueTexts[valueChoice] ?? ''}
              onChange={(event) =>
                update({ valueTexts: { ...valueTexts, [valueChoice]: event.target.value } })
              }
            />
          )}
        </Field>
      </Reveal>
    </>
  )
}

type ActionStepProps = {
  sentence: string
  /** 행동을 담아둘지 답하기 전에는 null */
  keep: boolean | null
  onKeep: (keep: boolean) => void
  reason: string
  onReason: (reason: string) => void
}

/** 가치 대신 행동을 적었을 때 한 번만 묻는다. 원래 문장은 지우지 않는다. */
export function ActionStep({ sentence, keep, onKeep, reason, onReason }: ActionStepProps) {
  return (
    <>
      <StepTitle>해보고 싶은 행동인가요?</StepTitle>
      <Panel tone="inset" padding="compact" className="text-lg">
        {sentence}
      </Panel>
      <div className="flex flex-col gap-2">
        <p id="keep-label" className="text-lg">
          첫 행동 후보로 담아둘까요?
        </p>
        <RadioGroup
          orientation="horizontal"
          aria-labelledby="keep-label"
          value={keep === null ? '' : keep ? 'yes' : 'no'}
          onValueChange={(next) => onKeep(next === 'yes')}
        >
          <RadioItem value="yes">담아둘게요</RadioItem>
          <RadioItem value="no">괜찮아요</RadioItem>
        </RadioGroup>
      </div>
      <Reveal show={keep !== null}>
        <Field
          label="이 행동을 통해 일상에서 무엇을 더 챙기고 싶나요?"
          hint="예: 혼자 생각할 여유를 갖고 싶어요."
        >
          {(field) => (
            <Textarea
              {...field}
              className="min-h-16"
              maxLength={240}
              value={reason}
              onChange={(event) => onReason(event.target.value)}
            />
          )}
        </Field>
      </Reveal>
    </>
  )
}

export function PreferenceStep({ form, update, area }: AreaStepProps) {
  const { label, preferenceQuestion, preferences } = AREAS[area]
  const chosen = chosenPreference(form)
  const saved = preferenceOf(form)
  return (
    <>
      <StepTitle note={preferenceQuestion}>나에게 편한 방식</StepTitle>
      <RadioGroup
        aria-label={preferenceQuestion}
        value={form.preferenceChoice}
        // 방식이 바뀌면 기억해도 되는지 다시 묻는다.
        onValueChange={(preferenceChoice) => update({ preferenceChoice, remember: null })}
      >
        {preferences.map((option) => (
          <RadioItem key={option} value={option}>
            {option}
          </RadioItem>
        ))}
        <RadioItem value={CUSTOM}>직접 쓰기</RadioItem>
        <RadioItem value={UNSURE}>아직 잘 모르겠어요</RadioItem>
      </RadioGroup>
      <Reveal show={form.preferenceChoice === CUSTOM}>
        <Field label="나에게 편한 방식">
          {(field) => (
            <Input
              {...field}
              maxLength={160}
              value={form.preferenceText}
              onChange={(event) =>
                update({ preferenceText: event.target.value, remember: null })
              }
            />
          )}
        </Field>
      </Reveal>
      <Reveal show={!!chosen && !form.noteOpen}>
        <Button variant="ghost" block onClick={() => update({ noteOpen: true })}>
          경험을 덧붙일래요
        </Button>
      </Reveal>
      <Reveal show={!!chosen && form.noteOpen}>
        <div className="flex flex-col gap-3">
          <Field
            label="최근에 그런 방식이 편했던 순간이 있었나요?"
            hint="쓴 글은 위험 신호가 있는지만 확인하고 저장하지 않아요."
          >
            {(field) => (
              <Textarea
                {...field}
                className="min-h-16"
                maxLength={500}
                value={form.note}
                onChange={(event) => update({ note: event.target.value })}
              />
            )}
          </Field>
          <Button
            variant="ghost"
            block
            onClick={() => update({ noteOpen: false, note: '', remember: null })}
          >
            덧붙이지 않을래요
          </Button>
        </div>
      </Reveal>
      <Reveal show={!!noteOf(form)}>
        <div className="flex flex-col gap-2">
          <p id="remember-label" className="text-lg">
            앞으로 제안할 때 ‘{chosen}’ 방식이 편하다고 기억할까요?
          </p>
          <RadioGroup
            orientation="horizontal"
            aria-labelledby="remember-label"
            value={form.remember ?? ''}
            onValueChange={(next) => update({ remember: next === 'yes' ? 'yes' : 'no' })}
          >
            <RadioItem value="yes">기억해 주세요</RadioItem>
            <RadioItem value="no">이번엔 괜찮아요</RadioItem>
          </RadioGroup>
        </div>
      </Reveal>

      <Panel tone="inset" className="flex flex-col gap-3" aria-label="저장할 내용">
        <div>
          <p className="text-sm text-moss-deep">소중하게 여기는 것</p>
          <p className="text-lg">
            {label} · {valueOf(form)}
          </p>
        </div>
        <div>
          <p className="text-sm text-moss-deep">시작하기 편한 방식</p>
          <p className="text-lg">{saved || '나중에 정할게요'}</p>
        </div>
        {form.actionCandidate && (
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm text-moss-deep">첫 행동 후보</p>
              <p className="text-lg">{form.actionCandidate}</p>
            </div>
            <Button
              variant="ghost"
              size="compact"
              aria-label="첫 행동 후보 빼기"
              onClick={() => update({ actionCandidate: '' })}
            >
              빼기
            </Button>
          </div>
        )}
      </Panel>
    </>
  )
}
