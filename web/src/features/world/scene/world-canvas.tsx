import { MapControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { NoToneMapping, type OrthographicCamera, PCFShadowMap } from 'three'
import type { Era } from '../schemas'
import { useWorldStore } from '../world-store'
import { CAMERA } from './geometry'
import { Ground } from './ground'
import { type Insets, Miniature } from './miniature'
import { Nature } from './nature'
import { WorldItem } from './world-item'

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

function Items({ era, unlocked, still }: { era: Era; unlocked: number; still: boolean }) {
  const markShown = useWorldStore((state) => state.markShown)
  // 처음 열었을 때는 연출하지 않고, 보고 있는 동안 늘어난 것만 하나씩 나타나게 한다.
  const [seen] = useState(() => {
    const { shown } = useWorldStore.getState()
    return shown?.era === era.id ? Math.min(shown.unlocked, unlocked) : unlocked
  })
  useEffect(() => markShown(era.id, unlocked), [era.id, unlocked, markShown])
  return (
    <>
      {era.base.map((item, i) => (
        <WorldItem key={i} item={item} palette={era.palette} appearAfter={null} still={still} />
      ))}
      {era.upgrades
        .slice(0, unlocked)
        .flatMap((upgrade, step) =>
          upgrade.items.map((item, i) => (
            <WorldItem
              key={`${step}-${i}`}
              item={item}
              palette={era.palette}
              appearAfter={step >= seen ? 0.2 + i * 0.12 : null}
              still={still}
            />
          )),
        )}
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

function useReducedMotion() {
  const [reduced, setReduced] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return reduced
}

type WorldCanvasProps = {
  era: Era
  unlocked: number
  insets: Insets
  /** 다른 화면이 세계를 덮고 있으면 멈춘다. */
  paused: boolean
  onReady: (eraId: Era['id']) => void
}

export default function WorldCanvas({
  era,
  unlocked,
  insets,
  paused,
  onReady,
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
      <Items key={`items-${era.id}`} era={era} unlocked={unlocked} still={still} />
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
