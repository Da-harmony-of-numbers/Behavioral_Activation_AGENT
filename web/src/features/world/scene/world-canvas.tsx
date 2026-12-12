import { MapControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { NoToneMapping, type OrthographicCamera, PCFShadowMap } from 'three'
import { castItems } from '../people/cast'
import { usePeople } from '../people/people-store'
import type { Era } from '../schemas'
import { useWorldStore } from '../world-store'
import type { Blocked } from './actor'
import { type Box, boxOf, CAMERA, distanceToPatch, toScreen } from './geometry'
import { Ground } from './ground'
import { type Insets, Miniature } from './miniature'
import { Nature } from './nature'
import { StarStream } from './star-stream'
import { useReducedMotion } from './use-reduced-motion'
import { EXIT_SECONDS, WorldItem } from './world-item'

/** 화면이 커져도 한 번에 그리는 픽셀 수가 이보다 많아지지 않게 해상도를 낮춘다. */
const MOST_PIXELS = 2_400_000
const SHARPEST = 1.75

/**
 * 휴대폰에서는 가로 폭, 넓은 화면에서는 세로 길이에 마을을 맞추고,
 * 위아래 UI를 뺀 영역의 한가운데에 마을을 둔다.
 */
function FitCamera({ top, bottom }: Insets) {
  const camera = useThree((state) => state.camera as OrthographicCamera)
  const size = useThree((state) => state.size)
  const setDpr = useThree((state) => state.setDpr)
  const invalidate = useThree((state) => state.invalidate)
  useLayoutEffect(() => {
    const { width, height } = size
    setDpr(
      Math.min(window.devicePixelRatio, SHARPEST, Math.sqrt(MOST_PIXELS / (width * height))),
    )
    camera.zoom = Math.min(width / 12.5, height / 18)
    camera.setViewOffset(width, height, 0, (bottom - top) / 2, width, height)
    invalidate()
  }, [camera, size, setDpr, invalidate, top, bottom])
  return null
}

/** 그림자는 천천히 움직이므로 두 프레임에 한 번만 다시 그린다. */
function ShadowPace({ still }: { still: boolean }) {
  const gl = useThree((state) => state.gl)
  const frame = useRef(0)
  useEffect(() => {
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
  }, [gl])
  useFrame(() => {
    frame.current += 1
    if (still || frame.current % 2 === 0) gl.shadowMap.needsUpdate = true
  })
  return null
}

function Lights({ era }: { era: Era }) {
  const { sun, sky, shade } = era.palette
  return (
    <>
      <hemisphereLight args={[sky, shade, 2.1]} />
      <directionalLight
        castShadow
        color={sun}
        intensity={2.3}
        position={[-9, 24, 13]}
        shadow-mapSize={[2048, 2048]}
        shadow-radius={5}
        shadow-bias={-0.0004}
        shadow-normalBias={0.05}
      >
        <orthographicCamera attach="shadow-camera" args={[-24, 24, 24, -24, 1, 70]} />
      </directionalLight>
    </>
  )
}

/** 사람과 동물이 지나가면 안 되는 곳: 땅에 놓인 물건, 물·찻길·선로, 화면 밖 */
function useBlocked(era: Era, unlocked: number): Blocked {
  return useMemo(() => {
    const boxes = [...era.base, ...era.upgrades.slice(0, unlocked).flatMap((u) => u.items)]
      .map((item) => boxOf(item))
      .filter((box): box is Box => box !== null && box.minY < 1)
    const closed = era.patches.filter(
      (patch) => patch.shape === 'rail' || ['road', 'bed', 'water'].includes(patch.surface),
    )
    const margin = 0.22
    return (at) => {
      const [across, depth] = toScreen(at)
      if (Math.abs(across) > 5.2 || depth < -11 || depth > 12) return true
      if (closed.some((patch) => distanceToPatch(at, patch) < margin)) return true
      return boxes.some(
        (box) =>
          at[0] > box.minX - margin &&
          at[0] < box.maxX + margin &&
          at[1] > box.minZ - margin &&
          at[1] < box.maxZ + margin,
      )
    }
  }, [era, unlocked])
}

/** 이전 단계로 돌아가면 없어지는 것들이 사라지는 움직임을 마칠 때까지 그려 둔다(ms). */
const LEAVE_MS = (EXIT_SECONDS + 0.5) * 1000 + 100

type ItemsProps = { era: Era; unlocked: number; still: boolean; cast: boolean }

function Items({ era, unlocked, still, cast }: ItemsProps) {
  const markShown = useWorldStore((state) => state.markShown)
  // 처음 열었을 때는 연출하지 않고, 보고 있는 동안 늘어난 것만 하나씩 나타나게 한다.
  const [seen] = useState(() => {
    const { shown } = useWorldStore.getState()
    // 튜토리얼처럼 처음부터 보여줄 변화가 있는 시대는 첫 단계부터 연출한다.
    if (era.reveal) return 0
    return shown?.era === era.id ? Math.min(shown.unlocked, unlocked) : unlocked
  })
  useEffect(() => markShown(era.id, unlocked), [era.id, unlocked, markShown])
  // 줄어든 단계도 잠시 남겨 두고 사라지게 한다. 늘어나면 바로 그린다.
  const [drawn, setDrawn] = useState(unlocked)
  useEffect(() => {
    if (unlocked >= drawn || still) {
      setDrawn(unlocked)
      return
    }
    const timer = setTimeout(() => setDrawn(unlocked), LEAVE_MS)
    return () => clearTimeout(timer)
  }, [unlocked, drawn, still])
  const blocked = useBlocked(era, unlocked)
  const shared = {
    palette: era.palette,
    departure: era.departure,
    still,
    blocked,
    selectable: cast,
  }
  // 땅이 있는 시대에는 내 캐릭터와 미션 동료가 마을의 빈자리에 선다.
  const companions = usePeople((state) => state.companions)
  const villagers = useMemo(
    () => (cast && era.cruise === 0 ? castItems(blocked, companions) : []),
    [cast, era.cruise, blocked, companions],
  )
  return (
    <>
      {era.base.map((item, i) => (
        <WorldItem
          key={i}
          item={item}
          spot={`${era.id}:base-${i}`}
          appearAfter={null}
          {...shared}
        />
      ))}
      {era.upgrades.slice(0, Math.max(unlocked, drawn)).flatMap((upgrade, step) =>
        upgrade.items.map((item, i) => (
          <WorldItem
            key={`${step}-${i}`}
            item={item}
            spot={`${era.id}:${step}-${i}`}
            // 한 단계에서 생기는 것들이 하나씩 차례로 자리를 잡는다.
            appearAfter={step >= seen ? 0.35 + i * 0.3 : null}
            // 사라질 때는 나중에 생긴 것부터 빠르게 차례로 빠진다.
            leaving={
              step >= unlocked ? Math.min(0.5, (upgrade.items.length - 1 - i) * 0.1) : null
            }
            {...shared}
          />
        )),
      )}
      {villagers.map((item) => (
        <WorldItem key={item.model} item={item} appearAfter={0.2} {...shared} />
      ))}
    </>
  )
}

/**
 * 땅과 집을 한 번 그리면 바로 알린다. 파일로 된 모델은 기다리지 않고,
 * 읽는 대로 부드럽게 나타나게 한다(LoadIn).
 */
function FirstFrame({ onReady }: { onReady: () => void }) {
  const frames = useRef(0)
  const invalidate = useThree((state) => state.invalidate)
  useFrame(() => {
    frames.current += 1
    if (frames.current < 3) invalidate()
    if (frames.current === 3) onReady()
  })
  return null
}

type WorldCanvasProps = {
  era: Era
  unlocked: number
  insets: Insets
  /** 다른 화면이 세계를 덮고 있으면 멈춘다. */
  paused: boolean
  onReady: (eraId: Era['id']) => void
  /** 내 캐릭터와 미션 동료를 세운다. 처음 시작하는 동안에는 세우지 않는다. */
  cast: boolean
}

export default function WorldCanvas({
  era,
  unlocked,
  insets,
  paused,
  onReady,
  cast,
}: WorldCanvasProps) {
  const still = useReducedMotion()
  return (
    <Canvas
      orthographic
      flat
      frameloop={still || paused ? 'demand' : 'always'}
      shadows={{ type: PCFShadowMap }}
      camera={{ position: [...CAMERA], near: 1, far: 140 }}
      // 계단 현상은 Miniature의 렌더 타깃에서 없애므로 화면 쪽에서는 하지 않는다.
      gl={{
        antialias: false,
        toneMapping: NoToneMapping,
        powerPreference: 'high-performance',
      }}
    >
      <color attach="background" args={[era.palette.ground]} />
      <FitCamera {...insets} />
      <ShadowPace still={still} />
      <Lights era={era} />
      <Ground era={era} />
      <Nature era={era} unlocked={unlocked} still={still} />
      {era.cruise > 0 && (
        <StarStream
          key={`stream-${era.id}`}
          speed={era.cruise}
          colors={[era.palette.bank, era.palette.glow, '#ffffff']}
          still={still}
        />
      )}
      <Items key={`items-${era.id}`} era={era} unlocked={unlocked} still={still} cast={cast} />
      <FirstFrame key={`ready-${era.id}`} onReady={() => onReady(era.id)} />
      <Miniature {...insets} />
      {/* 시점은 고정하고 확대·축소만 할 수 있다. 드래그해도 움직이지 않는다. */}
      <MapControls
        enablePan={false}
        enableRotate={false}
        enableDamping={!still}
        minZoom={18}
        maxZoom={110}
      />
    </Canvas>
  )
}
