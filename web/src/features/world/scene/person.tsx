import { type ThreeEvent, useFrame } from '@react-three/fiber'
import { type MutableRefObject, type ReactNode, useRef } from 'react'
import {
  type BufferGeometry,
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  type Group,
  SphereGeometry,
  TorusGeometry,
} from 'three'
import { BLUSH, HAIR_COLOR, INK, type Look, OUTFIT, SKIN } from '../people/looks'

/**
 * 직접 그리는 마을 사람. 큰 머리와 작은 몸의 동글동글한 모습이고 +z를 바라본다.
 * 얼굴은 모두가 함께 쓰는 이목구비(face)를, 머리·옷·소품은 사람마다의 꾸밈(style)을 따른다.
 * 키(height)를 1로 보고 그린 뒤 키에 맞춰 키운다.
 */

/** 같은 모양은 한 번만 만든다. */
const cache = new Map<string, BufferGeometry>()
function shared(key: string, make: () => BufferGeometry) {
  let geometry = cache.get(key)
  if (!geometry) cache.set(key, (geometry = make()))
  return geometry
}
const ball = (r: number, cut = 1) =>
  shared(`b${r}${cut}`, () => new SphereGeometry(r, 18, 12, 0, Math.PI * 2, 0, Math.PI * cut))
const rod = (r: number, h: number, top = r) =>
  shared(`r${r}${h}${top}`, () => new CylinderGeometry(top, r, h, 12))
const box = (w: number, h: number, d: number) =>
  shared(`x${w}${h}${d}`, () => new BoxGeometry(w, h, d))
const cone = (r: number, h: number) => shared(`c${r}${h}`, () => new ConeGeometry(r, h, 10))
const arc = (r: number, t: number) =>
  shared(`a${r}${t}`, () => new TorusGeometry(r, t, 6, 12, Math.PI))

type V3 = [number, number, number]
function Part({
  geometry,
  color,
  at = [0, 0, 0],
  turn = [0, 0, 0],
  scale = [1, 1, 1],
}: {
  geometry: BufferGeometry
  color: string
  at?: V3
  turn?: V3
  scale?: V3
}) {
  return (
    <mesh geometry={geometry} position={at} rotation={turn} scale={scale} castShadow>
      <meshLambertMaterial color={color} />
    </mesh>
  )
}

/** 머리 반지름과 머리 가운데 높이 */
const HEAD = 0.3
const HEAD_Y = 0.68
/** 얼굴 앞면(+z) */
const FRONT = HEAD * 0.96

function Face({ look }: { look: Look }) {
  const { eyes, brows, mouth, blush } = look.face
  const eyeY = HEAD_Y + 0.02
  const parts: ReactNode[] = []
  for (const side of [-1, 1]) {
    const x = side * 0.1
    if (eyes === 'dot')
      parts.push(
        <Part
          key={`e${side}`}
          geometry={ball(0.03)}
          color={INK}
          at={[x, eyeY, FRONT]}
          scale={[1, 1.2, 0.6]}
        />,
      )
    else if (eyes === 'round') {
      parts.push(
        <Part
          key={`w${side}`}
          geometry={ball(0.055)}
          color="#ffffff"
          at={[x, eyeY, FRONT - 0.01]}
          scale={[1, 1.1, 0.6]}
        />,
      )
      parts.push(
        <Part
          key={`p${side}`}
          geometry={ball(0.03)}
          color={INK}
          at={[x, eyeY - 0.005, FRONT + 0.02]}
          scale={[1, 1.1, 0.6]}
        />,
      )
    } else if (eyes === 'smile')
      parts.push(
        <Part
          key={`e${side}`}
          geometry={arc(0.035, 0.011)}
          color={INK}
          at={[x, eyeY - 0.015, FRONT + 0.005]}
        />,
      )
    else
      parts.push(
        <Part
          key={`e${side}`}
          geometry={ball(0.04, 0.5)}
          color={INK}
          at={[x, eyeY - 0.01, FRONT]}
          turn={[Math.PI, 0, 0]}
          scale={[1, 0.6, 0.5]}
        />,
      )
    if (brows !== 'none')
      parts.push(
        <Part
          key={`b${side}`}
          geometry={box(0.07, brows === 'bold' ? 0.022 : 0.012, 0.02)}
          color={INK}
          at={[x, eyeY + 0.075, FRONT - 0.01]}
          turn={[0, 0, -side * 0.12]}
        />,
      )
    if (blush)
      parts.push(
        <Part
          key={`k${side}`}
          geometry={ball(0.045)}
          color={BLUSH}
          at={[side * 0.17, eyeY - 0.07, FRONT - 0.04]}
          scale={[1, 0.6, 0.4]}
        />,
      )
  }
  const mouthY = HEAD_Y - 0.1
  if (mouth === 'line')
    parts.push(
      <Part
        key="m"
        geometry={box(0.07, 0.014, 0.02)}
        color={INK}
        at={[0, mouthY, FRONT - 0.02]}
      />,
    )
  else if (mouth === 'smile')
    parts.push(
      <Part
        key="m"
        geometry={arc(0.04, 0.012)}
        color={INK}
        at={[0, mouthY + 0.02, FRONT - 0.02]}
        turn={[0, 0, Math.PI]}
      />,
    )
  else if (mouth === 'open')
    parts.push(
      <Part
        key="m"
        geometry={ball(0.035)}
        color={INK}
        at={[0, mouthY, FRONT - 0.01]}
        scale={[1, 0.8, 0.5]}
      />,
    )
  else
    for (const side of [-1, 1])
      parts.push(
        <Part
          key={`m${side}`}
          geometry={arc(0.022, 0.009)}
          color={INK}
          at={[side * 0.022, mouthY + 0.01, FRONT - 0.02]}
          turn={[0, 0, Math.PI]}
        />,
      )
  return <>{parts}</>
}

