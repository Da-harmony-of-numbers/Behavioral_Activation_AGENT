import { OrbitControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { NoToneMapping } from 'three'
import type { Look } from '../people/looks'
import { PersonBody } from './person'
import { useReducedMotion } from './use-reduced-motion'

/** 고친 것이 바로 보이도록 생김새가 바뀌면 잠깐 손을 들어 기뻐한다(초). */
const CHEER_MS = 1200

/**
 * 꾸미는 동안 보는 3D 미리보기. 세계와 같은 몸(PersonBody)을 천천히 돌려 보여주고,
 * 끌어서 돌려 볼 수 있다. 한 번에 하나만 열린다.
 */
export default function PersonPreviewCanvas({ look }: { look: Look }) {
  const still = useReducedMotion()
  const act = useRef({ name: 'idle', walking: false })
  const key = JSON.stringify(look)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    act.current = { name: 'emote-yes', walking: false }
    const timer = setTimeout(() => (act.current = { name: 'idle', walking: false }), CHEER_MS)
    return () => clearTimeout(timer)
  }, [key])
  return (
    <Canvas
      flat
      frameloop={still ? 'demand' : 'always'}
      dpr={[1, 2]}
      camera={{ position: [0.9, 0.75, 2.3], fov: 30 }}
      gl={{ alpha: true, antialias: true, toneMapping: NoToneMapping }}
    >
      <hemisphereLight args={['#ffffff', '#8a93ad', 2.2]} />
      <directionalLight position={[2, 3, 2.5]} intensity={1.8} />
      <PersonBody look={look} act={act} still={still} />
      {/* 위아래로는 조금만, 옆으로는 끝까지 돌려 볼 수 있다. */}
      <OrbitControls
        target={[0, 0.5, 0]}
        enablePan={false}
        enableZoom={false}
        minPolarAngle={Math.PI / 3}
        maxPolarAngle={Math.PI / 1.9}
        autoRotate={!still}
        autoRotateSpeed={1.2}
      />
    </Canvas>
  )
}
