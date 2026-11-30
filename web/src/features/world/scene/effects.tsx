import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { Group, PointLight } from 'three'
import type { Palette } from '../schemas'

const FLAMES = [
  { x: 0, z: 0, radius: 0.24, height: 0.95, color: 'accent' },
  { x: 0.13, z: 0.08, radius: 0.15, height: 0.62, color: 'glow' },
  { x: -0.12, z: 0.1, radius: 0.13, height: 0.5, color: 'glow' },
] as const

/** 각진 불꽃이 서로 다른 박자로 일렁이고 주변을 비춘다. */
export function Fire({
  size,
  palette,
  still,
}: {
  size: number
  palette: Palette
  still: boolean
}) {
  const flames = useRef<Group>(null)
  const light = useRef<PointLight>(null)
  useFrame(({ clock }) => {
    if (still) return
    const t = clock.elapsedTime
    flames.current?.children.forEach((flame, i) => {
      const wave = Math.sin(t * (7 + i * 2.3) + i * 2) * 0.5 + Math.sin(t * 13 + i) * 0.25
      flame.scale.set(1 - wave * 0.1, 1 + wave * 0.24, 1 - wave * 0.1)
      flame.rotation.set(wave * 0.1, t * (0.7 + i * 0.4), Math.sin(t * 5 + i) * 0.12)
    })
    if (light.current) light.current.intensity = 5 + Math.sin(t * 11) + Math.sin(t * 7.3)
  })
  return (
    <group scale={size}>
      <group ref={flames}>
        {FLAMES.map((flame, i) => (
          <group key={i} position={[flame.x, 0.1, flame.z]}>
            <mesh position-y={flame.height / 2}>
              <coneGeometry args={[flame.radius, flame.height, 5]} />
              <meshBasicMaterial color={flame.color === 'glow' ? palette.glow : '#f08a3c'} />
            </mesh>
          </group>
        ))}
      </group>
      <pointLight
        ref={light}
        position-y={0.9}
        color={palette.glow}
        intensity={5}
        distance={5}
        decay={1.6}
      />
    </group>
  )
}

const PUFFS = [0, 1, 2, 3]

/** 굴뚝에서 피어올라 커지다가 사라지는 연기 */
export function Smoke({ at, still }: { at: [number, number, number]; still: boolean }) {
  const puffs = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (still) return
    puffs.current?.children.forEach((puff, i) => {
      const t = (clock.elapsedTime * 0.22 + i / PUFFS.length) % 1
      puff.position.set(t * 0.5, t * 1.9, -t * 0.3)
      puff.scale.setScalar(Math.sin(t * Math.PI) * (0.12 + t * 0.2))
      puff.rotation.y = t * 2 + i
    })
  })
  return (
    <group ref={puffs} position={at}>
      {PUFFS.map((i) => (
        <mesh key={i} scale={still ? 0 : 0.001}>
          <icosahedronGeometry args={[1, 1]} />
          <meshBasicMaterial color="#f6f1e7" transparent opacity={0.55} depthWrite={false} />
        </mesh>
      ))}
    </group>
  )
}
