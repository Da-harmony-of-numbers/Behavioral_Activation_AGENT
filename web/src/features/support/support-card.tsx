import { Link } from '@tanstack/react-router'
import { motion } from 'motion/react'
import { Panel } from '@/components/game/panel'
import { cardSlot } from '@/components/game/screen-frame'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { paperCard } from '@/lib/motion'

/** 지원 모드에서 활동 카드 대신 보여준다. 닫을 수 없고 바로 전화할 수 있다. */
export function SupportCard() {
  return (
    <motion.div
      variants={paperCard}
      initial="hidden"
      animate="shown"
      exit="gone"
      className={cardSlot}
    >
      <Panel padding="compact" className="flex items-center gap-3">
        <Icon name="help" tone="ember" className="size-9" />
        <Link
          to="/support"
          className="min-w-0 flex-1 rounded-control text-lg leading-snug underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring"
        >
          활동 제안을 쉬고 있어요. 도움 보기
        </Link>
        <Button variant="danger" size="compact" tilt={false} asChild>
          <a href="tel:109">109 전화</a>
        </Button>
      </Panel>
    </motion.div>
  )
}
