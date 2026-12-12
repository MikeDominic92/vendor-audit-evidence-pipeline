import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Theme } from '../../state/store.ts';

type View = { theme: Theme; yaw: number; pitch: number; quarantine: number; strata: number };
type Surface = THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
type Paint = (ctx: CanvasRenderingContext2D) => void;

function texture(width: number, height: number, paint: Paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d')!);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// Local XY is the sheet, +Z points out of the paper toward the reader.
function mesh(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: Surface, x: number, y: number, z: number) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

function block(parent: THREE.Object3D, surface: Surface, x: number, y: number, z: number,
  width: number, height: number, depth: number, edge = 0) {
  const shape = edge ? new RoundedBoxGeometry(width, height, depth, 2, edge) : new THREE.BoxGeometry(width, height, depth);
  return mesh(parent, shape, surface, x, y, z);
}

function disk(parent: THREE.Object3D, surface: Surface, x: number, y: number, z: number, radius: number, height: number) {
  const coin = mesh(parent, new THREE.CylinderGeometry(radius, radius, height, 48), surface, x, y, z);
  coin.rotation.x = Math.PI / 2;
}

function group(parent: THREE.Object3D, x: number, y: number, z: number) {
  const node = new THREE.Group();
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

function finish(color: string, roughness = 0.65, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function disposeMeshes(root: THREE.Object3D) {
  const materials = new Set<Surface>();
  const maps = new Set<THREE.Texture>();
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.geometry.dispose();
      materials.add(object.material);
    }
  });
  for (const material of materials) {
    if (material.map) maps.add(material.map);
    if ('bumpMap' in material && material.bumpMap) maps.add(material.bumpMap);
    material.dispose();
  }
  for (const map of maps) map.dispose();
}

function bakeStudio(renderer: THREE.WebGLRenderer) {
  const studioScene = new THREE.Scene();
  studioScene.background = new THREE.Color('#45382e');
  function softbox(x: number, y: number, z: number, width: number, height: number, power: number) {
    const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(power, power * 0.97, power * 0.90) });
    mesh(studioScene, new THREE.PlaneGeometry(width, height), material, x, y, z).lookAt(0, 0, 0);
  }
  softbox(-4, 5, 3, 4, 4, 6);
  softbox(5, 2, -2, 2, 7, 5);
  softbox(0, -2, 5, 6, 1, 3);
  softbox(-2, 5, -5, 1.2, 7, 3);
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const toneMapping = renderer.toneMapping;
  try {
    renderer.toneMapping = THREE.NoToneMapping;
    return pmremGenerator.fromScene(studioScene);
  } finally {
    renderer.toneMapping = toneMapping;
    disposeMeshes(studioScene);
    pmremGenerator.dispose();
  }
}

// Bake soft contact shadows once, including under the loose hardware and slip.
function shadow(parent: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, blur: number, opacity: number) {
  const map = texture(384, 384, (ctx) => {
    ctx.shadowBlur = blur * 256 / w;
    ctx.shadowColor = '#25150e';
    ctx.shadowOffsetX = 384;
    ctx.fillRect(64 - 384, 64, 256, 256);
  });
  const material = new THREE.MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false, toneMapped: false });
  return mesh(parent, new THREE.PlaneGeometry(w * 1.5, h * 1.5), material, x, y, z);
}

function grain(ctx: CanvasRenderingContext2D, strength: number) {
  const { width, height } = ctx.canvas;
  const sheet = ctx.getImageData(0, 0, width, height);
  let seed = 20261207;
  for (let i = 0; i < sheet.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = ((seed >>> 24) / 255 - 0.5) * strength;
    for (let channel = i; channel < i + 3; channel++) sheet.data[channel] += noise;
  }
  ctx.putImageData(sheet, 0, 0);
}

