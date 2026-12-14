import { motion } from 'motion/react'
import type * as React from 'react'
import { Panel } from '@/components/game/panel'
import { ScreenFrame } from '@/components/game/screen-frame'
import { Icon } from '@/components/ui/icon'
import { paperCard } from '@/lib/motion'

type StartFrameProps = {
  /** 오른쪽 위에 둘 것 */
  help?: React.ReactNode
  /** 카드 대신 화면 가운데 칸에 놓을 것 */
  notice?: React.ReactNode
  children?: React.ReactNode
}

/** 세계 홈이 열리기 전의 화면 틀 */
export function StartFrame({ help, notice, children }: StartFrameProps) {
  return (
    <ScreenFrame
      top={
        <div className="flex items-center justify-between gap-3">
          <Panel
            tone="glass"
            padding="none"
            className="flex min-h-10 shrink-0 items-center gap-2 rounded-full px-3.5 py-1.5 text-base whitespace-nowrap"
          >
            <Icon name="world" className="size-5 shrink-0" />
            <h1 className="leading-none whitespace-nowrap">Activator</h1>
          </Panel>
          {help}
        </div>
      }
      bottom={
        children && (
          <motion.div variants={paperCard} initial="hidden" animate="shown">
            <Panel tone="torn" padding="none">
              <div
                data-slot="card-scroll"
                className="max-h-[calc(100dvh-7rem)] overflow-x-hidden overflow-y-auto overscroll-contain p-5"
              >
                {children}
              </div>
            </Panel>
          </motion.div>
        )
      }
    >
      {notice}
    </ScreenFrame>
  )
}
