import { Icon, type IconName } from '@/components/ui/icon'
import { Progress } from '@/components/ui/progress'
import type { WorldProgress } from '@/features/game/schemas'
import { useEraView } from './dev-era'
import type { EraId } from './schemas'

/** 세계 시대의 아이콘. 튜토리얼 시대는 배지를 보여주지 않으므로 석기 아이콘으로 대신한다. */
const eraIcons: Partial<Record<EraId, IconName>> = {
  stone: 'eraStone',
  farming: 'eraFarming',
  medieval: 'eraMedieval',
  industrial: 'eraIndustrial',
  modern: 'eraModern',
  information: 'eraInformation',
  atomic: 'eraAtomic',
  space: 'eraSpace',
  orbit: 'eraOrbit',
  solar: 'eraSolar',
  galaxy: 'eraGalaxy',
  stars: 'eraStars',
  edge: 'eraEdge',
  end: 'eraEnd',
}

/** 지금 시대와 진행도. 세계를 가리지 않게 작게 보여준다. */
export function EraBadge({ world }: { world: WorldProgress }) {
  const { era, percent, preview } = useEraView(world)
  const { completed, required } = world
  return (
    <div className="surface-glass flex min-h-11 min-w-0 items-center gap-2.5 rounded-full py-1 pr-5 pl-3">
      <Icon
        name={eraIcons[era.id] ?? 'eraStone'}
        // 모닥불은 불 색이어야 알아볼 수 있다.
        tone={era.id === 'stone' ? 'ember' : 'forest'}
        className="size-7"
      />
      <div className="min-w-0">
        <p className="flex gap-2 text-base leading-tight">
          <span className="truncate">{era.name}</span>
          <span className="shrink-0 text-ink-soft">
            {preview
              ? '미리보기'
              : required === null
                ? `${completed}번`
                : `${Math.min(completed, required)} / ${required}`}
          </span>
        </p>
        <Progress
          value={percent}
          aria-label={`${era.name} 진행도`}
          className="mt-1 h-1.5 w-28"
        />
      </div>
    </div>
  )
}
