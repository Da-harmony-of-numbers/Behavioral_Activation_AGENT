import { useFrame } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useRef } from 'react'
import { type Group, MathUtils } from 'three'
import type { Item, Palette } from '../schemas'
import { Actor } from './actor'
import { Fire, Smoke } from './effects'
import { KitModel, KitStack } from './kit-model'
import { Launch } from './launch'
import { LoadIn } from './load-in'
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
      {item.type === 'house' && item.extras.includes('chimney') && (
        <Smoke at={chimneyTop(item)} still={still} />
      )}
    </>
  )
}

const POP_SECONDS = 0.7

/** 살짝 커졌다가 제자리를 찾는다. */
function pop(t: number) {
  const c = 1.7
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2
}

type WorldItemProps = {
  item: Item
  palette: Palette
  /** 방금 생긴 것이면 나타나기 전까지 기다릴 시간(초) */
  appearAfter: number | null
  still: boolean
}

export function WorldItem({ item, palette, appearAfter, still }: WorldItemProps) {
  const root = useRef<Group>(null)
  const age = useRef(appearAfter === null || still ? Infinity : -appearAfter)
  useFrame((_, delta) => {
    if (!root.current || age.current >= POP_SECONDS) return
    age.current += Math.min(delta, 0.05)
    const t = MathUtils.clamp(age.current / POP_SECONDS, 0, 1)
    root.current.scale.setScalar(Math.max(0.001, pop(t)))
  })

  if (item.type === 'tree') return null // 나무는 Nature에서 한꺼번에 그린다.
  const grade = palette.kit

  // 움직이는 것은 처음 나타나는 자리를 중심으로 커지게 한다.
  if (item.type === 'actor' || item.type === 'vehicle') {
    const [x, z] =
      item.type === 'actor'
        ? item.stops[0]!.at
        : item.lane.axis === 'z'
          ? [item.lane.offset, item.start]
          : [item.start, item.lane.offset]
    return (
      <group ref={root} position={[x, 0, z]} scale={Number.isFinite(age.current) ? 0.001 : 1}>
        <group position={[-x, 0, -z]}>
          <Suspense fallback={null}>
            {item.type === 'actor' ? (
              <Actor item={item} grade={grade} still={still} />
            ) : (
              <Vehicle item={item} grade={grade} still={still} />
            )}
          </Suspense>
        </group>
      </group>
    )
  }

  return (
    <group
      ref={root}
      position={[
        item.at[0],
        item.type === 'model' || item.type === 'block' || item.type === 'part' ? item.lift : 0,
        item.at[1],
      ]}
      rotation-y={'face' in item ? MathUtils.degToRad(item.face) : 0}
      scale={Number.isFinite(age.current) ? 0.001 : 1}
    >
      <Suspense fallback={null}>
        {item.type === 'model' && (
          <LoadIn still={still}>
            {item.launch ? (
              <Launch part={item.launch} palette={palette} still={still}>
                <KitModel item={item} grade={grade} />
              </Launch>
            ) : (
              <KitModel item={item} grade={grade} />
            )}
          </LoadIn>
        )}
        {(item.type === 'stack' || item.type === 'block') && (
          <LoadIn still={still}>
            {item.type === 'block' && item.launch ? (
              <Launch part={item.launch} palette={palette} still={still}>
                <KitStack item={item} grade={grade} />
              </Launch>
            ) : (
              <KitStack item={item} grade={grade} />
            )}
          </LoadIn>
        )}
        {item.type === 'fire' && <Fire size={item.size} palette={palette} still={still} />}
        {isStructure(item) &&
          (item.type === 'part' && item.launch ? (
            <Launch part={item.launch} palette={palette} still={still}>
              <Structure item={item} palette={palette} still={still} />
            </Launch>
          ) : (
            <Structure item={item} palette={palette} still={still} />
          ))}
      </Suspense>
    </group>
  )
}