function Hair({ look }: { look: Look }) {
  const { hair, hairColor, outfit } = look.style
  const color = HAIR_COLOR[hairColor]!
  const top = (
    <Part
      geometry={ball(HEAD * 1.07, 0.48)}
      color={color}
      at={[0, HEAD_Y + 0.01, -0.02]}
      turn={[-0.35, 0, 0]}
    />
  )
  if (hair === 'short') return top
  if (hair === 'long')
    return (
      <>
        {top}
        <Part
          geometry={ball(HEAD * 0.95)}
          color={color}
          at={[0, HEAD_Y - 0.12, -0.1]}
          scale={[1.05, 1.15, 0.7]}
        />
      </>
    )
  if (hair === 'bun')
    return (
      <>
        {top}
        <Part geometry={ball(0.11)} color={color} at={[0, HEAD_Y + HEAD + 0.06, -0.06]} />
      </>
    )
  if (hair === 'curly')
    return (
      <>
        {Array.from({ length: 9 }, (_, i) => {
          const a = (i / 9) * Math.PI * 2
          return (
            <Part
              key={i}
              geometry={ball(0.1)}
              color={color}
              at={[
                Math.cos(a) * 0.22,
                HEAD_Y + 0.18 + Math.sin(i) * 0.03,
                Math.sin(a) * 0.2 - 0.04,
              ]}
            />
          )
        })}
        <Part geometry={ball(0.13)} color={color} at={[0, HEAD_Y + 0.27, -0.02]} />
      </>
    )
  if (hair === 'cap')
    return (
      <>
        <Part
          geometry={ball(HEAD * 1.08, 0.5)}
          color={OUTFIT[outfit]}
          at={[0, HEAD_Y + 0.03, -0.02]}
          turn={[-0.2, 0, 0]}
        />
        <Part
          geometry={box(0.34, 0.025, 0.2)}
          color={OUTFIT[outfit]}
          at={[0, HEAD_Y + 0.08, FRONT + 0.02]}
          turn={[0.2, 0, 0]}
        />
      </>
    )
  return (
    <>
      {top}
      {[-0.13, 0, 0.13].map((x, i) => (
        <Part
          key={i}
          geometry={cone(0.07, 0.18)}
          color={color}
          at={[x, HEAD_Y + HEAD + 0.03, -0.03]}
          turn={[-0.3, 0, -x * 2]}
        />
      ))}
    </>
  )
}

/** 오른손에 든 소품 */
function Prop({ look }: { look: Look }) {
  const { prop, outfit } = look.style
  switch (prop) {
    case 'book':
      return <Part geometry={box(0.14, 0.17, 0.05)} color="#5f9de0" at={[0, -0.04, 0.05]} />
    case 'ball':
      return <Part geometry={ball(0.08)} color="#f2cc5a" at={[0, -0.06, 0.05]} />
    case 'flower':
      return (
        <>
          <Part geometry={rod(0.008, 0.16)} color="#5fae5a" at={[0, 0, 0.04]} />
          <Part geometry={ball(0.045)} color="#f28fb3" at={[0, 0.09, 0.04]} />
        </>
      )
    case 'cup':
      return <Part geometry={rod(0.045, 0.08, 0.05)} color="#ffffff" at={[0, -0.02, 0.05]} />
    case 'broom':
      return (
        <>
          <Part geometry={rod(0.012, 0.5)} color="#a67c5a" at={[0, 0.05, 0.04]} />
          <Part
            geometry={cone(0.07, 0.14)}
            color="#e8c06a"
            at={[0, -0.22, 0.04]}
            turn={[Math.PI, 0, 0]}
          />
        </>
      )
    case 'pencil':
      return (
        <Part
          geometry={rod(0.014, 0.18)}
          color="#f2cc5a"
          at={[0, 0.02, 0.04]}
          turn={[0.6, 0, 0]}
        />
      )
    case 'bag':
      return <Part geometry={box(0.14, 0.14, 0.07)} color={OUTFIT[outfit]} at={[0, -0.1, 0]} />
    default:
      return null
  }
}