function linen() {
  const map = texture(256, 256, (ctx) => {
    ctx.fillStyle = '#a6a6a6';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#eaeaea';
    for (let i = 0; i < 256; i += 4) {
      ctx.fillRect(i, 0, 2, 256);
      ctx.fillRect(0, i, 256, 2);
    }
    grain(ctx, 56);
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 2);
  const cloth = finish('#881337', 0.78);
  cloth.map = cloth.bumpMap = map;
  cloth.bumpScale = 0.016;
  return cloth;
}

function policy(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#fffdf8';
  ctx.fillRect(0, 0, 1024, 1152);
  const gutter = ctx.createLinearGradient(0, 0, 165, 0);
  gutter.addColorStop(0, '#705341');
  gutter.addColorStop(0.35, '#dbcbb8');
  gutter.addColorStop(1, '#fffdf8');
  ctx.fillStyle = gutter;
  ctx.fillRect(0, 0, 165, 1152);
  grain(ctx, 22);
  ctx.fillStyle = '#881337';
  ctx.fill(new Path2D('M159 100L201 84L243 100V131Q243 168 201 189Q159 168 159 131Z'));
  ctx.lineWidth = 9;
  ctx.strokeStyle = '#fffdf8';
  ctx.stroke(new Path2D('M181 130L197 146L224 116'));
  ctx.fillStyle = '#281c18';
  ctx.font = '700 77px "Libre Caslon Text"';
  ctx.fillText('Security Policy', 278, 164, 650);
  ctx.fillStyle = '#881337';
  ctx.fillRect(150, 235, 790, 4);
  ctx.fillRect(150, 246, 790, 1);
  ctx.fillRect(150, 306, 230, 12);
  ctx.fillStyle = '#756c61';
  [755, 778, 625, 747, 510, 445, 378, 455, 296].forEach((length, i) => {
    ctx.fillRect(150, i < 5 ? 359 + i * 40 : 792 + (i - 5) * 39, length, 8);
  });
  ctx.fillStyle = '#b7ac99';
  ctx.fillRect(150, 1038, 790, 3);
  ctx.fillStyle = '#881337';
  ctx.fillRect(150, 1038, 110, 4);
}

function makeSeal(sheet: THREE.Group, gold: Surface) {
  const seal = group(sheet, 1.22, -1.33, 0.077);
  const enamel = finish('#047857', 0.38, 0.18);
  const edge = finish('#03523f');
  shadow(seal, 0.03, -0.05, -0.055, 0.59, 0.59, 0.12, 0.45);
  for (const sign of [-1, 1]) {
    block(seal, edge, sign * 0.14, -0.35, -0.04, 0.16, 0.46, 0.02).rotation.z = sign * 0.29;
  }
  disk(seal, edge, 0, 0, 0, 0.395, 0.09);
  disk(seal, enamel, 0, 0, 0.05, 0.37, 0.065);
  mesh(seal, new THREE.TorusGeometry(0.31, 0.017, 8, 64), gold, 0, 0, 0.087);
  block(seal, gold, -0.098, -0.047, 0.096, 0.18, 0.054, 0.032, 0.01).rotation.z = -0.76;
  block(seal, gold, 0.066, 0.012, 0.096, 0.34, 0.054, 0.032, 0.01).rotation.z = 0.84;
}

function makeReader(sheet: THREE.Group, brass: Surface, gold: Surface, ink: Surface) {
  const reader = group(sheet, 0.12, -0.29, 0.01);
  shadow(reader, 0.04, -0.095, 0.002, 3.51, 0.59, 0.28, 0.62);
  const amber = new THREE.MeshBasicMaterial({ color: '#F59E0B', toneMapped: false });
  block(reader, amber, 0, 0, 0.02, 3.08, 0.34, 0.018);
  const citation = texture(1024, 100, (ctx) => {
    ctx.fillStyle = '#492103';
    ctx.font = '700 82px "Libre Caslon Text"';
    ctx.fillText('“', 20, 82);
    ctx.fillText('”', 946, 82);
    [95, 214, 342, 446, 607, 712, 826].forEach((x, i) => {
      ctx.fillRect(x, 43, [99, 108, 84, 142, 87, 94, 96][i], 14);
    });
  });
  mesh(reader, new THREE.PlaneGeometry(3.03, 0.29),
    new THREE.MeshBasicMaterial({ map: citation, alphaTest: 0.4 }), 0, 0, 0.032);
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#fff1d2', roughness: 0.07, transmission: 0.93, thickness: 0.095, ior: 1.48,
    clearcoat: 0.42, transparent: true, opacity: 0.42,
  });
  block(reader, glass, 0, 0, 0.11, 3.16, 0.51, 0.124, 0.045);
  for (const side of [-1, 1]) {
    block(reader, brass, 0, side * 0.28, 0.098, 3.36, 0.067, 0.10, 0.024);
    block(reader, gold, 0, side * 0.279, 0.148, 3.32, 0.018, 0.012);
    const end = group(reader, side * 1.65, 0, 0);
    block(end, brass, 0, 0, 0.104, 0.24, 0.67, 0.2, 0.035);
    block(end, gold, -side * 0.084, 0, 0.205, 0.019, 0.60, 0.01);
    disk(end, ink, 0, 0, 0.213, 0.085, 0.046);
    disk(end, gold, 0, 0, 0.247, 0.069, 0.032);
    block(end, ink, 0, 0, 0.265, 0.103, 0.015, 0.009).rotation.z = side * 0.72;
  }
}

