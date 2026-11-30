import { Icon } from '@/components/ui/icon'
import type { Game } from '@/features/game/schemas'
import { dayLabel } from '@/lib/time'

export function RecordsList({ records, today }: Pick<Game, 'records' | 'today'>) {
  if (!records.length) return <p>실천한 행동이 여기에 하나씩 쌓여요.</p>
  return (
    <ul className="flex flex-col divide-y-2 divide-parchment-deep">
      {records.map((record) => (
        <li key={record.key} className="flex items-center gap-3 py-3">
          <Icon name="done" className="size-8" />
          <div>
            <p>{record.title}</p>
            <p className="text-sm text-ink-soft">
              {dayLabel(record.day, today)}
              {record.minutes !== null && ` · ${record.minutes}분`}
            </p>
          </div>
        </li>
      ))}
    </ul>
  )
}
