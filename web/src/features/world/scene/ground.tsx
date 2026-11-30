import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  type InstancedMesh,
  Object3D,
  PlaneGeometry,
} from 'three'
import type { Era, Palette, PatchOf } from '../schemas'
import { smooth } from './geometry'
import { seeded } from './scatter'

const REACH = 90

/** 넓은 바닥에 옅은 색 차이를 넣어 단색처럼 보이지 않게 한다. */
function groundGeometry(era: Era) {
  const geometry = new PlaneGeometry(REACH, REACH, 36, 36)
  const random = seeded(era.nature.seed + 99)
  const base = new Color(era.palette.ground)
  const shade = new Color(era.palette.groundShade)
  const count = geometry.getAttribute('position').count
  const colors = new Float32Array(count * 3)
  const mixed = new Color()
  for (let i = 0; i < count; i++) {
    mixed.lerpColors(base, shade, random() * 0.7).toArray(colors, i * 3)
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return geometry.rotateX(-Math.PI / 2)
}

/** 부드럽게 이은 선을 따라 일정한 폭의 띠를 만든다. */
function ribbonGeometry({ points, width }: PatchOf<'ribbon'>) {
  const line = smooth(points)
  const positions: number[] = []
  const indices: number[] = []
  line.forEach(([x, z], i) => {
    const [ax, az] = line[Math.max(0, i - 1)]!
    const [bx, bz] = line[Math.min(line.length - 1, i + 1)]!
    const length = Math.hypot(bx - ax, bz - az) || 1
    const nx = ((bz - az) / length) * (width / 2)
    const nz = (-(bx - ax) / length) * (width / 2)
    positions.push(x + nx, 0, z + nz, x - nx, 0, z - nz)
    if (i) {
      const n = i * 2
      indices.push(n - 2, n, n - 1, n, n + 1, n - 1)
    }
  })
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function Ribbon({ patch, y, color }: { patch: PatchOf<'ribbon'>; y: number; color: string }) {
  const geometry = useMemo(() => ribbonGeometry(patch), [patch])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh geometry={geometry} position-y={y} receiveShadow>
      <meshLambertMaterial
        color={color}
        // 선의 방향에 따라 앞뒤가 바뀌어도 위에서 보이게 한다.
        side={2}
      />
    </mesh>
  )
}

type RowProps = {
  /** x축을 따라 같은 간격으로 놓는다. */
  gap: number
  size: [number, number, number]
  y: number
  color: string
}

/** 침목이나 차선처럼 길게 반복되는 조각을 한 번에 그린다. */
function Row({ gap, size, y, color }: RowProps) {
  const mesh = useRef<InstancedMesh>(null)
  const count = Math.floor(REACH / gap)
  useLayoutEffect(() => {
    if (!mesh.current) return
    const dummy = new Object3D()
    for (let i = 0; i < count; i++) {
      dummy.position.set((i - count / 2) * gap, y, 0)
      dummy.updateMatrix()
      mesh.current.setMatrixAt(i, dummy.matrix)
    }
    mesh.current.instanceMatrix.needsUpdate = true
    mesh.current.computeBoundingSphere()
  }, [count, gap, y])
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, count]} receiveShadow>
      <boxGeometry args={size} />
      <meshLambertMaterial color={color} />
    </instancedMesh>
  )
}

function Rail({ patch, y, palette }: { patch: PatchOf<'rail'>; y: number; palette: Palette }) {
  const { axis, offset, gauge } = patch
  return (
    <group
      position={axis === 'x' ? [0, y, offset] : [offset, y, 0]}
      rotation-y={axis === 'x' ? 0 : Math.PI / 2}
    >
      <Row gap={0.62} size={[0.22, 0.05, gauge * 1.6]} y={0.025} color={palette.trunk} />
      {[-1, 1].map((side) => (
        <mesh key={side} position={[0, 0.08, (side * gauge) / 2]} castShadow receiveShadow>
          <boxGeometry args={[REACH, 0.08, 0.07]} />
          <meshLambertMaterial color={palette.rail} />
        </mesh>
      ))}
    </group>
  )
}

export function Ground({ era }: { era: Era }) {
  const { palette } = era
  const geometry = useMemo(() => groundGeometry(era), [era])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <>
      <mesh geometry={geometry} receiveShadow>
        <meshLambertMaterial vertexColors />
      </mesh>
      {era.patches.map((patch, i) => {
        // 순서대로 조금씩 높여 겹친 면이 깜빡이지 않게 한다.
        const y = 0.012 + i * 0.006
        if (patch.shape === 'rail')
          return <Rail key={i} patch={patch} y={y} palette={palette} />
        const color = palette[patch.surface]
        if (patch.shape === 'ribbon')
          return <Ribbon key={i} patch={patch} y={y} color={color} />
        if (patch.shape === 'disc')
          return (
            <mesh
              key={i}
              receiveShadow
              rotation-x={-Math.PI / 2}
              position={[patch.at[0], y, patch.at[1]]}
            >
              <circleGeometry args={[patch.radius, 18]} />
              <meshLambertMaterial color={color} />
            </mesh>
          )
        const alongX = patch.size[0] > patch.size[1]
        return (
          <group key={i} position={[patch.at[0], y, patch.at[1]]}>
            <mesh receiveShadow rotation-x={-Math.PI / 2}>
              <planeGeometry args={patch.size} />
              <meshLambertMaterial color={color} />
            </mesh>
            {patch.marking && (
              <group rotation-y={alongX ? 0 : Math.PI / 2}>
                <Row gap={1.5} size={[0.7, 0.012, 0.08]} y={0.006} color={palette.marking} />
              </group>
            )}
          </group>
        )
      })}
    </>
  )
}
