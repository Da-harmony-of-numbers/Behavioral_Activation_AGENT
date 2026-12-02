import { useFrame } from '@react-three/fiber'
import { type ReactNode, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { type Group, MathUtils } from 'three'
import type { Era, Item, ItemOf, Palette } from '../schemas'
import { isPerson, personKey, useLookOf } from '../people/look-of'
import { useWorldStore } from '../world-store'
import { Actor, type Blocked } from './actor'
import { Burst, Comet, Glow, Motes, Orb, Sparkles } from './ambient'
import { CreatureBody } from './creatures'
import { BUILDS, type BuildStyle, buildOf } from './build'
import { Beam, Scaffold } from './build-effects'
import { Fire, Smoke } from './effects'
import { boxOf } from './geometry'
import { KitModel, KitStack } from './kit-model'
import { Landmark } from './landmark'
import { Launch } from './launch'
import { LoadIn } from './load-in'
import { monumentRotor, monumentSmoke } from './monuments'
import {
  buildRotor,
  buildStructure,
  chimneyTop,
  isStructure,
  type StructureItem,
  windmillHub,
} from './structures'
import { Vehicle } from './vehicle'

function Rotor({ size, palette, still }: { size: number; palette: Palette; still: boolean }) {
  const blades = useRef<Group>(null)
  const geometry = useMemo(() => buildRotor(size, palette), [size, palette])
  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame((_, delta) => {
    if (blades.current && !still) blades.current.rotation.z -= Math.min(delta, 0.1) * 0.7
  })
  return (
    <group ref={blades} position={windmillHub(size)}>
      <mesh geometry={geometry} castShadow>
        <meshLambertMaterial vertexColors />
      </mesh>
    </group>
  )
}

type VillagerProps = {
  item: ItemOf<'actor'>
  spot: string
  still: boolean
  blocked?: Blocked
  grade: Palette['kit']
  selectable: boolean
}

/** 직접 그리는 마을 사람. 눌러서 고르면 그 사람의 카드가 열린다. */
function Villager({ item, spot, still, blocked, grade, selectable }: VillagerProps) {
  const key = personKey(item.model, spot)
  const look = useLookOf(item.model, key)
  const selected = useWorldStore((state) => state.focused === key)
  const select = useWorldStore((state) => state.select)
  return (
    <Actor
      item={item}
      grade={grade}
      still={still}
      blocked={blocked}
      look={look}
      selected={selected}
      onSelect={selectable ? () => select(key) : undefined}
    />
  )
}

type MonumentProps = { item: ItemOf<'monument'>; palette: Palette; still: boolean }

/** 대표 건축물의 돌아가는 바퀴·날개와 피어오르는 연기 */
function MonumentExtras({ item, palette, still }: MonumentProps) {
  const spinner = useRef<Group>(null)
  const rotor = useMemo(() => monumentRotor(item, palette), [item, palette])
  useEffect(
    () => () => {
      rotor?.geometry.body.dispose()
      rotor?.geometry.glow?.dispose()
    },
    [rotor],
  )
  useFrame((_, delta) => {
    if (spinner.current && rotor && !still)
      spinner.current.rotation.x += Math.min(delta, 0.1) * rotor.speed
  })
  return (
    <>
      {rotor && (
        <group position={rotor.at}>
          <group ref={spinner}>
            <mesh geometry={rotor.geometry.body} castShadow>
              <meshLambertMaterial vertexColors />
            </mesh>
            {rotor.geometry.glow && (
              <mesh geometry={rotor.geometry.glow}>
                <meshBasicMaterial vertexColors toneMapped={false} />
              </mesh>
            )}
          </group>
        </group>
      )}
      {monumentSmoke(item).map((at, i) => (
        <group key={i} position={at} scale={item.kind === 'coolingtower' ? 2.4 : 1.2}>
          <Smoke at={[0, 0, 0]} still={still} />
        </group>
      ))}
    </>
  )
}

type StructureProps = { item: StructureItem; palette: Palette; still: boolean }

function Structure({ item, palette, still }: StructureProps) {
  const { body, glow } = useMemo(() => buildStructure(item, palette), [item, palette])
  useEffect(
    () => () => {
      body.dispose()
      glow?.dispose()
    },
    [body, glow],
  )
  return (
    <>
      <mesh geometry={body} castShadow receiveShadow>
        <meshLambertMaterial vertexColors />
      </mesh>
      {glow && (
        <mesh geometry={glow}>
          <meshBasicMaterial vertexColors toneMapped={false} />
        </mesh>
      )}
      {item.type === 'windmill' && <Rotor size={item.size} palette={palette} still={still} />}
      {item.type === 'monument' && (
        <MonumentExtras item={item} palette={palette} still={still} />
      )}
      {item.type === 'house' && item.extras.includes('chimney') && (
        <Smoke at={chimneyTop(item)} still={still} />
      )}
    </>
  )
}

/** 이전 단계로 돌아갈 때 사라지는 데 걸리는 시간(초) */
export const EXIT_SECONDS = 0.7

/** 바닥에서 떠 있는 높이 */
const liftOf = (item: Item) =>
  item.type === 'model' ||
  item.type === 'block' ||
  item.type === 'part' ||
  item.type === 'orb' ||
  item.type === 'creature'
    ? item.lift
    : 0

/** 땅을 울리며 지어지는 것은 사라질 때도 먼지가 인다. */
const DUSTY = new Set<BuildStyle>(['drop', 'raise', 'floors'])

type WorldItemProps = {
  item: Item
  palette: Palette
  departure: Era['departure']
  /** 방금 생긴 것이면 나타나기 전까지 기다릴 시간(초) */
  appearAfter: number | null
  /** 이전 단계로 돌아가 사라지는 중이면 사라지기 시작할 때까지 기다릴 시간(초) */
  leaving?: number | null
  /** 사람과 동물이 돌아다니다 부딪히면 안 되는 곳 */
  blocked?: Blocked
  /** 사람이면 시대 안의 자리. 꾸민 모습과 고른 사람을 알아보는 데 쓴다. */
  spot?: string
  /** 사람을 눌러서 고를 수 있는가. 게임 화면에서만 고른다. */
  selectable?: boolean
  still: boolean
}

/**
 * 세계에 놓인 것 하나. 새로 생기면 scene/build.ts에서 정한 방식으로 지어지고,
 * 이전 단계로 돌아가면 그 움직임을 거꾸로 하며 사라진다.
 */
export function WorldItem({
  item,
  palette,
  departure,
  appearAfter,
  leaving = null,
  blocked,
  spot = '',
  selectable = false,
  still,
}: WorldItemProps) {
  const body = useRef<Group>(null)
  const style = buildOf(item)
  const build = BUILDS[style]
  // 빛과 별은 처음에 스스로 밝아지므로 몸을 움직이지 않는다.
  const animate = appearAfter !== null && !still && style !== 'fade'
  const age = useRef(animate ? -appearAfter : Infinity)
  const exit = useRef<number | null>(null)
  // 사라지던 것이 다시 생기면 지어지는 움직임을 처음부터 한 번 더 한다.
  const [returns, setReturns] = useState(0)
  useEffect(() => {
    if (still) return
    if (leaving !== null) {
      exit.current ??= -leaving
    } else if (exit.current !== null) {
      exit.current = null
      age.current = 0
      setReturns((n) => n + 1)
    }
  }, [leaving, still])
  const lift = liftOf(item)
  const face = 'face' in item ? item.face : 0
  /** 물건 자리를 원점으로 한 상자(돌리지 않은 방향)와 연출에 쓰는 크기 */
  const { box, shape, size } = useMemo(() => {
    const world = boxOf(item)
    if (!world || !('at' in item)) return { box: null, shape: { height: 1, width: 1 }, size: 1 }
    const [x, z] = item.at
    const box = {
      minX: world.minX - x,
      maxX: world.maxX - x,
      minY: world.minY - lift,
      maxY: world.maxY - lift,
      minZ: world.minZ - z,
      maxZ: world.maxZ - z,
    }
    const width = Math.max(box.maxX - box.minX, box.maxZ - box.minZ)
    return {
      box,
      shape: { height: box.maxY - box.minY, width },
      size: MathUtils.clamp(width, 0.8, 3),
    }
  }, [item, lift])

  useFrame((_, delta) => {
    const g = body.current
    if (!g) return
    const d = Math.min(delta, 0.05)
    if (exit.current === null && age.current === Infinity) return
    g.position.set(0, 0, 0)
    g.rotation.set(0, 0, 0)
    g.scale.set(1, 1, 1)
    if (exit.current !== null) {
      exit.current += d
      const t = MathUtils.clamp(exit.current / EXIT_SECONDS, 0, 1)
      if (build.leave) build.leave(g, t, shape)
      else build.enter(g, 1 - t, shape)
      return
    }
    age.current += d
    const t = age.current / build.seconds
    if (t < 0) g.scale.setScalar(0.001)
    else if (t >= 1) age.current = Infinity
    else build.enter(g, t, shape)
  })

  if (item.type === 'tree') return null // 나무는 Nature에서 한꺼번에 그린다.
  const grade = palette.kit
  const ambient = { still, appearAfter }

  // 하늘을 가로지르는 혜성은 자리가 따로 없다. 사라질 때는 바로 지운다.
  if (item.type === 'comet') return leaving === null ? <Comet item={item} {...ambient} /> : null

  // 움직이는 것은 처음 나타나는 자리를 중심으로 커지게 한다.
  if (item.type === 'actor' || item.type === 'vehicle') {
    const [x, z] =
      item.type === 'actor'
        ? item.stops[0]!.at
        : item.lane.axis === 'z'
          ? [item.lane.offset, item.start]
          : [item.start, item.lane.offset]
    return (
      <group position={[x, 0, z]}>
        <group ref={body} scale={animate ? 0.001 : 1}>
          <group position={[-x, 0, -z]}>
            <Suspense fallback={null}>
              {item.type === 'actor' ? (
                isPerson(item.model) ? (
                  <Villager
                    item={item}
                    spot={spot}
                    still={still}
                    blocked={blocked}
                    grade={grade}
                    selectable={selectable}
                  />
                ) : (
                  <Actor item={item} grade={grade} still={still} blocked={blocked} />
                )
              ) : (
                <Vehicle item={item} grade={grade} still={still} />
              )}
            </Suspense>
          </group>
        </group>
      </group>
    )
  }

  const fly = (children: ReactNode) =>
    'launch' in item && item.launch ? (
      <Launch
        part={item.launch}
        departure={departure}
        face={face}
        nozzle={
          item.type === 'part' && item.part === 'engine'
            ? [-item.length / 2, item.size * 0.75]
            : undefined
        }
        palette={palette}
        still={still}
      >
        {children}
      </Launch>
    ) : (
      children
    )

  /** 짓는 동안의 효과. start초 뒤에 연출이 시작된다. */
  const effects = (start: number, round: string) =>
    build.effects.map((effect, i) => {
      const key = `${round}-${i}`
      const delay = start + ('at' in effect ? effect.at : 0) * build.seconds
      switch (effect.kind) {
        case 'dust':
          return <Burst key={key} delay={delay} color="#ffc94a" dust="#ffffff" size={size} />
        case 'sparks':
          return <Burst key={key} delay={delay} color={palette.glow} dust={null} size={size} />
        case 'flash':
          return <Burst key={key} delay={delay} color="#ff9a3c" dust={null} size={size} />
        case 'scaffold':
          return (
            box && (
              <group key={key} rotation-y={-MathUtils.degToRad(face)}>
                <Scaffold box={box} delay={start} span={build.seconds} until={effect.until} />
              </group>
            )
          )
        case 'beam':
          return (
            <Beam
              key={key}
              width={size}
              color={palette.glow}
              delay={start}
              span={build.seconds}
              until={effect.until}
            />
          )
      }
    })
  return (
    <group position={[item.at[0], lift, item.at[1]]} rotation-y={MathUtils.degToRad(face)}>
      {animate && returns === 0 && effects(appearAfter!, 'first')}
      {!still && returns > 0 && effects(0, `back${returns}`)}
      {!still && style !== 'fade' && leaving !== null && (
        <Burst
          key="leave"
          delay={leaving + EXIT_SECONDS * 0.3}
          color={DUSTY.has(style) ? '#ffc94a' : palette.glow}
          dust={DUSTY.has(style) ? '#ffffff' : null}
          size={size}
        />
      )}
      <group ref={body} scale={animate ? 0.001 : 1}>
        <Suspense fallback={null}>
          {item.type === 'glow' && <Glow item={item} {...ambient} />}
          {item.type === 'sparkles' && <Sparkles item={item} {...ambient} />}
          {item.type === 'motes' && <Motes item={item} {...ambient} />}
          {item.type === 'landmark' && <Landmark item={item} {...ambient} />}
          {item.type === 'orb' && <Orb item={item} still={still} />}
          {item.type === 'creature' && <CreatureBody item={item} still={still} />}
          {item.type === 'model' && (
            <LoadIn still={still}>{fly(<KitModel item={item} grade={grade} />)}</LoadIn>
          )}
          {(item.type === 'stack' || item.type === 'block') && (
            <LoadIn still={still}>{fly(<KitStack item={item} grade={grade} />)}</LoadIn>
          )}
          {item.type === 'fire' && <Fire size={item.size} palette={palette} still={still} />}
          {isStructure(item) &&
            fly(
              <Spin speed={item.type === 'part' && !still ? item.spin : 0}>
                <Structure item={item} palette={palette} still={still} />
              </Spin>,
            )}
        </Suspense>
      </group>
    </group>
  )
}

/** 회전 거주 고리나 빛 고리처럼 제자리에서 도는 것 */
function Spin({ speed, children }: { speed: number; children: ReactNode }) {
  const group = useRef<Group>(null)
  useFrame((_, delta) => {
    if (group.current && speed)
      group.current.rotation.y += MathUtils.degToRad(speed) * Math.min(delta, 0.1)
  })
  return <group ref={group}>{children}</group>
}
