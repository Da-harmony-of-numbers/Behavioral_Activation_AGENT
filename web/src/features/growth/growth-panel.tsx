import { useNavigate } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useState } from 'react'
import { Panel } from '@/components/game/panel'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { RadioGroup, RadioItem } from '@/components/ui/radio-group'
import { departWorld } from '@/features/game/game.functions'
import type { WorldProgress } from '@/features/game/schemas'
import { useCommand } from '@/features/game/use-command'

type DepartureSteps = {
  /** 떠나기를 누른 뒤 서버에 보내기 전에 할 일(시트 닫기, 발사 연출) */
  beforeDepart?: () => Promise<void>
  /** 서버 응답을 받은 뒤 할 일. 실패해도 부른다. */
  afterDepart?: () => void
}

type GrowthPanelProps = { world: WorldProgress; built: string[] } & DepartureSteps

/** 이미 생긴 것만 보여준다. 앞으로 생길 것을 보상처럼 미리 알려주지 않는다. */
export function GrowthPanel({ world, built, beforeDepart, afterDepart }: GrowthPanelProps) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3 text-center">
        <Panel tone="inset" padding="compact">
          <p className="text-2xl">{world.completed}번</p>
          <p className="text-sm text-ink-soft">이 시대의 실천</p>
        </Panel>
        <Panel tone="inset" padding="compact">
          <p className="text-2xl">{world.practiceDays}일</p>
          <p className="text-sm text-ink-soft">이 시대에 실천한 날</p>
        </Panel>
      </div>
      {built.length ? (
        <ul className="flex flex-col divide-y-2 divide-parchment-deep">
          {built.map((name) => (
            <li key={name} className="flex items-center gap-3 py-3">
              <Icon name="world" />
              {name}
            </li>
          ))}
        </ul>
      ) : (
        <p>실천을 기록하면 이곳에서 달라진 모습을 볼 수 있어요.</p>
      )}
      {world.departureReady && world.carry.length > 0 && (
        <Departure world={world} beforeDepart={beforeDepart} afterDepart={afterDepart} />
      )}
    </>
  )
}

function Departure({
  world,
  beforeDepart,
  afterDepart,
}: { world: WorldProgress } & DepartureSteps) {
  const navigate = useNavigate()
  const depart = useCommand(useServerFn(departWorld))
  const [planId, setPlanId] = useState(world.carry[0]!.planId)
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button block disabled={depart.pending}>
          <Icon name="gate" tone="paper" />
          다음 시대로 떠나기
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle>다음 시대로 떠날까요?</AlertDialogTitle>
        <AlertDialogDescription>
          지금까지의 실천 기록은 그대로 남아요. 더 머물러도 괜찮아요. 함께 가져갈 행동을 하나
          골라 주세요.
        </AlertDialogDescription>
        <RadioGroup aria-label="가져갈 행동" value={planId} onValueChange={setPlanId}>
          {world.carry.map((item) => (
            <RadioItem key={item.planId} value={item.planId}>
              {item.title}
            </RadioItem>
          ))}
        </RadioGroup>
        <div className="flex flex-col gap-3">
          <AlertDialogAction
            onClick={async () => {
              if (!beforeDepart) {
                if (await depart.run({ world: world.number, planId }))
                  await navigate({ to: '/' })
                return
              }
              await beforeDepart()
              await depart.run({ world: world.number, planId })
              afterDepart?.()
            }}
          >
            떠나기
          </AlertDialogAction>
          <AlertDialogCancel>더 머물기</AlertDialogCancel>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}