function makeBook(parent: THREE.Group, brass: Surface, gold: Surface, ink: Surface) {
  const cloth = linen();
  const vellum = finish('#F7F4EC', 0.88);
  const book = group(parent, -0.83, 0.08, 0);
  shadow(book, 0.10, -0.15, -0.024, 4.93, 4.91, 0.46, 0.47);
  shadow(book, 0, -0.03, -0.012, 4.86, 4.9, 0.14, 0.56);
  block(book, cloth, 0, 0, 0.12, 4.94, 4.96, 0.24, 0.09);
  block(book, cloth, -2.15, 0, 0.51, 0.66, 4.94, 0.78, 0.12);
  const title = texture(512, 134, (ctx) => {
    ctx.fillStyle = '#ffdc8c';
    ctx.font = '700 108px "Libre Caslon Text"';
    ctx.textAlign = 'center';
    ctx.fillText('VA-08', 256, 106);
  });
  mesh(book, new THREE.PlaneGeometry(1.52, 0.4),
    new THREE.MeshBasicMaterial({ map: title, transparent: true }), -2.15, 0, 0.905).rotation.z = Math.PI / 2;
  for (const sign of [-1, 1]) {
    block(book, gold, -2.15, sign * 0.80, 0.902, 0.34, 0.02, 0.012);
    block(book, gold, -2.15, sign * 2.11, 0.901, 0.47, 0.038, 0.015);
    block(book, gold, -2.15, sign * 2.04, 0.901, 0.47, 0.014, 0.015);
    block(book, brass, -2.15, sign * 2.29, 0.912, 0.5, 0.14, 0.05, 0.022);
  }
  const print = new THREE.MeshStandardMaterial({ map: texture(1024, 1152, policy), roughness: 0.97 });
  const edge = finish('#bda78a', 0.82);
  const index = [
    { color: '#9c4245', label: 'PCI DSS' },
    { color: '#c37953', label: 'ISO 27001' },
    { color: '#cb9453', label: 'SOC 2' },
    { color: '#d7b372', label: 'NIST CSF' },
    { color: '#e3c88d', label: '' },
  ];
  const layers = index.map(({ color, label }, i) => {
    const layer = group(book, 0.17, 0, 0);
    block(layer, edge, 0, 0, -0.118, 4.04, 4.55, 0.028, 0.01);
    block(layer, vellum, 0, 0, -0.055, 4, 4.5, 0.108, 0.016);
    block(layer, edge, 0, 0, -0.066, 4.006, 4.506, 0.008);
    mesh(layer, new THREE.PlaneGeometry(3.97, 4.47), print, 0, 0, 0.002);
    if (label) {
      const legend = texture(960, 112, (ctx) => {
        ctx.fillStyle = '#f7f4ec';
        ctx.fillRect(0, 0, 960, 112);
        ctx.fillStyle = '#291c16';
        ctx.font = '600 76px "Work Sans Variable"';
        ctx.fillText(label, 50, 91);
        ctx.fillStyle = color;
        for (let n = 0; n < 7; n++) ctx.fillRect(535 + n * 54, 45, 40, 32);
      });
      mesh(layer, new THREE.PlaneGeometry(3.93, 0.46),
        new THREE.MeshStandardMaterial({ map: legend, roughness: 0.88 }), 0, -1.995, 0.006);
    }
    const tab = group(layer, 2.10, (i - 2) * 0.79, -0.086);
    block(tab, finish(color), 0, 0, 0, 0.50, 0.72, 0.075, 0.036);
    block(tab, gold, 0.14, 0, 0.042, 0.027, 0.41, 0.012);
    return layer;
  });
  const top = layers[4];
  for (const y of [-1.52, -1.14, 1.14, 1.52]) {
    const binding = group(top, -1.96, y, 0.024);
    shadow(binding, 0, -0.06, -0.01, 0.55, 0.13, 0.12, 0.53);
    disk(binding, brass, 0.22, 0, 0, 0.095, 0.04);
    disk(binding, ink, 0.22, 0, 0.023, 0.06, 0.01);
    mesh(binding, new THREE.TorusGeometry(0.25, 0.045, 12, 36, Math.PI), gold, -0.03, 0, 0).rotation.x = Math.PI / 2;
    disk(binding, brass, -0.28, 0, 0.02, 0.088, 0.066);
  }
  makeSeal(top, gold);
  makeReader(top, brass, gold, ink);
  return { book, layers };
}

