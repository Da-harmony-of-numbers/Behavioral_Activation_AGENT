import { Panel } from '@/components/game/panel'
import type { Quest } from '@/features/game/schemas'
import { dayLabel } from '@/lib/time'

type QuestCardProps = { quest: Quest; today: string; timezone: string }

export function QuestCard({ quest, today, timezone }: QuestCardProps) {
  const when = quest.startsAt
    ? new Intl.DateTimeFormat('ko-KR', {
        hour: 'numeric',
        minute: '2-digit',
        timeZone: timezone,
      }).format(new Date(quest.startsAt))
    : quest.cue || '편한 때'
  return (
    <Panel tone="inset" className="flex flex-col gap-2">
      <p className="text-sm text-moss-deep">
        {quest.day && `${dayLabel(quest.day, today)} · `}
        {when} · {quest.minutes}분
      </p>
      <p className="text-lg">{quest.title}</p>
      {quest.rationale && quest.rationale !== quest.title && (
        <p className="text-sm text-ink-soft">{quest.rationale}</p>
      )}
    </Panel>
  )
}
