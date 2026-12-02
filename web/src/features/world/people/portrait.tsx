import { ClientOnly } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { usePeople } from './people-store'
import { cn } from '@/lib/utils'
import { BLUSH, HAIR_COLOR, INK, type Look, OUTFIT, SKIN } from './looks'

/**
 * 사람을 정면에서 크게 본 모습. 세계의 사람을 눌렀을 때 가까이 보여주고, 꾸미는 동안 바로 바뀐다.
 * 색은 생김새 데이터(looks.ts)에서 가져온다.
 */
export function Portrait({ look, className }: { look: Look; className?: string }) {
  const { face, style } = look
  const skin = SKIN[face.skin]!
  const hair = HAIR_COLOR[style.hairColor]!
  const cloth = OUTFIT[style.outfit]
  return (
    <svg viewBox="0 0 100 110" aria-hidden="true" className={cn('block', className)}>
      {/* 긴 머리는 머리 뒤로 늘어뜨린다. */}
      {style.hair === 'long' && (
        <rect x="16" y="38" width="68" height="44" rx="14" fill={hair} />
      )}
      <rect x="22" y="80" width="56" height="34" rx="18" fill={cloth} />
      <circle cx="21" cy="52" r="6" fill={skin} />
      <circle cx="79" cy="52" r="6" fill={skin} />
      <circle cx="50" cy="50" r="30" fill={skin} />
      <Hair look={look} color={hair} cloth={cloth} />
      <Eyes eyes={face.eyes} />
      {face.brows !== 'none' && (
        <g stroke={INK} strokeWidth={face.brows === 'bold' ? 3.2 : 1.8} strokeLinecap="round">
          <line x1="33" y1="41" x2="43" y2="40" />
          <line x1="57" y1="40" x2="67" y2="41" />
        </g>
      )}
      {face.blush && (
        <g fill={BLUSH}>
          <ellipse cx="31" cy="61" rx="6" ry="3.5" />
          <ellipse cx="69" cy="61" rx="6" ry="3.5" />
        </g>
      )}
      <Mouth mouth={face.mouth} />
      <Prop prop={style.prop} cloth={cloth} />
    </svg>
  )
}

function Eyes({ eyes }: { eyes: Look['face']['eyes'] }) {
  const pair = (draw: (x: number) => ReactNode) => (
    <>
      {draw(38)}
      {draw(62)}
    </>
  )
  if (eyes === 'dot')
    return pair((x) => <ellipse key={x} cx={x} cy="51" rx="3" ry="3.6" fill={INK} />)
  if (eyes === 'round')
    return pair((x) => (
      <g key={x}>
        <circle cx={x} cy="51" r="6" fill="#ffffff" />
        <circle cx={x} cy="52" r="3.5" fill={INK} />
      </g>
    ))
  if (eyes === 'smile')
    return pair((x) => (
      <path
        key={x}
        d={`M${x - 5} 53 Q${x} 46 ${x + 5} 53`}
        stroke={INK}
        strokeWidth="2.4"
        fill="none"
        strokeLinecap="round"
      />
    ))
  return pair((x) => <path key={x} d={`M${x - 5} 51 Q${x} 56 ${x + 5} 51 Z`} fill={INK} />)
}

function Mouth({ mouth }: { mouth: Look['face']['mouth'] }) {
  const line = { stroke: INK, strokeWidth: 2.2, fill: 'none', strokeLinecap: 'round' as const }
  if (mouth === 'line') return <line x1="45" y1="67" x2="55" y2="67" {...line} />
  if (mouth === 'smile') return <path d="M43 65 Q50 72 57 65" {...line} />
  if (mouth === 'open') return <ellipse cx="50" cy="67" rx="4" ry="3.2" fill={INK} />
  return <path d="M43 66 Q46.5 70 50 66 Q53.5 70 57 66" {...line} />
}

function Hair({ look, color, cloth }: { look: Look; color: string; cloth: string }) {
  const top = (
    <path d="M19 47 Q19 16 50 16 Q81 16 81 47 Q68 30 50 31 Q32 30 19 47 Z" fill={color} />
  )
  switch (look.style.hair) {
    case 'short':
    case 'long':
      return top
    case 'bun':
      return (
        <>
          <circle cx="50" cy="14" r="9" fill={color} />
          {top}
        </>
      )
    case 'curly':
      return (
        <g fill={color}>
          {[22, 30, 40, 50, 60, 70, 78].map((x, i) => (
            <circle
              key={x}
              cx={x}
              cy={i === 0 || i === 6 ? 36 : i === 1 || i === 5 ? 26 : 21}
              r="9"
            />
          ))}
        </g>
      )
    case 'cap':
      return (
        <>
          <path d="M19 44 Q19 14 50 14 Q81 14 81 44 Z" fill={cloth} />
          <rect x="44" y="38" width="44" height="7" rx="3.5" fill={cloth} />
        </>
      )
    case 'spiky':
      return (
        <>
          <path d="M28 26 L33 8 L41 22 L50 4 L59 22 L67 8 L72 26 Z" fill={color} />
          {top}
        </>
      )
  }
}

/** 오른손 자리에 든 소품 */
function Prop({ prop, cloth }: { prop: Look['style']['prop']; cloth: string }) {
  switch (prop) {
    case 'book':
      return <rect x="70" y="84" width="16" height="20" rx="2" fill="#5f9de0" />
    case 'ball':
      return <circle cx="80" cy="94" r="9" fill="#f2cc5a" />
    case 'flower':
      return (
        <>
          <line x1="80" y1="104" x2="80" y2="88" stroke="#5fae5a" strokeWidth="2.5" />
          <circle cx="80" cy="85" r="6" fill="#f28fb3" />
        </>
      )
    case 'cup':
      return <rect x="72" y="88" width="14" height="14" rx="3" fill="#ffffff" />
    case 'broom':
      return (
        <>
          <line x1="84" y1="70" x2="84" y2="96" stroke="#a67c5a" strokeWidth="3" />
          <path d="M77 96 H91 L88 108 H80 Z" fill="#e8c06a" />
        </>
      )
    case 'pencil':
      return (
        <rect
          x="76"
          y="80"
          width="6"
          height="24"
          rx="2"
          fill="#f2cc5a"
          transform="rotate(20 79 92)"
        />
      )
    case 'bag':
      return (
        <rect
          x="70"
          y="90"
          width="18"
          height="16"
          rx="4"
          fill={cloth}
          stroke={INK}
          strokeWidth="1.5"
        />
      )
    case 'headphones':
      return (
        <>
          <path
            d="M18 50 Q18 12 50 12 Q82 12 82 50"
            stroke={INK}
            strokeWidth="3.5"
            fill="none"
          />
          <rect x="12" y="44" width="10" height="16" rx="4" fill={cloth} />
          <rect x="78" y="44" width="10" height="16" rx="4" fill={cloth} />
        </>
      )
    default:
      return null
  }
}

export function PlayerPortrait() {
  const avatar = usePeople((s) => s.avatar)
  return (
    <ClientOnly>
      <Portrait look={avatar} className="size-full" />
    </ClientOnly>
  )
}
