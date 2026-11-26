// Rebuild the bundled, texture-free GLB with: node scripts/build-plaza.mjs
import fs from 'node:fs/promises';
import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend?.();
  }
};
const scene = new T.Scene();
const batches = new Map();
const material = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 1,
  flatShading: true,
});
const cube = new T.BoxGeometry();
const leaf = new T.IcosahedronGeometry(1, 0);
const prism = new T.CylinderGeometry(1, 1, 1, 8);
const cone = new T.ConeGeometry(1, 1, 6);
const bins = {
  wall: '#f5d6a0',
  trim: '#fff0cd',
  tile: '#ce9a78',
  roof: '#526876',
  steel: '#475e62',
  road: '#95a4a2',
  amber: '#ffce6f',
  willow: '#a3b674',
  moss: '#73917b',
  wood: '#997651',
};

function add(part, shape, x, y, z, sx, sy, sz, color, rz = 0, ry = 0) {
  const geo = shape.index ? shape.toNonIndexed() : shape.clone();
  geo.deleteAttribute('uv');
  const transform = new T.Matrix4().compose(
    new T.Vector3(x, y, z),
    new T.Quaternion().setFromEuler(new T.Euler(0, ry, rz)),
    new T.Vector3(sx, sy, sz),
  );
  geo.applyMatrix4(transform);
  const tint = new T.Color(color),
    colors = [];
  for (let i = 0; i < geo.attributes.position.count; i++) colors.push(tint.r, tint.g, tint.b);
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  if (!batches.has(part)) batches.set(part, []);
  batches.get(part).push(geo);
}
const box = (p, x, y, z, w, h, d, c, rz = 0, ry = 0) => add(p, cube, x, y, z, w, h, d, c, rz, ry);
const disc = (p, x, y, z, w, h, d, c) => add(p, prism, x, y, z, w, h, d, c);
function tree(part, x, z, s = 1, pine = false) {
  disc(part, x, 0.05, z, 0.69 * s, 0.08, 0.6 * s, '#a3ab80');
  disc(part, x, 0.66 * s, z, 0.13 * s, 1.3 * s, 0.13 * s, bins.wood);
  if (pine) {
    add(part, cone, x, 1.46 * s, z, 0.72 * s, 1.35 * s, 0.66 * s, '#718c69');
    add(part, cone, x, 2.04 * s, z, 0.53 * s, 1.1 * s, 0.48 * s, '#91a476');
  } else {
    add(part, leaf, x - 0.2 * s, 1.54 * s, z, 0.71 * s, 0.78 * s, 0.68 * s, bins.willow, 0, 0.48);
    add(
      part,
      leaf,
      x + 0.32 * s,
      1.7 * s,
      z - 0.1 * s,
      0.6 * s,
      0.8 * s,
      0.64 * s,
      '#b4bf7e',
      0,
      0.2,
    );
  }
}
function lamp(part, x, z, top = 'Architecture') {
  disc(part, x, 0.09, z, 0.17, 0.16, 0.17, bins.steel);
  disc(part, x, 0.91, z, 0.049, 1.72, 0.049, bins.steel);
  disc(part, x, 1.72, z, 0.16, 0.075, 0.16, bins.steel);
  add(top, leaf, x, 1.87, z, 0.15, 0.2, 0.15, bins.amber);
  add(part, cone, x, 2.03, z, 0.18, 0.13, 0.18, bins.steel);
}
function house(
  x,
  z,
  w,
  h,
  d,
  wall,
  roof,
  { awn = false, gable = false, front = 'Architecture' } = {},
) {
  const trim = bins.trim,
    main = 'House';
  box('Ground', x + 0.16, 0.102, z + 0.13, w + 0.26, 0.015, d + 0.2, '#b8b299');
  box(main, x, 0.11, z, w + 0.22, 0.23, d + 0.22, '#c7ac8c');
  box(main, x, h / 2 + 0.19, z, w, h, d, wall);
  box(main, x, h + 0.15, z, w + 0.18, 0.19, d + 0.2, trim);
  box(main, x, 1.07, z, w + 0.12, 0.09, d + 0.12, trim);
  if (gable) {
    for (const sign of [-1, 1])
      box(main, x + sign * w * 0.237, h + 0.53, z, w * 0.58, 0.14, d + 0.27, roof, -sign * 0.39);
    const outline = new T.Shape();
    outline.moveTo(-0.5, 0);
    outline.lineTo(0.5, 0);
    outline.lineTo(0, 1);
    outline.closePath();
    const attic = new T.ExtrudeGeometry(outline, { depth: 1, bevelEnabled: false });
    attic.translate(0, 0, -0.5);
    add(main, attic, x, h + 0.19, z, w, 0.33 + w * 0.095, d - 0.02, wall);
  } else {
    box(main, x, h + 0.27, z, w + 0.12, 0.15, d + 0.12, roof);
    for (const sign of [-1, 1]) {
      box(main, x + (sign * w) / 2, h + 0.39, z, 0.12, 0.23, d + 0.16, trim);
      box(main, x, h + 0.39, z + (sign * d) / 2, w + 0.13, 0.23, 0.13, trim);
    }
  }
  box(main, x + w * 0.2, h + 0.62, z - 0.25, 0.38, 0.73, 0.4, wall);
  box(main, x + w * 0.2, h + 1.01, z - 0.25, 0.46, 0.09, 0.48, roof);
  const cols = w > 2.6 ? 3 : 2;
  for (let j = 0; j < cols; j++) {
    const wx = x + ((j - (cols - 1) / 2) * w) / (cols + 0.2);
    for (const wy of h > 2.9 ? [1.73, h - 0.5] : [h - 0.39]) {
      box(main, wx, wy, z + d / 2 + 0.025, 0.48, 0.61, 0.08, trim);
      box(main, wx, wy, z + d / 2 + 0.08, 0.38, 0.5, 0.025, '#759397');
      box(
        front === 'House' ? 'WindowGlow' : main,
        wx,
        wy,
        z + d / 2 + 0.105,
        0.32,
        0.44,
        0.03,
        front === 'House' ? '#ffcf68' : '#c7d0ad',
      );
      box(main, wx, wy, z + d / 2 + 0.13, 0.035, 0.48, 0.03, trim);
      box(main, wx, wy - 0.32, z + d / 2 + 0.11, 0.57, 0.07, 0.19, trim);
    }
  }
  const dz = z + d / 2;
  box(main, x, 0.61, dz + 0.04, 0.65, 0.98, 0.1, bins.steel);
  box(main, x, 0.69, dz + 0.11, 0.47, 0.61, 0.04, '#aaafa0');
  for (const side of [-1, 1]) {
    box(main, x + side * w * 0.32, 0.7, dz + 0.05, 0.53, 0.69, 0.1, trim);
    box(main, x + side * w * 0.32, 0.7, dz + 0.12, 0.44, 0.59, 0.04, awn ? '#e6b56e' : '#9facaa');
  }
  for (let j = 0; j < 2; j++)
    box(main, x + w / 2 + 0.03, h - 0.46, z + (j - 0.5) * d * 0.46, 0.08, 0.49, 0.43, trim);
  if (awn) {
    for (let i = 0; i < 9; i++) {
      const ax = x - w * 0.48 + ((i + 0.5) * w * 0.96) / 9,
        col = i % 2 ? '#f7e7c7' : '#789681';
      box(main, ax, 1.38, dz + 0.35, (w * 0.96) / 9, 0.11, 0.67, col);
      box(main, ax, 1.27, dz + 0.66, (w * 0.96) / 9, 0.19, 0.09, col);
    }
    box(main, x, 0.16, dz + 0.34, w * 0.62, 0.16, 0.49, '#c8ae8c');
  }
}
const G = 'Ground';
box(G, 0, -0.42, 0, 13.8, 0.63, 9.5, '#ab9c78');
box(G, 0, -0.11, 0, 13.9, 0.26, 9.6, '#b8c49b');
box(G, -0.45, 0.034, -0.26, 10.95, 0.095, 6.22, '#d9c7a8');
for (let i = -5; i <= 4; i++)
  for (let j = -2; j <= 1; j++)
    box(
      G,
      i + 0.46,
      0.092,
      j + 0.42,
      0.972,
      0.023,
      0.968,
      ['#e6d5b6', '#e2cfae', '#eadbbc'][Math.abs(i * 3 + j * 7) % 3],
    );
