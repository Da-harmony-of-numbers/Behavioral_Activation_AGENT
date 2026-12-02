import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { Reveal } from '@/components/game/reveal'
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
import type { Game } from '@/features/game/schemas'
import { missionOf, useDailyQuote } from './companions'
import { LookEditor } from './look-editor'
import { styleFor } from './looks'
import { type Companion, usePeople } from './people-store'
import { PersonPreview } from './person-preview'
import { Portrait } from './portrait'

/** 이름 뒤에 받침에 맞는 목적격 조사(을/를)를 붙인다. 한글로 끝나지 않으면 둘 다 적는다. */
function object(name: string) {
  const code = name.charCodeAt(name.length - 1) - 0xac00
  if (code < 0 || code > 11171) return `${name}을(를)`
  return name + (code % 28 ? '을' : '를')
}

type PersonCardProps = { game: Game; who: string; onClose: () => void }

/**
 * 눌러서 고른 사람을 가까이 보여준다. 미션 동료는 함께하는 미션과 실천한 날, 오늘의 한마디를
 * 보여주고 꾸미거나 보낼 수 있다. 내 캐릭터와 마을 사람은 꾸밀 수 있다.
 */
export function PersonCard({ game, who, onClose }: PersonCardProps) {
  const companion = usePeople((s) =>
    who.startsWith('companion:')
      ? s.companions.find((c) => `companion:${c.id}` === who)
      : undefined,
  )
  if (who === 'player') return <PlayerCard />
  if (companion) return <CompanionCard game={game} companion={companion} onClose={onClose} />
  if (who.startsWith('companion:')) return <p className="text-lg">이 동료는 마을을 떠났어요.</p>
  return <VillagerCard who={who} />
}

function PlayerCard() {
  const avatar = usePeople((s) => s.avatar)
  const setFace = usePeople((s) => s.setFace)
  const setStyle = usePeople((s) => s.setStyle)
  return (
    <div className="stagger-in flex flex-col gap-3">
      <p className="text-lg">나의 모습이에요. 얼굴을 바꾸면 마을 사람들도 나를 닮아 가요.</p>
      <Button block asChild>
        <Link to="/talk">
          <Icon name="talk" tone="paper" />내 캐릭터와 대화하기
        </Link>
      </Button>
      <LookEditor look={avatar} onFace={setFace} onStyle={setStyle} />
    </div>
  )
}

function VillagerCard({ who }: { who: string }) {
  const face = usePeople((s) => s.avatar.face)
  const style = usePeople((s) => s.dressed[who]) ?? styleFor(who)
  const dress = usePeople((s) => s.dress)
  const [editing, setEditing] = useState(false)
  return (
    <div className="stagger-in flex flex-col gap-3">
      {!editing && <PersonPreview look={{ face, style }} />}
      <p className="text-lg">이 시대를 함께 사는 마을 사람이에요.</p>
      <Button variant="secondary" block onClick={() => setEditing((open) => !open)}>
        <Icon name="write" />
        {editing ? '꾸미기 닫기' : '꾸미기'}
      </Button>
      <Reveal show={editing}>
        <LookEditor
          look={{ face, style }}
          onStyle={(patch) => dress(who, { ...style, ...patch })}
        />
      </Reveal>
    </div>
  )
}

function CompanionCard({
  game,
  companion,
  onClose,
}: {
  game: Game
  companion: Companion
  onClose: () => void
}) {
  const face = usePeople((s) => s.avatar.face)
  const update = usePeople((s) => s.updateCompanion)
  const dismiss = usePeople((s) => s.dismiss)
  const [editing, setEditing] = useState(false)
  const mission = missionOf(game, companion)
  const quote = useDailyQuote(game, companion, mission.title)
  const look = { face, style: companion.style }
  const resting = game.support.hold
  return (
    <div className="stagger-in flex flex-col gap-3">
      {!editing && <PersonPreview look={look} />}
      <div className="text-center">
        <p className="text-2xl">{companion.name}</p>
        <p className="text-base text-ink-soft">{companion.role}</p>
      </div>
      {!resting && <p className="text-lg">“{companion.greeting}”</p>}

      {resting ? (
        <p className="text-lg">지금은 함께 쉬고 있어요.</p>
      ) : (
        <>
          <section aria-label="함께하는 미션" className="flex flex-col gap-1">
            <p className="text-base text-ink-soft">함께하는 미션</p>
            <p className="text-lg">{mission.title ?? '지금 진행 중인 미션이 없어요'}</p>
            <p className="text-base">
              {mission.doneToday ? '오늘도 함께했어요.' : '오늘은 아직이에요.'}
            </p>
            <p className="text-base text-ink-soft">지금까지 {mission.days}일 함께했어요.</p>
          </section>
          {mission.title && (
            <section aria-label="오늘의 한마디" className="flex flex-col gap-1">
              <p className="text-base text-ink-soft">오늘의 한마디</p>
              <p className="text-lg">{quote ?? '오늘 건넬 말을 고르고 있어요…'}</p>
            </section>
          )}
          {mission.active && (
            <Button block asChild>
              <Link to="/today">
                <Icon name="today" tone="paper" />
                미션 보기
              </Link>
            </Button>
          )}
        </>
      )}

      <Button variant="secondary" block onClick={() => setEditing((open) => !open)}>
        <Icon name="write" />
        {editing ? '꾸미기 닫기' : '꾸미기'}
      </Button>
      <Reveal show={editing}>
        <LookEditor
          look={look}
          onStyle={(patch) => update(companion.id, { style: { ...companion.style, ...patch } })}
        />
      </Reveal>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="ghost" block>
            마을에서 보내기
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogTitle>{object(companion.name)} 보낼까요?</AlertDialogTitle>
          <AlertDialogDescription>
            미션과 실천 기록은 그대로 남아요. 같은 미션으로 동료를 다시 만들지 않아요.
          </AlertDialogDescription>
          <div className="flex flex-col gap-2">
            <AlertDialogAction
              onClick={() => {
                dismiss(companion.id)
                onClose()
              }}
            >
              보내기
            </AlertDialogAction>
            <AlertDialogCancel>함께 지내기</AlertDialogCancel>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

/** 내 캐릭터와 미션 동료 목록. 누르면 그 사람의 카드를 연다. */
export function PeopleList({ onPick }: { onPick: (who: string) => void }) {
  const avatar = usePeople((s) => s.avatar)
  const companions = usePeople((s) => s.companions)
  const rows = [
    { who: 'player', name: '나', role: '내 캐릭터', look: avatar },
    ...companions.map((c) => ({
      who: `companion:${c.id}`,
      name: c.name,
      role: c.role,
      look: { face: avatar.face, style: c.style },
    })),
  ]
  return (
    <div className="stagger-in flex flex-col gap-2">
      {companions.length === 0 && (
        <p className="text-lg">미션을 시작하면 함께할 동료가 마을에 찾아와요.</p>
      )}
      {rows.map((row) => (
        <Button key={row.who} variant="secondary" block onClick={() => onPick(row.who)}>
          <Portrait look={row.look} className="size-11" />
          <span className="flex-1 text-left">
            {row.name}
            <span className="block text-base text-ink-soft">{row.role}</span>
          </span>
        </Button>
      ))}
    </div>
  )
}
