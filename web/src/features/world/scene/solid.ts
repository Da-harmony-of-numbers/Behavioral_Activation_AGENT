import {
  type BufferGeometry,
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  Matrix4,
  Quaternion,
  Shape,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

type Vec3 = [number, number, number]
type Options = { turn?: Vec3; glow?: boolean }

/** 여러 도형을 정점 색이 있는 메시로 합친다. 건물 하나를 최대 두 번만 그린다. */
export class Solid {
  private body: BufferGeometry[] = []
  private glow: BufferGeometry[] = []

  add(
    source: BufferGeometry,
    at: Vec3,
    color: string,
    { turn = [0, 0, 0], glow }: Options = {},
  ) {
    const part = source.index ? source.toNonIndexed() : source
    part.deleteAttribute('uv')
    part.applyMatrix4(
      new Matrix4().compose(
        new Vector3(...at),
        new Quaternion().setFromEuler(new Euler(...turn)),
        new Vector3(1, 1, 1),
      ),
    )
    part.computeVertexNormals()
    const { r, g, b } = new Color(color)
    const count = part.getAttribute('position').count
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3)
    part.setAttribute('color', new Float32BufferAttribute(colors, 3))
    ;(glow ? this.glow : this.body).push(part)
    return this
  }

  /** at은 바닥면의 중심이다. */
  box([w, h, d]: Vec3, [x, y, z]: Vec3, color: string, options?: Options) {
    return this.add(new BoxGeometry(w, h, d), [x, y + h / 2, z], color, options)
  }

  cylinder(top: number, bottom: number, h: number, [x, y, z]: Vec3, color: string, sides = 8) {
    return this.add(new CylinderGeometry(top, bottom, h, sides), [x, y + h / 2, z], color)
  }

  cone(radius: number, h: number, [x, y, z]: Vec3, color: string, sides = 8) {
    return this.add(new ConeGeometry(radius, h, sides), [x, y + h / 2, z], color)
  }

  ball(radius: number, at: Vec3, color: string, detail = 1) {
    return this.add(new IcosahedronGeometry(radius, detail), at, color)
  }

  /** x축을 따라 놓인 박공지붕 */
  gable([w, h, d]: Vec3, [x, y, z]: Vec3, color: string) {
    const shape = new Shape()
    shape.moveTo(-d / 2, 0)
    shape.lineTo(d / 2, 0)
    shape.lineTo(d / 2, 0.1)
    shape.lineTo(0, h)
    shape.lineTo(-d / 2, 0.1)
    shape.closePath()
    const roof = new ExtrudeGeometry(shape, { depth: w, bevelEnabled: false })
    return this.add(roof, [x - w / 2, y, z], color, { turn: [0, Math.PI / 2, 0] })
  }

  /** z축을 따라 놓인 삼각기둥. 앞면(+z)에서 보면 세모다. */
  wedge([w, h, d]: Vec3, [x, y, z]: Vec3, color: string, options?: Options) {
    const shape = new Shape()
    shape.moveTo(-w / 2, 0)
    shape.lineTo(w / 2, 0)
    shape.lineTo(0, h)
    shape.closePath()
    const prism = new ExtrudeGeometry(shape, { depth: d, bevelEnabled: false })
    return this.add(prism, [x, y, z - d / 2], color, options)
  }

  build() {
    return {
      body: mergeGeometries(this.body),
      glow: this.glow.length ? mergeGeometries(this.glow) : null,
    }
  }
}
