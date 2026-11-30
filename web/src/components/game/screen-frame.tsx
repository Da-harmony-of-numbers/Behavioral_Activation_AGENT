import type * as React from 'react'

type ScreenFrameProps = {
  top?: React.ReactNode
  bottom?: React.ReactNode
  /** 위아래 UI 사이의 칸. 시트와 카드는 이 안에서 absolute로 놓는다. */
  children?: React.ReactNode
}

/**
 * 세계 위의 화면 틀. 위쪽 UI, 가운데, 아래쪽 UI를 서로 다른 칸에 두어서
 * 높이를 재지 않아도 시트와 탭 바가 겹치지 않는다.
 */
export function ScreenFrame({ top, bottom, children }: ScreenFrameProps) {
  return (
    // clip은 hidden과 달리 포커스가 옮겨가도 스크롤되지 않는다.
    <div className="pointer-events-none fixed inset-0 flex flex-col overflow-clip">
      <div className="pointer-events-auto relative z-10 mx-auto w-full max-w-xl px-3 pt-safe-3">
        {top}
      </div>
      <div className="relative min-h-0 flex-1">{children}</div>
      <div className="pointer-events-auto relative z-10 mx-auto w-full max-w-xl px-3 pb-safe-3">
        {bottom}
      </div>
    </div>
  )
}

/** 가운데 칸의 아래쪽에 놓는 시트와 카드의 공통 위치. 찢어진 가장자리까지 여유를 둔다. */
export const cardSlot =
  'pointer-events-auto absolute inset-x-3 bottom-5 mx-auto max-h-[calc(100%-2rem)] max-w-xl'
