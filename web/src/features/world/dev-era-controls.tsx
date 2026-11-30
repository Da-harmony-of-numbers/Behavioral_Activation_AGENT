import { Panel } from '@/components/game/panel'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { RadioGroup, RadioItem } from '@/components/ui/radio-group'
import { useDevEra } from './dev-era'
import { eras } from './eras'

/** 개발할 때만 보인다. 저장된 진행도는 그대로 두고 화면에 보이는 시대만 앞뒤로 넘긴다. */
type DevEraControlsProps = {
  current: number
  /** 지금 보이는 시대에 우주선이 있을 때만 준다. 떠나지 않고 발사 연출만 본다. */
  onLaunch?: () => void
}

export function DevEraControls({ current, onLaunch }: DevEraControlsProps) {
  const enabled = useDevEra((s) => s.enabled)
  const number = useDevEra((s) => s.number)
  const setEnabled = useDevEra((s) => s.setEnabled)
  const show = useDevEra((s) => s.show)
  if (!import.meta.env.DEV) return null

  const shown = Math.min(number ?? current, eras.length)
  return (
    <Panel tone="inset" padding="compact" className="flex flex-col gap-3">
      <p id="dev-mode-label" className="text-lg">
        개발자 모드
      </p>
      <RadioGroup
        orientation="horizontal"
        aria-labelledby="dev-mode-label"
        value={enabled ? 'on' : 'off'}
        onValueChange={(value) => setEnabled(value === 'on')}
      >
        <RadioItem value="off">끄기</RadioItem>
        <RadioItem value="on">켜기</RadioItem>
      </RadioGroup>
      {enabled && (
        <>
          <div className="flex items-center justify-between gap-3">
            <Button
              variant="secondary"
              size="compact"
              disabled={shown <= 1}
              onClick={() => show(shown - 1)}
            >
              <Icon name="back" />
              이전 시대
            </Button>
            <p className="text-center text-sm" role="status">
              {eras[shown - 1]!.name}
              <br />
              {shown} / {eras.length}
            </p>
            <Button
              size="compact"
              disabled={shown >= eras.length}
              onClick={() => show(shown + 1)}
            >
              다음 시대
              <Icon name="next" tone="paper" />
            </Button>
          </div>
          {onLaunch && (
            <Button variant="secondary" block tilt={false} onClick={onLaunch}>
              발사 연출 보기
            </Button>
          )}
          <Button
            variant="ghost"
            block
            tilt={false}
            disabled={number === null}
            onClick={() => show(null)}
          >
            저장된 시대로 돌아가기
          </Button>
          <p className="text-sm text-ink-soft">
            화면에 보이는 시대만 바뀌어요. 저장된 진행도와 기록은 그대로예요.
          </p>
        </>
      )}
    </Panel>
  )
}
