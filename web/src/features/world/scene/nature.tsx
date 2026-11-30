import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  IcosahedronGeometry,
  type InstancedMesh,
  MeshLambertMaterial,
  Object3D,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Era } from '../schemas'
import { scatter, seeded, type Spot } from './scatter'

/** 이웃한 면이 벌어지지 않도록 같은 위치의 정점은 똑같이 움직여 손으로 깎은 느낌을 낸다. */
function rough(source: BufferGeometry, amount: number) {
  const geometry = source.index ? source.toNonIndexed() : source
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
    const seed =
      Math.round(x * 999) * 73 + Math.round(y * 999) * 179 + Math.round(z * 999) * 283
    const scale = 1 + (seeded(seed)() - 0.5) * amount
    position.setXYZ(i, x * scale, y * scale, z * scale)
  }
  geometry.computeVertexNormals()
  return geometry
}

// 모두 높이가 1이고 바닥이 y=0이다.
const shapes = {
  trunk: () => new CylinderGeometry(0.045, 0.07, 0.45, 6).translate(0, 0.22, 0),
  crown: () =>
    rough(new IcosahedronGeometry(0.36, 1), 0.16).scale(1, 0.92, 1).translate(0, 0.66, 0),
  pine: () =>
    mergeGeometries(
      [
        [0.3, 0.46, 0.4],
        [0.24, 0.4, 0.6],
        [0.17, 0.36, 0.82],
      ].map(([r, h, y]) => new ConeGeometry(r, h, 7).toNonIndexed().translate(0, y!, 0)),
    ),
  bush: () =>
    rough(new IcosahedronGeometry(0.5, 1), 0.22).scale(1, 0.72, 1).translate(0, 0.26, 0),
  tuft: () =>
    mergeGeometries(
      [
        [0, 0, 0],
        [0.16, 0.5, 0.06],
        [-0.14, -0.4, 0.1],
      ].map(([x, tilt, z]) =>
        new ConeGeometry(0.09, 0.8, 4)
          .toNonIndexed()
          .translate(0, 0.4, 0)
          .rotateZ(-tilt!)
          .translate(x!, 0, z!),
      ),
    ),
  rock: () =>
    rough(new DodecahedronGeometry(0.55, 0), 0.3).scale(1, 0.62, 0.86).translate(0, 0.22, 0),
}

/** 위로 갈수록 더 흔들리고, 자리마다 다른 박자로 움직인다. */
function windMaterial(time: { value: number }) {
  const material = new MeshLambertMaterial({ flatShading: true })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = time
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float windTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float windPhase = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.5;
          float wind = sin(windTime * 1.3 + windPhase) + 0.5 * sin(windTime * 2.9 + windPhase);
          transformed.x += wind * 0.018 * position.y;
          transformed.z += wind * 0.012 * position.y;
        #endif`,
      )
  }
  material.customProgramCacheKey = () => 'nature-wind'
  return material
}

type InstancesProps = {
  shape: keyof typeof shapes
  spots: Spot[]
  colors: string[]
  material: MeshLambertMaterial
  shadow?: boolean
}

function Instances({ shape, spots, colors, material, shadow = true }: InstancesProps) {
  const mesh = useRef<InstancedMesh>(null)
  const geometry = useMemo(() => shapes[shape](), [shape])
  useLayoutEffect(() => () => geometry.dispose(), [geometry])
  useLayoutEffect(() => {
    if (!mesh.current) return
    const dummy = new Object3D()
    const color = new Color()
    spots.forEach((spot, i) => {
      dummy.position.set(spot.x, 0, spot.z)
      dummy.rotation.set(0, spot.turn, 0)
      dummy.scale.setScalar(spot.size)
      dummy.updateMatrix()
      mesh.current!.setMatrixAt(i, dummy.matrix)
      mesh.current!.setColorAt(
        i,
        color.set(colors[Math.floor(spot.tone * colors.length) % colors.length]!),
      )
    })
    mesh.current.instanceMatrix.needsUpdate = true
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true
    mesh.current.computeBoundingSphere()
  }, [spots, colors])
  if (!spots.length) return null
  return (
    <instancedMesh
      key={spots.length}
      ref={mesh}
      args={[geometry, material, spots.length]}
      castShadow={shadow}
      receiveShadow
    />
  )
}

/** 배경 숲과 시대 데이터에 직접 배치한 나무를 함께 그린다. */
export function Nature({
  era,
  unlocked,
  still,
}: {
  era: Era
  unlocked: number
  still: boolean
}) {
  const wild = useMemo(() => scatter(era), [era])
  const { round, pine } = useMemo(() => {
    const planted = [
      ...era.base,
      ...era.upgrades.slice(0, unlocked).flatMap((upgrade) => upgrade.items),
    ].flatMap((item, i) => {
      if (item.type !== 'tree') return []
      const [x, z] = item.at
      return [{ kind: item.kind, x, z, size: item.size, turn: i, tone: (i * 0.37) % 1 }]
    })
    return {
      round: [...wild.round, ...planted.filter((t) => t.kind === 'round')],
      pine: [...wild.pine, ...planted.filter((t) => t.kind === 'pine')],
    }
  }, [era, unlocked, wild])
  const trunks = useMemo(() => [...round, ...pine], [round, pine])
  const trunkColors = useMemo(() => [era.palette.trunk], [era])

  const { time, leafy, solid } = useMemo(() => {
    const time = { value: 0 }
    const solid = new MeshLambertMaterial({ flatShading: true })
    return { time, leafy: windMaterial(time), solid }
  }, [])
  useLayoutEffect(
    () => () => {
      leafy.dispose()
      solid.dispose()
    },
    [leafy, solid],
  )
  useFrame((_, delta) => {
    if (!still) time.value += Math.min(delta, 0.1)
  })

  const { foliage, rock } = era.palette
  return (
    <>
      <Instances shape="trunk" spots={trunks} colors={trunkColors} material={solid} />
      <Instances shape="crown" spots={round} colors={foliage} material={leafy} />
      <Instances shape="pine" spots={pine} colors={foliage} material={leafy} />
      <Instances shape="bush" spots={wild.bushes} colors={foliage} material={leafy} />
      <Instances
        shape="tuft"
        spots={wild.tufts}
        colors={foliage}
        material={leafy}
        shadow={false}
      />
      <Instances shape="rock" spots={wild.rocks} colors={rock} material={solid} />
    </>
  )
}
