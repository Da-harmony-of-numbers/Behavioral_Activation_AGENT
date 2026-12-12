import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import {
  HalfFloatType,
  LinearFilter,
  ShaderMaterial,
  type Texture,
  Vector2,
  WebGLRenderTarget,
} from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

export type Insets = { top: number; bottom: number }

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

function blurMaterial() {
  return new ShaderMaterial({
    uniforms: { map: { value: null as Texture | null }, texel: { value: new Vector2() } },
    vertexShader,
    // 9칸 가우시안을 선형 보간으로 5번만 읽는다.
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      uniform vec2 texel;
      varying vec2 vUv;
      void main() {
        vec4 color = texture2D(map, vUv) * 0.227027;
        color += (texture2D(map, vUv + texel * 1.384615) + texture2D(map, vUv - texel * 1.384615)) * 0.316216;
        color += (texture2D(map, vUv + texel * 3.230769) + texture2D(map, vUv - texel * 3.230769)) * 0.070270;
        gl_FragColor = color;
      }
    `,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  })
}

function composeMaterial() {
  return new ShaderMaterial({
    uniforms: {
      sharp: { value: null as Texture | null },
      soft: { value: null as Texture | null },
      softer: { value: null as Texture | null },
      /** 선명한 영역의 [아래, 위] 끝과 흐려지는 폭 (0~1) */
      focus: { value: new Vector2() },
      falloff: { value: 1 },
    },
    vertexShader,
    fragmentShader: /* glsl */ `
      uniform sampler2D sharp;
      uniform sampler2D soft;
      uniform sampler2D softer;
      uniform vec2 focus;
      uniform float falloff;
      varying vec2 vUv;
      void main() {
        float away = max(focus.x - vUv.y, vUv.y - focus.y) / falloff;
        vec3 color = texture2D(sharp, vUv).rgb;
        color = mix(color, texture2D(soft, vUv).rgb, smoothstep(0.0, 0.5, away));
        color = mix(color, texture2D(softer, vUv).rgb, smoothstep(0.4, 1.0, away));
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
        // 미니어처 사진처럼 채도와 대비를 조금 높인다.
        float luma = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        gl_FragColor.rgb = mix(vec3(luma), gl_FragColor.rgb, 1.14);
        gl_FragColor.rgb = (gl_FragColor.rgb - 0.5) * 1.04 + 0.5;
      }
    `,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  })
}

const target = (samples = 0) =>
  new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: samples > 0,
    samples,
  })

/**
 * 미니어처 효과를 3D 안에서 처리한다. CSS backdrop-filter는 세계가 움직일 때마다
 * 화면 전체를 여러 번 다시 흐리게 해서 무겁다. 여기서는 작은 화면 두 장만 흐리게 한다.
 */
export function Miniature({ top, bottom }: Insets) {
  const size = useThree((state) => state.size)
  const dpr = useThree((state) => state.viewport.dpr)

  const effect = useMemo(
    () => ({
      scene: target(4),
      // 첫 번째는 가로, 두 번째는 세로로 흐리게 한 결과
      soft: [target(), target()] as const,
      softer: [target(), target()] as const,
      blur: blurMaterial(),
      compose: composeMaterial(),
      quad: new FullScreenQuad(),
    }),
    [],
  )
  useEffect(
    () => () => {
      const { scene, soft, softer, blur, compose, quad } = effect
      for (const item of [scene, ...soft, ...softer, blur, compose, quad]) item.dispose()
    },
    [effect],
  )
  useEffect(() => {
    const { width, height } = size
    effect.scene.setSize(Math.round(width * dpr), Math.round(height * dpr))
    for (const t of effect.soft) t.setSize(Math.ceil(width * 0.75), Math.ceil(height * 0.75))
    for (const t of effect.softer) t.setSize(Math.ceil(width * 0.45), Math.ceil(height * 0.45))
    const visible = Math.max(1, height - top - bottom)
    const band = visible * 0.34
    effect.compose.uniforms.focus!.value.set(
      (bottom + band) / height,
      1 - (top + band) / height,
    )
    effect.compose.uniforms.falloff!.value = band / height
  }, [effect, size, dpr, top, bottom])

  // 우선순위를 1로 주면 R3F의 기본 렌더링 대신 여기서 그린다.
  useFrame(({ gl, scene, camera }) => {
    const { blur, compose, quad } = effect
    gl.setRenderTarget(effect.scene)
    gl.render(scene, camera)

    quad.material = blur
    let source = effect.scene.texture
    for (const [across, down] of [effect.soft, effect.softer]) {
      blur.uniforms.map!.value = source
      blur.uniforms.texel!.value.set(1 / across.width, 0)
      gl.setRenderTarget(across)
      quad.render(gl)
      blur.uniforms.map!.value = across.texture
      blur.uniforms.texel!.value.set(0, 1 / down.height)
      gl.setRenderTarget(down)
      quad.render(gl)
      source = down.texture
    }

    quad.material = compose
    compose.uniforms.sharp!.value = effect.scene.texture
    compose.uniforms.soft!.value = effect.soft[1].texture
    compose.uniforms.softer!.value = effect.softer[1].texture
    gl.setRenderTarget(null)
    quad.render(gl)
  }, 1)
  return null
}