box(G, 0, 0.055, 3.17, 13.9, 0.1, 1.95, bins.road);
for (const z of [2.19, 4.15]) box(G, 0, 0.12, z, 13.9, 0.11, 0.12, '#eee0c2');
for (let x = -6.65; x < 6.9; x += 0.37) box(G, x, 0.114, 3.24, 0.095, 0.035, 0.89, '#838a7c');
for (const z of [2.92, 3.57]) box(G, 0, 0.143, z, 13.9, 0.055, 0.043, '#667677');
house(-3.6, -1.45, 2.62, 2.72, 1.92, '#e7c29b', '#647484', { gable: true });
house(-0.54, -2.15, 2.02, 3.48, 1.82, '#f1d1a5', '#90958a');
house(2.16, -1.55, 2.95, 2.78, 2.04, '#eec199', '#848c88', { awn: true, front: 'House' });
house(-4.55, 0.87, 1.74, 1.7, 1.38, '#e5ad92', '#6b7f87', { gable: true });
for (const [x, z, s, pine] of [
  [-5.8, -2.9, 1.45, 0],
  [-4.7, -3.7, 1.35, 1],
  [-2.0, -3.7, 1.35, 0],
  [1.25, -3.94, 1.24, 1],
  [4.6, -2.8, 1.5, 0],
  [5.73, -1.46, 1.28, 0],
  [5.9, 0.47, 0.9, 1],
  [-6.15, 1.62, 0.95, 0],
  [-1.65, -0.1, 0.9, 0],
])
  tree('Architecture', x, z, s, pine);
