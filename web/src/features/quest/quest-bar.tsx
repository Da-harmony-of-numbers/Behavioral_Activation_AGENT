import { Link } from '@tanstack/react-router'
import { motion } from 'motion/react'
import { Panel } from '@/components/game/panel'
import { cardSlot } from '@/components/game/screen-frame'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import type { Stage } from '@/features/game/schemas'
import { paperCard } from '@/lib/motion'
import { questSummary } from './quest-summary'

/** 세계 화면에서 지금 할 일 하나를 알려주는 종이 카드 */
export function QuestBar({ stage }: { stage: Stage }) {
  const { icon, text, cta } = questSummary(stage)
  return (
    <motion.div
      variants={paperCard}
      initial="hidden"
      animate="shown"
      exit="gone"
      className={cardSlot}
    >
      <Panel tone="torn" className="flex items-center gap-3 px-5 py-4">
        <Icon name={icon} className="size-8" />
        <p className="line-clamp-2 min-w-0 flex-1 text-lg leading-snug">{text}</p>
        <Button size="compact" asChild>
          <Link to="/today">{cta}</Link>
        </Button>
      </Panel>
    </motion.div>
  )
}