function makeTray(parent: THREE.Group, brass: Surface, gold: Surface, ink: Surface) {
  const tray = group(parent, 3.04, -1.25, 0);
  tray.rotation.z = -0.12;
  shadow(tray, 0.09, -0.11, -0.02, 1.53, 2.53, 0.31, 0.56);
  block(tray, brass, 0, 0, 0.09, 1.62, 2.57, 0.18, 0.088);
  block(tray, ink, 0, 0, 0.17, 1.55, 2.49, 0.048, 0.023);
  shadow(tray, 0.05, 0, 0.20, 1.18, 2, 0.13, 0.87);
  for (const sign of [-1, 1]) {
    block(tray, brass, sign * 0.765, 0, 0.22, 0.08, 2.49, 0.24, 0.035);
    block(tray, brass, 0, sign * 1.24, 0.22, 1.56, 0.08, 0.24, 0.035);
  }
  const red = finish('#B91C1C', 0.67);
  const slip = group(tray, 0, 0, 0);
  block(slip, red, 0, 0, 0, 1.17, 1.91, 0.065, 0.024);
  const warning = texture(368, 600, (ctx) => {
    ctx.strokeStyle = ctx.fillStyle = '#fff3cd';
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.lineWidth = 3;
    ctx.strokeRect(21, 21, 326, 558);
    ctx.lineWidth = 12;
    ctx.stroke(new Path2D('M184 111L278 277H90Z M184 177V219 M184 244V246'));
    [244, 201, 235, 177, 120].forEach((w, i) => ctx.fillRect(62, 345 + i * 32, w, 8));
  });
  mesh(slip, new THREE.PlaneGeometry(1.16, 1.9), new THREE.MeshBasicMaterial({ map: warning, transparent: true }), 0, 0, 0.034);
  block(slip, gold, 0, 0.88, 0.066, 0.46, 0.19, 0.08, 0.022);
  block(slip, brass, 0, 0.88, 0.11, 0.35, 0.03, 0.016);
  return { tray, slip };
}

export function buildFolioScene(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('webgl2', { antialias: true, alpha: false });
  if (!context || context.isContextLost()) throw new Error('WebGL unavailable');
  const renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true });
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-4, 4, 3, -3, 0.1, 50);
  camera.position.z = 14;
  let envRT: THREE.WebGLRenderTarget | undefined;

  function dispose() {
    disposeMeshes(scene);
    envRT?.dispose();
    renderer.dispose();
  }

  try {
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.AgXToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    envRT = bakeStudio(renderer);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.58;
    const key = new THREE.PointLight('#fff9f2', 125);
    key.position.set(-3, 5, 5);
    scene.add(key, new THREE.HemisphereLight('#fffdf8', '#d7b79c', 0.53));

    const model = group(scene, 0, -0.21, 0);
    const brass = finish('#B45309', 0.28, 0.85);
    const gold = finish('#edbd70', 0.26, 0.79);
    const ink = finish('#39241c', 0.52, 0.2);
    const { book, layers } = makeBook(model, brass, gold, ink);
    const { tray, slip } = makeTray(model, brass, gold, ink);
    let width = 0, height = 0;
    const backdrop = new THREE.Color();
    scene.background = backdrop;

    function draw({ theme, yaw, pitch, quarantine, strata }: View) {
      if (context!.isContextLost()) throw new Error('WebGL unavailable');
      if (width !== canvas.clientWidth || height !== canvas.clientHeight) {
        width = canvas.clientWidth;
        height = canvas.clientHeight;
        if (!width || !height) return;
        renderer.setSize(width, height, false);
        const half = Math.max(4.21, 3.18 * width / height);
        camera.left = -half;
        camera.right = half;
        camera.top = half * height / width;
        camera.bottom = -camera.top;
        camera.updateProjectionMatrix();
      }
      backdrop.set(theme === 'dark' ? '#1B1614' : '#EFEAE0');
      model.rotation.set(-0.72 - strata * 0.23 + THREE.MathUtils.degToRad(pitch), -0.30 + THREE.MathUtils.degToRad(yaw), 0.095);
      model.position.y = -0.09 - 0.54 * strata;
      model.scale.setScalar(1 - strata * 0.10);
      book.position.x = -0.83 - quarantine * 0.22;
      layers.forEach((layer, index) => {
        layer.position.z = 0.38 + index * (0.134 + 0.36 * strata);
        layer.position.x = 0.17 + index * (0.012 + 0.094 * strata);
        layer.rotation.z = strata * (index - 2) * 0.037;
      });
      tray.position.y = -1.25 + quarantine * 0.77;
      slip.position.set(0.30 * quarantine, 0.1 + 0.34 * quarantine, 0.28 + 0.74 * quarantine);
      slip.rotation.set(0.31 * quarantine, 0.13 * quarantine, -0.32 * quarantine);
      renderer.render(scene, camera);
    }

    return { draw, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