for (const x of [-2.7, 3.63]) lamp('Architecture', x, 1.75);
function bench(x, z) {
  for (let i = 0; i < 3; i++)
    box('Architecture', x, 0.38, z + i * 0.1, 1.02, 0.075, 0.075, '#b98e63');
  box('Architecture', x, 0.59, z - 0.09, 1.02, 0.19, 0.075, '#ba9069');
  for (const side of [-1, 1])
    box('Architecture', x + side * 0.36, 0.2, z + 0.08, 0.08, 0.34, 0.28, bins.steel);
}
bench(-1.78, 1.31);
bench(0.4, -0.3);
for (const x of [-2.5, 0.7, 3.6]) {
  box('Architecture', x, 0.2, 0.15, 0.76, 0.3, 0.58, '#c99f80');
  for (let i = 0; i < 3; i++)
    add('Architecture', leaf, x + (i - 1) * 0.2, 0.44, 0.15, 0.23, 0.24, 0.23, '#96a572');
}
const stop = 'Stop';
box(stop, 4.85, 0.14, 1.55, 1.72, 0.22, 0.98, '#cebda1');
for (const x of [4.24, 5.45]) disc(stop, x, 0.94, 1.42, 0.065, 1.64, 0.065, bins.steel);
box(stop, 4.85, 1.79, 1.45, 1.75, 0.16, 0.95, '#66877e');
box(stop, 4.85, 1.59, 1.55, 0.64, 0.27, 0.12, bins.trim);
box('StopGlow', 4.85, 1.6, 1.63, 0.49, 0.15, 0.05, bins.amber);
tree('NewTree', -3, 0.62, 0.76);
// Beside the stop at the plaza's front edge, so the pine tree never hides the sign.
box('Marker', 6.2, 0.68, 1.6, 0.13, 1.3, 0.14, bins.wood);
box('Marker', 6.2, 1.24, 1.6, 0.67, 0.31, 0.13, '#d49d67');
// Moving groups use local coordinates; named roots keep picking and motion independent.
const tram = 'Tram';
box(tram, 0, 0.29, 0, 2.06, 0.32, 0.79, '#a1584d');
box(tram, 0, 0.74, 0, 1.96, 0.68, 0.76, '#e6bb76');
box(tram, 0, 1.12, 0, 2.08, 0.13, 0.84, '#596b6e');
for (const z of [-0.39, 0.39])
  for (let i = 0; i < 4; i++) box(tram, (i - 1.5) * 0.45, 0.82, z, 0.35, 0.39, 0.04, '#739497');
for (const sign of [-1, 1]) {
  box(tram, sign * 0.99, 0.78, 0, 0.05, 0.35, 0.54, '#8da8a2');
  box(tram, sign * 1.04, 0.48, 0, 0.05, 0.11, 0.14, bins.amber);
  for (const axle of [-0.64, 0.64])
    add(tram, prism, axle, 0.16, sign * 0.3, 0.16, 0.09, 0.16, bins.steel, Math.PI / 2);
}
const cat = 'Cat';
add(cat, leaf, 0, 0.37, 0, 0.28, 0.34, 0.41, '#c88953');
add(cat, leaf, 0.03, 0.72, 0.23, 0.32, 0.28, 0.27, '#da9e64');
for (const x of [-0.17, 0.21]) {
  add(cat, cone, x, 0.99, 0.24, 0.105, 0.22, 0.1, '#b77852');
  add(cat, leaf, x * 0.7, 0.75, 0.45, 0.037, 0.047, 0.026, '#373f42');
  add(cat, leaf, x * 0.8, 0.12, 0.23, 0.1, 0.083, 0.14, '#edce99');
}
add(cat, leaf, -0.29, 0.36, -0.23, 0.095, 0.27, 0.105, '#a76c47', -0.4);
add(cat, leaf, 0.025, 0.666, 0.48, 0.07, 0.047, 0.035, '#efcda3');

for (const [part, geos] of batches) {
  const mesh = new T.Mesh(mergeGeometries(geos), material);
  mesh.name = part;
  if (part === 'Tram') mesh.position.set(-3.7, 0.15, 3.24);
  if (part === 'Cat') {
    mesh.position.set(-0.25, 0.11, 1.22);
    mesh.scale.setScalar(1.32);
  }
  scene.add(mesh);
}
const bytes = await new GLTFExporter().parseAsync(scene, { binary: true, onlyVisible: false });
await fs.writeFile(
  new URL('../assets/world/tram-plaza.glb', import.meta.url),
  new Uint8Array(bytes),
);
