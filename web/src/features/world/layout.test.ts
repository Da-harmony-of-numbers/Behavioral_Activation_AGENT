import { existsSync, readFileSync } from 'node:fs'
import { Box3, Matrix4, Quaternion, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { eras } from './eras'
import { auditLayout } from './layout-audit'
import { allItems, boxOf, gapBetween, hides } from './scene/geometry'
import { scatter } from './scene/scatter'
import { buildRotor, windmillHub } from './scene/structures'
import { eraSchema } from './schemas'

const tuple = (length: number) => z.array(z.number()).length(length)
const gltfSchema = z.object({
  scene: z.number().default(0),
  scenes: z.array(z.object({ nodes: z.array(z.number()) })),
  nodes: z.array(
    z.object({
      mesh: z.number().optional(),
      children: z.array(z.number()).default([]),
      matrix: tuple(16).optional(),
      translation: tuple(3).default([0, 0, 0]),
      rotation: tuple(4).default([0, 0, 0, 1]),
      scale: tuple(3).default([1, 1, 1]),
    }),
  ),
  meshes: z.array(
    z.object({
      primitives: z.array(z.object({ attributes: z.object({ POSITION: z.number() }) })),
    }),
  ),
  accessors: z.array(
    z.object({ min: z.array(z.number()).optional(), max: z.array(z.number()).optional() }),
  ),
  animations: z.array(z.object({ name: z.string() })).default([]),
})

const fileOf = (id: string) => new URL(`../../../public/models/${id}.glb`, import.meta.url)
const cache = new Map<string, z.infer<typeof gltfSchema>>()

function read(id: string) {
  let gltf = cache.get(id)
  if (!gltf) {
    const file = readFileSync(fileOf(id))
    gltf = gltfSchema.parse(JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12))))
    cache.set(id, gltf)
  }
  return gltf
}

/** GLB에 적힌 범위로 실제 크기를 구한다. */
function measure(id: string): [number, number, number] {
  const gltf = read(id)
  const bounds = new Box3()
  const visit = (index: number, parent: Matrix4) => {
    const node = gltf.nodes[index]!
    const local = node.matrix
      ? new Matrix4().fromArray(node.matrix)
      : new Matrix4().compose(
          new Vector3().fromArray(node.translation),
          new Quaternion().fromArray(node.rotation),
          new Vector3().fromArray(node.scale),
        )
    const world = parent.clone().multiply(local)
    for (const part of node.mesh === undefined ? [] : gltf.meshes[node.mesh]!.primitives) {
      const { min, max } = gltf.accessors[part.attributes.POSITION]!
      const box = new Box3(new Vector3().fromArray(min!), new Vector3().fromArray(max!))
      bounds.union(box.applyMatrix4(world))
    }
    for (const child of node.children) visit(child, world)
  }
  for (const index of gltf.scenes[gltf.scene]!.nodes) visit(index, new Matrix4())
  const size = bounds.getSize(new Vector3())
  return [size.x, size.y, size.z]
}

describe.each(eras.map((era) => [era.name, era] as const))('%s 배치', (_, era) => {
  it('쓰는 모델과 애니메이션 클립이 모두 있다', () => {
    for (const item of allItems(era)) {
      const ids = 'model' in item ? [item.model] : 'models' in item ? item.models : []
      for (const id of ids) expect(existsSync(fileOf(id)), id).toBe(true)
      if (item.type !== 'actor') continue
      const clips = read(item.model).animations.map((clip) => clip.name)
      const needed = item.stops.map((stop) => stop.act)
      if (item.stops.length > 1) needed.push('walk')
      expect(clips, item.model).toEqual(expect.arrayContaining(needed))
    }
  })

  it('겹침·침범·관통·가려짐이 없다', () => {
    expect(auditLayout(era, measure)).toEqual([])
  })

  it('자동으로 심은 나무가 물건과 겹치거나 물건을 가리지 않는다', () => {
    const boxes = allItems(era).flatMap((item) => boxOf(item, measure) ?? [])
    const wild = scatter(era)
    for (const { x, z, size } of [...wild.round, ...wild.pine]) {
      const r = size * 0.25
      const trunk = { minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r, minY: 0, maxY: size }
      for (const box of boxes) {
        expect(gapBetween(trunk, box)).toBeGreaterThan(0)
        const center = [
          (box.minX + box.maxX) / 2,
          (box.minY + box.maxY) / 2,
          (box.minZ + box.maxZ) / 2,
        ] as const
        expect(hides(trunk, center)).toBe(false)
      }
    }
  })
})

describe('배치 검사', () => {
  const base = eras.find((era) => era.id === 'modern')!
  const withItem = (item: unknown) =>
    auditLayout(
      eraSchema.parse({
        ...base,
        upgrades: [...base.upgrades, { name: '시험', items: [item] }],
      }),
      measure,
    ).join('\n')

  it('풍차가 차지하는 자리에 도는 날개가 모두 들어간다', () => {
    const size = 4.8
    const points = buildRotor(size, base.palette).getAttribute('position')
    let reach = 0
    for (let i = 0; i < points.count; i++)
      reach = Math.max(reach, Math.hypot(points.getX(i), points.getY(i)))
    const box = boxOf({ type: 'windmill', at: [0, 0], size })!
    expect(box.maxX).toBeGreaterThanOrEqual(reach)
    expect(box.maxY).toBeGreaterThanOrEqual(windmillHub(size)[1] + reach)
    expect(windmillHub(size)[1]).toBeGreaterThan(reach)
  })

  it('같은 건물의 조각만 맞닿을 수 있고, 서로 파고들 수는 없다', () => {
    const wall = (x: number, set: string) => ({
      type: 'block',
      set,
      models: ['castle-kit/wall'],
      at: [x, 20],
      unit: 2,
    })
    const audit = (...items: unknown[]) =>
      auditLayout(eraSchema.parse({ ...base, base: [...base.base, ...items] }), measure)
    expect(audit(wall(-20, 'a'), wall(-18, 'a'))).toEqual([])
    expect(audit(wall(-20, 'a'), wall(-18, 'b')).join()).toContain('겹침')
    expect(audit(wall(-20, 'a'), wall(-18.2, 'a')).join()).toContain('겹침')
  })

  it('일부러 잘못 놓은 것을 찾아낸다', () => {
    const house = { type: 'house', size: [2, 2], front: 'x' }
    expect(withItem({ ...house, at: [-4.8, -1.5] })).toContain('겹침')
    expect(withItem({ ...house, at: [4.1, 12] })).toMatch(/침범[\s\S]*관통/)
    expect(withItem({ ...house, at: [30, -30] })).toContain('화면 밖')
    expect(withItem({ type: 'lamp', at: [-6.6, -3.3] })).toContain('가림')
    expect(
      withItem({
        type: 'actor',
        model: 'mini-characters/character-male-a',
        height: 0.9,
        stops: [{ at: [-3, -1] }, { at: [-7.2, -1] }],
      }),
    ).toContain('동선')
    expect(
      withItem({
        type: 'vehicle',
        models: ['car-kit/van'],
        size: 1.7,
        lane: { axis: 'x', offset: -1.9, direction: 1 },
        speed: 1,
      }),
    ).toMatch(/관통[\s\S]*이탈/)
  })
})
