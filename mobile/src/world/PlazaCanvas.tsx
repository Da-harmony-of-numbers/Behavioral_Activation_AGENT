/* eslint-disable react-hooks/immutability, react/no-unknown-property -- Fiber owns this imperative camera and cloned Three.js scene. JSX properties belong to its renderer. */
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Euler,
  type Mesh,
  type MeshStandardMaterial,
  OrthographicCamera,
  Raycaster,
  Vector2,
  Vector3,
  type Object3D,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadModel } from './loadModel';
import type { Destination, SceneProps } from './types';

// Marker geometry is baked in plaza coordinates. Its sway pivots on the post's foot.
const markerFoot = new Vector3(6.2, 0.03, 1.6);
const sway = new Euler();
const swing = new Vector3();
function tilt(marker: Object3D, angle: number) {
  sway.set(0, 0, angle);
  marker.rotation.copy(sway);
  marker.position.copy(markerFoot).sub(swing.copy(markerFoot).applyEuler(sway));
}
// All instances share immutable geometry. Each mounted canvas owns its transforms.
let cached: Promise<Object3D> | undefined;
function town() {
  cached ??= loadModel()
    .then((bytes) => new GLTFLoader().parseAsync(bytes, ''))
    .then((gltf) => gltf.scene)
    .catch((error) => {
      cached = undefined;
      throw error;
    });
  return cached;
}
function Town({
  model,
  stage,
  animation,
  departed,
  picker,
  onReady,
  onFailure,
}: SceneProps & { model: Object3D }) {
  const root = useMemo(() => model.clone(true), [model]);
  const { camera, size, invalidate, gl } = useThree();
  useEffect(() => {
    const canvas = gl.domElement;
    canvas?.addEventListener?.('webglcontextlost', onFailure);
    return () => canvas?.removeEventListener?.('webglcontextlost', onFailure);
  }, [gl, onFailure]);
  const elapsed = useRef(0);
  const running = useRef(false);
  const parts = useMemo(() => {
    const marker = root.getObjectByName('Marker') as Mesh;
    // The town shares one material. The marker gets its own so only it can glow.
    const glow = (marker.material as MeshStandardMaterial).clone();
    glow.emissive.set('#ffb54a');
    glow.emissiveIntensity = 0;
    marker.material = glow;
    return {
      cat: root.getObjectByName('Cat')!,
      tram: root.getObjectByName('Tram')!,
      tree: root.getObjectByName('NewTree')!,
      window: root.getObjectByName('WindowGlow')!,
      stop: root.getObjectByName('StopGlow')!,
      marker,
      glow,
    };
  }, [root]);
  useLayoutEffect(() => {
    if (!(camera as OrthographicCamera).isOrthographicCamera || !size.width || !size.height) return;
    const cam = camera as OrthographicCamera;
    cam.position.set(8.6, 10.5, 15.8);
    cam.lookAt(0, 1.1, 0);
    cam.zoom = Math.min(size.width / 18.1, size.height / 11.9);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    invalidate();
  }, [camera, size.width, size.height, invalidate]);
  useEffect(() => {
    const ray = new Raycaster();
    picker.current = (x, y) => {
      ray.setFromCamera(new Vector2(x * 2 - 1, 1 - y * 2), camera);
      const hit = ray.intersectObjects(
        root.children.filter((p) => p.visible),
        false,
      )[0];
      if (!hit) return null;
      const target: Record<string, Destination> = {
        Cat: 'cat',
        House: 'house',
        WindowGlow: 'house',
        Stop: 'stop',
        StopGlow: 'stop',
        Tram: 'stop',
        Marker: 'marker',
      };
      return target[hit.object.name] ?? null;
    };
    onReady();
    return () => {
      picker.current = null;
    };
  }, [camera, onReady, picker, root]);
  useLayoutEffect(() => {
    parts.window.visible = stage >= 1;
    parts.cat.visible = stage >= 1;
    parts.stop.visible = stage >= 2;
    parts.tram.visible = stage >= 2;
    parts.tree.visible = stage >= 3;
    parts.marker.visible = stage >= 3;
    elapsed.current = 0;
    const farewell = animation === 4 && stage === 3 && departed;
    running.current = farewell || (animation === stage && animation > 0);
    tilt(parts.marker, 0);
    parts.glow.emissiveIntensity = departed && !farewell ? 0.55 : 0;
    parts.cat.position.x = running.current && animation === 1 ? -1.55 : -0.25;
    parts.cat.position.y = 0.11;
    parts.tram.position.x = running.current && animation === 2 ? -5.4 : 2.6;
    parts.tree.scale.setScalar(running.current && animation === 3 ? 0.45 : 1);
    invalidate();
  }, [stage, animation, departed, parts, invalidate]);
  useFrame((_, dt) => {
    if (!running.current) return;
    elapsed.current += Math.min(0.08, dt);
    const duration = { 1: 1.55, 2: 3.2, 3: 1.55, 4: 1.8 }[animation as 1 | 2 | 3 | 4];
    const progress = Math.min(1, elapsed.current / duration);
    const eased = progress * progress * (3 - 2 * progress);
    if (animation === 4) {
      tilt(parts.marker, 0.14 * Math.sin(progress * Math.PI * 4) * (1 - progress));
      parts.glow.emissiveIntensity = 0.55 * eased;
    } else if (animation === 1) {
      parts.cat.position.x = -1.55 + 1.3 * eased;
      parts.cat.position.y =
        0.11 + 0.06 * Math.abs(Math.sin(progress * Math.PI * 5)) * (1 - progress);
    } else if (animation === 2) parts.tram.position.x = -5.4 + 8 * eased;
    else if (animation === 3) parts.tree.scale.setScalar(0.45 + 0.55 * eased);
    running.current = progress < 1;
    if (running.current) invalidate();
  });
  return <primitive object={root} dispose={null} />;
}
export default function PlazaCanvas(props: SceneProps) {
  const [model, setModel] = useState<Object3D | null>(null);
  const { onFailure } = props;
  useEffect(() => {
    let mounted = true;
    void town()
      .then((scene) => {
        if (mounted) setModel(scene);
      })
      .catch(() => {
        if (mounted) onFailure();
      });
    return () => {
      mounted = false;
    };
  }, [onFailure]);
  if (!model) return null;
  return (
    <Canvas
      orthographic
      frameloop="demand"
      dpr={[1, 1.5]}
      camera={{ position: [8.6, 10.5, 15.8], near: 0.1, far: 90 }}
      gl={{ antialias: true, alpha: false, powerPreference: 'low-power' }}
      fallback={null}
    >
      <color attach="background" args={['#e7e8d9']} />
      <hemisphereLight args={['#f5f8fc', '#cdd0c4', 1.7]} />
      <directionalLight position={[-5, 10, 7]} color="#fff1df" intensity={2.3} />
      <Town {...props} model={model} />
    </Canvas>
  );
}
