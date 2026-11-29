import {
  type AnimationClip,
  type Object3D,
  Quaternion,
  QuaternionKeyframeTrack,
  Vector3,
} from 'three'

/**
 * 걷기 클립 한 번에 몸이 나아가는 거리(모델 단위).
 * 다리 길이와 앞뒤로 흔드는 각도로 구한다. 이 값으로 재생 속도를 맞춰 발이 미끄러지지 않게 한다.
 */
export function strideLength(object: Object3D, clip: AnimationClip) {
  object.updateWorldMatrix(true, true)
  const ground = object.getWorldPosition(new Vector3()).y
  const scale = object.getWorldScale(new Vector3()).y || 1
  const strides = clip.tracks.flatMap((track) => {
    const name = /^(leg[\w-]*)\.quaternion$/i.exec(track.name)?.[1]
    if (!name || !(track instanceof QuaternionKeyframeTrack)) return []
    const leg = object.getObjectByName(name)
    if (!leg) return []
    const angles: number[] = []
    const q = new Quaternion()
    const toe = new Vector3()
    for (let i = 0; i < track.values.length; i += 4) {
      // 다리 끝이 향하는 방향으로 각도를 재면 쿼터니언 부호가 바뀌어도 결과가 같다.
      toe.set(0, -1, 0).applyQuaternion(q.fromArray(track.values, i))
      angles.push(Math.atan2(toe.z, -toe.y))
    }
    const reach = Math.sin(Math.max(...angles)) - Math.sin(Math.min(...angles))
    const legLength = Math.abs(leg.getWorldPosition(new Vector3()).y - ground) / scale
    return reach > 0.05 && legLength > 0.01 ? [2 * legLength * reach] : []
  })
  return strides.length ? Math.max(...strides) : null
}
