/* eslint-disable react-hooks/immutability, react/no-unknown-property -- Three owns camera and mesh transforms. */
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { OrthographicCamera, Raycaster, Vector2, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import headland from '../../assets/world/earth/headland.glb';
import { loadAsset } from './loadModel';
import type { SceneProps } from './types';

type Props = Pick<SceneProps, 'picker' | 'onReady' | 'onFailure'> & {
  stage: number;
  landing: boolean;
  animate: boolean;
};
let cached: Promise<Object3D> | undefined;
function model() {
  cached ??= loadAsset(headland)
    .then((bytes) => new GLTFLoader().parseAsync(bytes, ''))
    .then((g) => g.scene)
    .catch((error) => {
      cached = undefined;
      throw error;
    });
  return cached;
}
const stageOf: Record<string, number> = {
  Coast: 0,
  Water: 1,
  Reef: 2,
  Companion: 2,
  Forest: 3,
  Port: 4,
  Station: 5,
};
function Coast({
  asset,
  stage,
  landing,
  animate,
  picker,
  onReady,
  onFailure,
}: Props & { asset: Object3D }) {
  const { camera, size, invalidate, gl } = useThree();
  const root = useMemo(() => asset.clone(true), [asset]);
  const motion = useRef(1);
  useLayoutEffect(() => {
    const cam = camera as OrthographicCamera;
    cam.position.set(7.1, 10.4, 15.5);
    cam.lookAt(0, 0.35, 0);
    cam.zoom = Math.min(size.width / 13.25, size.height / 9.4);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    root.children.forEach((p) => {
      p.visible = landing
        ? ['Landing', 'Shuttle'].includes(p.name)
        : p.name === 'Fire'
          ? stage === 0
          : (stageOf[p.name] ?? 99) <= stage;
      p.position.y = 0;
    });
    motion.current = animate ? 0 : 1;
    invalidate();
  }, [root, stage, landing, animate, camera, size.width, size.height, invalidate]);
  useFrame((_, delta) => {
    if (motion.current >= 1) return;
    motion.current = Math.min(1, motion.current + Math.min(0.08, delta) * 0.9);
    const target = root.getObjectByName(landing ? 'Shuttle' : stage >= 2 ? 'Companion' : 'Water');
    if (target) target.position.y = (1 - motion.current) * (landing ? 2 : 0.1);
    if (motion.current < 1) invalidate();
  });
  useEffect(() => {
    const ray = new Raycaster();
    picker.current = (x, y) => {
      ray.setFromCamera(new Vector2(x * 2 - 1, 1 - y * 2), camera);
      const part = ray.intersectObjects(
        root.children.filter((c) => c.visible),
        false,
      )[0]?.object.name;
      if (!part) return null;
      return part === 'Companion' || part === 'Reef' ? 'cat' : 'house';
    };
    const dom = gl.domElement;
    dom?.addEventListener?.('webglcontextlost', onFailure);
    onReady();
    return () => {
      picker.current = null;
      dom?.removeEventListener?.('webglcontextlost', onFailure);
    };
  }, [root, picker, camera, onReady, onFailure, gl]);
  return <primitive object={root} dispose={null} />;
}
export default function EarthCanvas(props: Props) {
  const [asset, setAsset] = useState<Object3D | null>(null);
  const { onFailure } = props;
  useEffect(() => {
    let alive = true;
    void model()
      .then((a) => {
        if (alive) setAsset(a);
      })
      .catch(() => {
        if (alive) onFailure();
      });
    return () => {
      alive = false;
    };
  }, [onFailure]);
  if (!asset) return null;
  return (
    <Canvas
      orthographic
      frameloop="demand"
      dpr={[1, 1.5]}
      camera={{ near: 0.1, far: 75 }}
      gl={{ antialias: true, alpha: false, powerPreference: 'low-power' }}
      fallback={null}
    >
      <color attach="background" args={[props.landing ? '#dfdbe3' : '#e8dfd1']} />
      <hemisphereLight args={['#fff0dc', '#a69b99', 1.85]} />
      <directionalLight position={[-6, 9, 5]} color="#fff1db" intensity={2.1} />
      <Coast {...props} asset={asset} />
    </Canvas>
  );
}
