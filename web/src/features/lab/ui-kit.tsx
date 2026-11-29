import { useState } from 'react'
import { Field } from '@/components/game/field'
import { Panel } from '@/components/game/panel'
import { Button } from '@/components/ui/button'
import { CheckGroup, CheckItem } from '@/components/ui/check-group'
import { Icon, iconNames } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { RadioGroup, RadioItem } from '@/components/ui/radio-group'

export function UiKit() {
  const [energy, setEnergy] = useState('regular')
  const [times, setTimes] = useState(['morning', 'night'])
  return (
    <main className="min-h-full bg-parchment-deep">
      <div className="mx-auto flex max-w-xl flex-col gap-4 p-4">
        <Panel className="flex flex-col gap-4">
          <h1 className="text-xl">아이콘 · 하나에 최대 2색</h1>
          <div className="grid grid-cols-6 gap-4">
            {iconNames.map((name) => (
              <Icon key={name} name={name} className="size-10 justify-self-center" />
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Panel tone="inset" padding="compact" className="flex justify-center gap-3">
              <Icon name="help" tone="ember" className="size-8" />
              <Icon name="spark" tone="ember" className="size-8" />
            </Panel>
            <Panel tone="inset" padding="compact" className="flex justify-center gap-3">
              <Icon name="world" tone="muted" className="size-8" />
              <Icon name="records" tone="muted" className="size-8" />
            </Panel>
            <Panel tone="hud" padding="compact" className="flex justify-center gap-3">
              <Icon name="gate" tone="paper" className="size-8" />
              <Icon name="growth" tone="paper" className="size-8" />
            </Panel>
          </div>
        </Panel>

        <Panel className="flex flex-col gap-3">
          <h2>하나만 선택 · 붙여서</h2>
          <RadioGroup
            orientation="horizontal"
            aria-label="오늘의 기운"
            value={energy}
            onValueChange={setEnergy}
          >
            <RadioItem value="regular">평소 기운이에요</RadioItem>
            <RadioItem value="low">기운이 낮아요</RadioItem>
          </RadioGroup>
          <h2 className="pt-2">여러 개 선택 · 띄워서</h2>
          <CheckGroup aria-label="편한 때" value={times} onValueChange={setTimes}>
            <CheckItem value="morning">아침</CheckItem>
            <CheckItem value="lunch">점심</CheckItem>
            <CheckItem value="evening">저녁</CheckItem>
            <CheckItem value="night">잠들기 전</CheckItem>
          </CheckGroup>
        </Panel>

        <Panel className="flex flex-col gap-3">
          <h2>버튼과 입력</h2>
          <Button block>
            <Icon name="done" tone="paper" />이 행동으로 정하기
          </Button>
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary">더 작게</Button>
            <Button variant="danger">도움이 필요해요</Button>
          </div>
          <Field label="해보고 싶은 행동" hint="오늘 끝낼 수 있는 크기면 좋아요.">
            {(field) => <Input {...field} placeholder="예: 책 두 쪽 읽기" />}
          </Field>
        </Panel>

        <Panel tone="hud" padding="compact" className="flex flex-col gap-2">
          <div className="flex justify-between text-sm">
            <span>석기 시대</span>
            <span>2 / 3</span>
          </div>
          <Progress value={66} aria-label="석기 시대 진행도" />
        </Panel>
      </div>
    </main>
  )
}
