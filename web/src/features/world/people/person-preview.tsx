import { ClientOnly } from '@tanstack/react-router'
import { Component, lazy, type ReactNode, Suspense } from 'react'
import { cn } from '@/lib/utils'
import type { Look } from './looks'
import { Portrait } from './portrait'

const PreviewCanvas = lazy(() => import('../scene/person-preview-canvas'))

/** 3D를 쓸 수 없으면 그림으로 대신 보여준다. */
class Fallback extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

/** 사람을 3D로 크게 보여준다. 끌어서 돌려 볼 수 있고, 읽는 동안과 3D를 못 쓰는 기기에서는 그림을 보여준다. */
export function PersonPreview({ look, className }: { look: Look; className?: string }) {
  const picture = <Portrait look={look} className="mx-auto h-full" />
  return (
    <div
      role="img"
      aria-label="꾸민 모습 미리보기. 끌어서 돌려 볼 수 있어요."
      className={cn('mx-auto aspect-square w-48 touch-none', className)}
    >
      <ClientOnly fallback={picture}>
        <Fallback fallback={picture}>
          <Suspense fallback={picture}>
            <PreviewCanvas look={look} />
          </Suspense>
        </Fallback>
      </ClientOnly>
    </div>
  )
}