/** 지금 하는 행동. 걷기·쉬기 말고는 모델 클립 이름을 그대로 쓴다. */
export type Act = MutableRefObject<{ name: string; walking: boolean }>

type PersonBodyProps = {
  look: Look
  act: Act
  still: boolean
  onSelect?: (event: ThreeEvent<MouseEvent>) => void
  selected?: boolean
}

export function PersonBody({ look, act, still, onSelect, selected }: PersonBodyProps) {
  const body = useRef<Group>(null)
  const legs = useRef<(Group | null)[]>([])
  const arms = useRef<(Group | null)[]>([])
  const skin = SKIN[look.face.skin]!
  const cloth = OUTFIT[look.style.outfit]
  useFrame(({ clock }) => {
    if (still || !body.current) return
    const t = clock.elapsedTime
    const { name, walking } = act.current
    const [left, right] = arms.current
    const [legL, legR] = legs.current
    let bob = Math.sin(t * 2) * 0.01
    let armL = 0.1
    let armR = -0.1
    let leg = 0
    if (walking) {
      leg = Math.sin(t * 11) * 0.55
      armL = -leg * 0.8
      armR = leg * 0.8
      bob = Math.abs(Math.sin(t * 11)) * 0.03
    } else if (name.startsWith('interact')) {
      armR = -1.2 + Math.sin(t * 6) * 0.35
    } else if (name.startsWith('emote') || name.startsWith('gesture')) {
      bob = Math.abs(Math.sin(t * 6)) * 0.06
      armL = armR = -2.4 + Math.sin(t * 6) * 0.2
    }
    body.current.position.y = bob
    if (legL) legL.rotation.x = leg
    if (legR) legR.rotation.x = -leg
    if (left) left.rotation.x = armL
    if (right) right.rotation.x = armR
  })
  return (
    <group
      onClick={(event) => {
        if (!onSelect) return
        event.stopPropagation()
        onSelect(event)
      }}
    >
      {selected && (
        <mesh rotation-x={-Math.PI / 2} position-y={0.02}>
          <ringGeometry args={[0.3, 0.38, 32]} />
          <meshBasicMaterial color="#ffd36b" toneMapped={false} />
        </mesh>
      )}
      <group ref={body}>
        {/* 다리 */}
        {[-1, 1].map((side, i) => (
          <group
            key={side}
            ref={(g) => void (legs.current[i] = g)}
            position={[side * 0.07, 0.17, 0]}
          >
            <Part geometry={rod(0.055, 0.16)} color="#5a4a5a" at={[0, -0.08, 0]} />
          </group>
        ))}
        {/* 몸 */}
        <Part geometry={rod(0.17, 0.26, 0.13)} color={cloth} at={[0, 0.29, 0]} />
        <Part
          geometry={ball(0.17, 0.5)}
          color={cloth}
          at={[0, 0.16, 0]}
          turn={[Math.PI, 0, 0]}
          scale={[1, 0.4, 1]}
        />
        {/* 팔: 어깨에서 늘어뜨리고, 오른손(+x)에 소품을 든다. */}
        {[-1, 1].map((side, i) => (
          <group
            key={side}
            ref={(g) => void (arms.current[i] = g)}
            position={[side * 0.17, 0.39, 0]}
          >
            <Part geometry={rod(0.045, 0.2)} color={cloth} at={[0, -0.1, 0]} />
            <Part geometry={ball(0.05)} color={skin} at={[0, -0.21, 0]} />
            {side === 1 && (
              <group position={[0, -0.24, 0.02]}>
                <Prop look={look} />
              </group>
            )}
          </group>
        ))}
        {/* 머리와 얼굴 */}
        <Part geometry={ball(HEAD)} color={skin} at={[0, HEAD_Y, 0]} />
        {[-1, 1].map((side) => (
          <Part
            key={side}
            geometry={ball(0.06)}
            color={skin}
            at={[side * HEAD * 0.98, HEAD_Y, 0]}
            scale={[0.5, 1, 0.8]}
          />
        ))}
        <Face look={look} />
        <Hair look={look} />
        {look.style.prop === 'headphones' && (
          <>
            <Part
              geometry={arc(HEAD * 1.1, 0.02)}
              color={INK}
              at={[0, HEAD_Y, 0]}
              turn={[0, Math.PI / 2, 0]}
            />
            {[-1, 1].map((side) => (
              <Part
                key={side}
                geometry={rod(0.07, 0.06)}
                color={cloth}
                at={[side * HEAD * 1.05, HEAD_Y, 0]}
                turn={[0, 0, Math.PI / 2]}
              />
            ))}
          </>
        )}
      </group>
    </group>
  )
}
