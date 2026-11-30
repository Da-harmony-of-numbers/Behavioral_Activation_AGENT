import { AnimatePresence, motion } from 'motion/react'
import type * as React from 'react'
import { spring } from '@/lib/motion'

/** 조건에 따라 나타나는 입력칸 등을 부드럽게 펼치고 접는다. */
export function Reveal({ show, children }: { show: boolean; children: React.ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={spring}
          className="-mx-1 shrink-0 overflow-hidden"
        >
          {/* 포커스 표시가 잘리지 않게 여백을 둔다. */}
          <div className="p-1">{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
