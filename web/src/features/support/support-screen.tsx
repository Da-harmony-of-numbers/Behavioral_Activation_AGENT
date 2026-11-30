import { Link, useHydrated, useNavigate } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { motion } from 'motion/react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Field } from '@/components/game/field'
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
import { Textarea } from '@/components/ui/textarea'
import { requestHelp, returnFromSupport } from '@/features/game/game.functions'
import type { Game } from '@/features/game/schemas'
import { useCommand } from '@/features/game/use-command'
import { gentle } from '@/lib/motion'
import { useSupportStore } from './support-store'

/**
 * 연락처는 백엔드에 연결하지 못해도 항상 보여준다.
 * 화면은 언제든 닫을 수 있지만, 지원 모드는 닫아도 풀리지 않고 백엔드가 계속 관리한다.
 */
type SupportScreenProps = { support: Game['support'] | null; children?: ReactNode }

export function SupportScreen({ support, children }: SupportScreenProps) {
  const hold = support?.hold ?? false
  const epoch = support?.epoch
  const markShown = useSupportStore((state) => state.markShown)
  useEffect(() => {
    if (hold && epoch !== undefined) markShown(epoch)
  }, [hold, epoch, markShown])

  return (
    <main className="fixed inset-0 overflow-y-auto overscroll-contain bg-forest/70 px-4 pt-safe-3 pb-safe-3">
      <div className="mx-auto flex max-w-md flex-col gap-4">
        <Link
          to="/"
          className="surface-glass flex min-h-11 items-center gap-2 self-start rounded-full px-4 text-lg text-ink outline-none focus-visible:ring-3 focus-visible:ring-glow"
        >
          <Icon name="back" />
          돌아가기
        </Link>

        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={gentle}
          className="mt-12"
        >
          <Panel className="flex flex-col gap-4 pt-14">
            <span className="surface-plain absolute -top-11 left-1/2 grid size-22 -translate-x-1/2 place-items-center rounded-full [--surface-depth:var(--color-parchment-edge)] [--surface-edge:var(--color-paper)] [--surface:var(--color-parchment)]">
              <Icon
                name="help"
                tone="ember"
                className="size-12 motion-safe:animate-heartbeat"
              />
            </span>
            <div className="text-center">
              <h1 className="text-2xl">혼자 견디지 않아도 괜찮아요</h1>
              <p className="mt-2 text-lg leading-relaxed text-ink-soft">
                {hold && '지금은 활동 제안을 쉬고 있어요. '}
                가까운 사람이나 전문 상담에 연락해 보세요.
              </p>
            </div>

            <div className="rounded-3xl bg-paper p-5 text-center">
              <p className="text-5xl text-clay">109</p>
              <p className="mt-1 text-base text-ink-soft">
                자살예방상담전화 · 24시간, 전국 어디서나
              </p>
              <Button variant="danger" block tilt={false} className="mt-4" asChild>
                <a href="tel:109">지금 전화하기</a>
              </Button>
            </div>
            <Button variant="secondary" block tilt={false} asChild>
              <a href="https://www.129.go.kr/109" target="_blank" rel="noreferrer">
                상담 안내 보기
              </a>
            </Button>
            <p className="text-center text-base">
              지금 바로 위험하다면{' '}
              <a className="text-clay-deep underline underline-offset-4" href="tel:112">
                112
              </a>
              나{' '}
              <a className="text-clay-deep underline underline-offset-4" href="tel:119">
                119
              </a>
              에 연락해 주세요.
            </p>
          </Panel>
        </motion.div>

        {support && (hold ? <ReturnForm epoch={support.epoch} /> : <PauseButton />)}
        {children}
      </div>
    </main>
  )
}

function PauseButton() {
  const help = useCommand(useServerFn(requestHelp))
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="hud" block tilt={false} disabled={help.pending}>
          활동 제안 잠시 쉬기
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle>활동 제안을 쉴까요?</AlertDialogTitle>
        <AlertDialogDescription>
          새 제안과 완료 기록을 잠시 멈춰요. 세계와 지난 기록은 계속 볼 수 있고, 원할 때 이
          화면에서 다시 시작할 수 있어요.
        </AlertDialogDescription>
        <div className="flex flex-col gap-3">
          <AlertDialogAction tilt={false} onClick={() => void help.run({})}>
            쉬기
          </AlertDialogAction>
          <AlertDialogCancel tilt={false}>취소</AlertDialogCancel>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function ReturnForm({ epoch }: { epoch: number }) {
  const navigate = useNavigate()
  const hydrated = useHydrated()
  // 화면이 준비되기 전에 쓴 글도 남도록 값을 state에 두지 않고 입력창에서 바로 읽는다.
  const message = useRef<HTMLTextAreaElement>(null)
  const [empty, setEmpty] = useState(false)
  const back = useCommand(useServerFn(returnFromSupport))
  return (
    <Panel className="flex flex-col gap-4">
      <Field
        label="활동을 다시 시작하고 싶다면"
        hint="지금 상황을 적어 주세요. 먼저 전문가의 확인이 필요할 수도 있어요."
        error={empty ? '지금 상황을 한 줄이라도 적어 주세요.' : undefined}
      >
        {(field) => <Textarea {...field} ref={message} maxLength={2000} />}
      </Field>
      <Button
        variant="secondary"
        block
        tilt={false}
        disabled={!hydrated || back.pending}
        onClick={async () => {
          const text = message.current?.value.trim() ?? ''
          setEmpty(!text)
          if (text && (await back.run({ epoch, message: text }))) await navigate({ to: '/' })
        }}
      >
        다시 시작하기
      </Button>
    </Panel>
  )
}
