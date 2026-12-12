// 사람과 동물 모델에서 쓰지 않는 애니메이션을 뺀다. 다시 실행해도 결과가 같다.
// 시대 데이터에서 새 동작을 쓰려면 원본 모델을 다시 받고 아래 목록에 추가한다.
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, prune } from '@gltf-transform/functions'

const KEEP = {
  'mini-characters': ['idle', 'walk', 'sit', 'interact-right', 'interact-left', 'emote-yes'],
  'cube-pets': ['idle', 'walk', 'eat', 'gesture-positive'],
}

// 확장을 등록하지 않으면 텍스처 위치 정보(KHR_texture_transform)가 사라진다.
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
let before = 0
let after = 0
for (const [kit, clips] of Object.entries(KEEP)) {
  const folder = join('public/models', kit)
  for (const file of readdirSync(folder).filter((name) => name.endsWith('.glb'))) {
    const path = join(folder, file)
    before += statSync(path).size
    const document = await io.read(path)
    for (const animation of document.getRoot().listAnimations()) {
      if (clips.includes(animation.getName())) continue
      for (const channel of animation.listChannels()) channel.dispose()
      for (const sampler of animation.listSamplers()) sampler.dispose()
      animation.dispose()
    }
    // 이름으로 찾는 뼈와 빈 노드는 지우지 않는다.
    await document.transform(dedup(), prune({ keepLeaves: true, keepAttributes: true }))
    // 9KB짜리 텍스처는 각 파일에 함께 넣는다.
    await io.write(path, document)
    after += statSync(path).size
  }
}
console.log(`${(before / 1024).toFixed(0)}KB → ${(after / 1024).toFixed(0)}KB`)
