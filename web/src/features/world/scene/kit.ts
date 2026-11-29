import { useGLTF } from '@react-three/drei'
import { useMemo } from 'react'
import {
  type AnimationClip,
  Box3,
  Color,
  type Material,
  Mesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
  type Object3D,
  Vector3,
} from 'three'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { Palette } from '../schemas'

export type Grade = Palette['kit']
export type KitPart = { object: Object3D; size: Vector3; clips: AnimationClip[] }

const graded = new WeakMap<Grade, Map<Material, Material>>()

/** 킷마다 다른 원색을 시대 색에 맞춘다. 같은 재질은 한 번만 만들어 함께 쓴다. */
function gradeMaterial(source: Material, grade: Grade) {
  if (!(source instanceof MeshStandardMaterial)) return source
  let cache = graded.get(grade)
  if (!cache) graded.set(grade, (cache = new Map()))
  const ready = cache.get(source)
  if (ready) return ready

  // 반사가 없는 장면이라 훨씬 가벼운 재질로 바꿔도 거의 똑같이 보인다.
  const material = new MeshLambertMaterial({
    name: source.name,
    color: source.color,
    map: source.map,
    vertexColors: source.vertexColors,
    side: source.side,
    transparent: source.transparent,
    opacity: source.opacity,
    alphaTest: source.alphaTest,
  })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.gradeSaturation = { value: grade.saturation }
    shader.uniforms.gradeTint = { value: new Color(grade.tint) }
    shader.uniforms.gradeAmount = { value: grade.amount }
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float gradeSaturation;
        uniform vec3 gradeTint;
        uniform float gradeAmount;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float gradeLuma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        diffuseColor.rgb = mix(vec3(gradeLuma), diffuseColor.rgb, gradeSaturation);
        diffuseColor.rgb = mix(diffuseColor.rgb, gradeTint, gradeAmount);`,
      )
  }
  material.customProgramCacheKey = () => 'kit-grade'
  cache.set(source, material)
  return material
}

/** 킷마다 다른 원점을 맞춰 중심을 x=z=0, 바닥을 y=0에 둔다. */
export function useKit(ids: string[], grade: Grade): KitPart[] {
  // 압축하지 않은 파일이라 외부 디코더(Draco·Meshopt)를 받지 않는다.
  const files = useGLTF(
    ids.map((id) => `/models/${id}.glb`),
    false,
    false,
  )
  return useMemo(
    () =>
      files.map(({ scene, animations }) => {
        const object = clone(scene)
        object.updateMatrixWorld(true)
        const box = new Box3().setFromObject(object)
        const center = box.getCenter(new Vector3())
        object.position.x -= center.x
        object.position.y -= box.min.y
        object.position.z -= center.z
        object.traverse((child) => {
          if (!(child instanceof Mesh)) return
          child.castShadow = true
          child.receiveShadow = true
          child.material = Array.isArray(child.material)
            ? child.material.map((m: Material) => gradeMaterial(m, grade))
            : gradeMaterial(child.material, grade)
        })
        return { object, size: box.getSize(new Vector3()), clips: animations }
      }),
    [files, grade],
  )
}

export const longest = ({ size }: KitPart) => Math.max(size.x, size.y, size.z)
