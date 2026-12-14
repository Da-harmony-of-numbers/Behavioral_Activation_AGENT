import { useNavigate } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { Button } from '@/components/ui/button'
import { forgetSession } from './game.functions'

/** 개발할 때만 보인다. 지금 사용자의 데이터는 그대로 두고 새 사용자로 시작한다. */
export function DevReset({
  variant = 'ghost',
  block = true,
}: {
  variant?: 'ghost' | 'hud'
  block?: boolean
}) {
  const navigate = useNavigate()
  const forget = useServerFn(forgetSession)
  if (!import.meta.env.DEV) return null
  return (
    <Button
      variant={variant}
      block={block}
      tilt={false}
      onClick={async () => {
        await forget()
        await navigate({ to: '/start', reloadDocument: true })
      }}
    >
      개발용 · 새 사용자로 시작
    </Button>
  )
}
