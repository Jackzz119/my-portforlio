// The miniature: a 22×22 street corner on a lacquered plinth, 02:00 AM.
// Static geometry is merged per material to keep draw calls low; interactive screens stay separate.

import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  uniform, float, vec2, vec3, vec4, color, time, sin, cos, mix, smoothstep, step, fract, floor, abs, uv,
  positionWorld, positionLocal, positionGeometry, cameraViewMatrix, instanceIndex, select, mx_noise_float, max, length, reflector, texture,
} from 'three/tsl';
import * as M from './materials.js';
import * as TX from './textures.js';

export const COL = { STREET: 0, PUDDLE: 1, ROOF: 2, SIDEWALK: 3, METAL: 4, LEAF: 5 };
export const LAYER = { MAIN: 0, RAIN: 2, PROXY: 3 };

const SW = 0.15; // sidewalk / building base height
const D2R = Math.PI / 180;

// ------------------------------------------------------------------ geometry helpers

function boxGeo(w, h, d, x, yBase, z, ry = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(0, h / 2, 0);
  if (ry) g.rotateY(ry);
  g.translate(x, yBase, z);
  return g;
}

function cylGeo(rt, rb, h, x, yBase, z, seg = 16, open = false) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
  g.translate(x, yBase + h / 2, z);
  return g;
}

function prism(points, y0, y1) {
  // points: world [x, z] pairs (counter-clockwise seen from above)
  const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y0, 0);
  return g;
}

class Batch {
  constructor() {
    this.parts = new Map();
  }
  add(key, material, geometry, matId = null, shadow = true) {
    let e = this.parts.get(key);
    if (!e) {
      e = { material, geoms: [], matId, shadow };
      this.parts.set(key, e);
    }
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((g.attributes.position.count) * 2), 2));
    g.clearGroups();
    e.geoms.push(g);
  }
  flush(parent, world) {
    for (const [key, e] of this.parts) {
      const merged = mergeGeometries(e.geoms, false);
      const mesh = new THREE.Mesh(merged, e.material);
      mesh.name = key;
      mesh.castShadow = e.shadow;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      parent.add(mesh);
      if (e.matId !== null) world.collidables.push({ mesh, matId: e.matId });
      world.occluders.push(mesh);
    }
    this.parts.clear();
  }
}

// ------------------------------------------------------------------ the world

export async function buildWorld({ scene, content, quality }) {
  const { profile, projects, skills } = content;
  const world = {
    root: new THREE.Group(),
    collidables: [],
    occluders: [],
    hotspots: [],
    clickables: [],
    lights: {},
    animators: [],
    anchors: {},
    billboard: null,
    reflection: null,
  };
  const root = world.root;
  scene.add(root);
  const B = new Batch();
  const on = M.U.on;

  // ---------- textures
  const loader = new THREE.TextureLoader();
  const imgTex = {};
  await Promise.all(projects.map(async (p) => {
    try {
      const t = await loader.loadAsync(p.image);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      imgTex[p.slug] = t;
    } catch (e) {
      const c = document.createElement('canvas');
      c.width = c.height = 4;
      const t = new THREE.CanvasTexture(c);
      imgTex[p.slug] = t;
    }
  }));
  world.imgTex = imgTex;
  await TX.waitFonts();

  // ---------- shared materials
  const mat = {
    lacquer: M.std(0x07080c, 0.22, 0.2),
    brass: M.std(0xb08d57, 0.32, 1.0),
    asphaltCut: M.std(0x17181c, 0.9),
    soil: M.std(0x231a16, 0.95),
    sidewalk: M.sidewalkMaterial(),
    curb: M.std(0x5b5f67, 0.55),
    roof: M.std(0x15171c, 0.55),
    parapet: M.std(0x3a3d45, 0.75),
    trim: M.std(0x2a2e36, 0.5, 0.4),
    metalDark: M.std(0x22252b, 0.45, 0.7),
    metalLight: M.std(0x8d939c, 0.35, 0.9),
    chrome: M.std(0xc9ced6, 0.12, 1.0),
    wood: M.std(0x4a2e1e, 0.6),
    woodLight: M.std(0x8a5a36, 0.55),
    fascia: M.std(0x101219, 0.55, 0.2),
    cafeWall: M.std(0x1e2c3a, 0.8),
    arcadeWall: M.std(0x1b1a24, 0.6, 0.3),
    coral: M.std(0xd9473f, 0.4, 0.1),
    teal: M.std(0x2f6f73, 0.45, 0.2),
    cream: M.std(0xd8cfbd, 0.6),
    black: M.std(0x0b0c10, 0.5),
    glassStore: M.glassMaterial(0xa9c0e0, 0.12),
    glassUpper: M.glassMaterial(0x8aa6cc, 0.18),
    brickB2: M.facadeMaterial({ wall: 0x4a2a2c, brick: true, seed: 3, lit: 0.6 }),
    plasterB3: M.facadeMaterial({ wall: 0x2c4044, seed: 11, lit: 0.45 }),
    plasterB5: M.facadeMaterial({ wall: 0x262b3a, seed: 23, lit: 0.5 }),
  };

  // ================================================================= plinth & ground
  const plinth = new THREE.Mesh(new RoundedBoxGeometry(22.6, 2.5, 22.6, 4, 0.22), mat.lacquer);
  plinth.position.set(0, -0.46 - 1.25, 0);
  plinth.receiveShadow = true;
  root.add(plinth);
  B.add('trim-brass', mat.brass, boxGeo(22.7, 0.05, 22.7, 0, -0.52, 0), null, false);
  B.add('trim-brass', mat.brass, boxGeo(22.7, 0.04, 22.7, 0, -2.78, 0), null, false);
  B.add('cut', mat.asphaltCut, boxGeo(22, 0.18, 22, 0, -0.2, 0), null, false);
  B.add('soil', mat.soil, boxGeo(21.96, 0.27, 21.96, 0, -0.47, 0), null, false);
  // pipes poking out of the cut face, a diorama detail
  for (const [x, z, r] of [[-6, 11.0, 0.12], [2.5, 11.0, 0.08], [11.0, -4, 0.1], [11.0, 6.5, 0.07]]) {
    const g = new THREE.CylinderGeometry(r, r, 0.3, 12);
    if (Math.abs(z) > 10) g.rotateX(Math.PI / 2); else g.rotateZ(Math.PI / 2);
    g.translate(x, -0.33, z);
    B.add('pipes', mat.metalLight, g, null, false);
  }

  // nameplate
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 0.97), new THREE.MeshStandardNodeMaterial({ map: TX.nameplateTexture(profile), metalness: 0.85, roughness: 0.35 }));
  plate.position.set(0, -1.62, 11.315);
  root.add(plate);

  // street surface with planar reflection
  const reflection = reflector({ resolutionScale: quality === 'low' ? 0.3 : 0.5 });
  reflection.target.rotateX(-Math.PI / 2);
  reflection.target.position.y = 0.0;
  root.add(reflection.target);
  world.reflection = reflection;
  const streetGeo = new THREE.PlaneGeometry(22, 22, 1, 1);
  streetGeo.rotateX(-Math.PI / 2);
  const street = new THREE.Mesh(streetGeo, M.streetMaterial(reflection));
  street.receiveShadow = true;
  street.name = 'street';
  root.add(street);
  world.collidables.push({ mesh: street, matId: COL.STREET, puddles: true });

  // sidewalk slab (front + east + west strips; the back alley stays at street level)
  B.add('sidewalk', mat.sidewalk, boxGeo(17.4, SW, 13.0, -2.3, 0, -2.1), COL.SIDEWALK);
  B.add('curb', mat.curb, boxGeo(17.4, SW + 0.02, 0.18, -2.3, 0, 4.4 - 0.09), COL.SIDEWALK);
  B.add('curb', mat.curb, boxGeo(0.18, SW + 0.02, 13.0, 6.4 - 0.09, 0, -2.1), COL.SIDEWALK);
  B.add('curb', mat.curb, boxGeo(17.4, SW + 0.02, 0.18, -2.3, 0, -8.6 + 0.09), COL.SIDEWALK);

  // ================================================================= B1 · corner: café (ground) + studio (upstairs)
  const b1 = [[-0.4, -3.6], [4.2, -3.6], [4.2, 1.2], [3.2, 2.2], [-0.4, 2.2]];
  B.add('slab', mat.trim, prism(b1, SW, 0.25), COL.ROOF);
  B.add('slab', mat.trim, prism(b1, 3.35, 3.62), COL.ROOF);
  B.add('roof', mat.roof, prism(b1, 6.4, 6.6), COL.ROOF);
  // back + west walls (mostly hidden by neighbours)
  B.add('cafeWall', mat.cafeWall, boxGeo(4.6, 6.3, 0.22, 1.9, SW, -3.49), COL.ROOF);
  B.add('cafeWall', mat.cafeWall, boxGeo(0.22, 6.3, 5.8, -0.29, SW, -0.7), COL.ROOF);
  // parapet
  for (const g of [
    boxGeo(4.6, 0.45, 0.18, 1.9, 6.6, -3.51), boxGeo(0.18, 0.45, 4.8, 4.11, 6.6, -1.2),
    boxGeo(3.6, 0.45, 0.18, 1.4, 6.6, 2.11), boxGeo(1.414, 0.45, 0.18, 3.7, 6.6, 1.7, 45 * D2R),
  ]) B.add('parapet', mat.parapet, g, COL.ROOF);

  // ground floor storefront: piers, fascia, kick plates, mullions
  const fasciaH = [2.75, 3.35];
  B.add('fascia', mat.fascia, boxGeo(0.25, 3.2, 0.6, 4.08, SW, -3.3), COL.ROOF); // NE pier
  B.add('fascia', mat.fascia, boxGeo(0.4, 3.2, 0.25, -0.2, SW, 2.08), COL.ROOF); // W pier
  B.add('fascia', mat.fascia, boxGeo(0.25, fasciaH[1] - fasciaH[0], 4.5, 4.1, fasciaH[0], -1.05), COL.ROOF);
  B.add('fascia', mat.fascia, boxGeo(3.6, fasciaH[1] - fasciaH[0], 0.25, 1.4, fasciaH[0], 2.1), COL.ROOF);
  B.add('fascia', mat.fascia, boxGeo(1.42, fasciaH[1] - fasciaH[0], 0.25, 3.7, fasciaH[0], 1.7, 45 * D2R), COL.ROOF);
  B.add('wood', mat.wood, boxGeo(0.12, 0.3, 4.2, 4.12, SW, -0.9));
  B.add('wood', mat.wood, boxGeo(3.2, 0.3, 0.12, 1.6, SW, 2.14));
  // storefront glass
  const g1 = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.45), mat.glassStore);
  g1.position.set(4.15, 0.45 + 1.225, -0.9);
  g1.rotation.y = Math.PI / 2;
  const g2 = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.45), mat.glassStore);
  g2.position.set(1.6, 0.45 + 1.225, 2.16);
  const g3 = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.5), mat.glassStore);
  g3.position.set(3.68, SW + 1.25, 1.68);
  g3.rotation.y = 45 * D2R;
  root.add(g1, g2, g3);
  for (const z of [-3.0, -1.6, -0.2]) B.add('mullion', mat.trim, boxGeo(0.07, 2.6, 0.07, 4.16, SW, z));
  for (const x of [0.0, 1.6]) B.add('mullion', mat.trim, boxGeo(0.07, 2.6, 0.07, x, SW, 2.16));
  B.add('mullion', mat.trim, boxGeo(0.07, 2.6, 0.07, 4.16, SW, 1.2));
  B.add('mullion', mat.trim, boxGeo(0.07, 2.6, 0.07, 3.2, SW, 2.16));
  // door handle bar
  B.add('chrome', mat.chrome, boxGeo(0.04, 0.8, 0.04, 3.55, 0.9, 1.75, 45 * D2R));

  // upper floor: walls with a wrap-around corner window
  const up0 = 3.62, up1 = 6.4, w0 = 3.95, w1 = 5.95;
  B.add('cafeWall', mat.cafeWall, boxGeo(0.22, up1 - up0, 2.4, 4.09, up0, -2.4), COL.ROOF);
  B.add('cafeWall', mat.cafeWall, boxGeo(0.22, w0 - up0, 2.4, 4.09, up0, 0.0), COL.ROOF);
  B.add('cafeWall', mat.cafeWall, boxGeo(0.22, up1 - w1, 2.4, 4.09, w1, 0.0), COL.ROOF);
  B.add('cafeWall', mat.cafeWall, boxGeo(1.2, up1 - up0, 0.22, 0.2, up0, 2.09), COL.ROOF);
  B.add('cafeWall', mat.cafeWall, boxGeo(2.4, w0 - up0, 0.22, 2.0, up0, 2.09), COL.ROOF);
  B.add('cafeWall', mat.cafeWall, boxGeo(2.4, up1 - w1, 0.22, 2.0, w1, 2.09), COL.ROOF);
  B.add('cafeWall', mat.cafeWall, boxGeo(1.414, w0 - up0, 0.22, 3.7, up0, 1.7, 45 * D2R), COL.ROOF);
  B.add('cafeWall', mat.cafeWall, boxGeo(1.414, up1 - w1, 0.22, 3.7, w1, 1.7, 45 * D2R), COL.ROOF);
  B.add('trim', mat.trim, boxGeo(0.3, 0.08, 2.5, 4.12, w0 - 0.08, 0.0));
  B.add('trim', mat.trim, boxGeo(2.5, 0.08, 0.3, 2.0, w0 - 0.08, 2.12));
  B.add('trim', mat.trim, boxGeo(1.5, 0.08, 0.3, 3.7, w0 - 0.08, 1.72, 45 * D2R));
  const ug1 = new THREE.Mesh(new THREE.PlaneGeometry(2.4, w1 - w0), mat.glassUpper);
  ug1.position.set(4.13, (w0 + w1) / 2, 0.0);
  ug1.rotation.y = Math.PI / 2;
  const ug2 = new THREE.Mesh(new THREE.PlaneGeometry(2.4, w1 - w0), mat.glassUpper);
  ug2.position.set(2.0, (w0 + w1) / 2, 2.13);
  const ug3 = new THREE.Mesh(new THREE.PlaneGeometry(1.414, w1 - w0), mat.glassUpper);
  ug3.position.set(3.67, (w0 + w1) / 2, 1.67);
  ug3.rotation.y = 45 * D2R;
  root.add(ug1, ug2, ug3);
  for (const z of [-1.2, 1.2]) B.add('mullion', mat.trim, boxGeo(0.08, w1 - w0, 0.08, 4.14, w0, z));
  for (const x of [0.8, 3.2]) B.add('mullion', mat.trim, boxGeo(0.08, w1 - w0, 0.08, x, w0, 2.14));
  // blinds, half down
  for (let i = 0; i < 6; i++) {
    const y = w1 - 0.06 - i * 0.075;
    B.add('blinds', mat.cream, boxGeo(0.02, 0.05, 2.3, 4.0, y, 0.0), null, false);
    B.add('blinds', mat.cream, boxGeo(2.3, 0.05, 0.02, 2.0, y, 2.0), null, false);
  }

  // café interior
  const cafeRoom = new THREE.Mesh(new THREE.BoxGeometry(4.3, 3.1, 5.5), M.interiorMaterial(0x6b4a36, on.cafe, 0x3a2414));
  cafeRoom.position.set(1.85, SW + 0.05 + 1.55, -0.75);
  root.add(cafeRoom);
  const cafeFloor = M.std(0x3b2418, 0.5);
  cafeFloor.emissiveNode = color(0x2a160c).mul(on.cafe).mul(0.6);
  B.add('cafeFloor', cafeFloor, prism([[-0.3, -3.5], [4.1, -3.5], [4.1, 1.15], [3.15, 2.1], [-0.3, 2.1]], 0.25, 0.27), null, false);
  // counter (L), espresso machine, shelves, stools, pendants
  B.add('counter', mat.wood, boxGeo(3.3, 1.0, 0.6, 1.75, 0.27, -1.9));
  B.add('counterTop', mat.cream, boxGeo(3.4, 0.07, 0.7, 1.75, 1.27, -1.9));
  B.add('counter', mat.wood, boxGeo(0.6, 1.0, 1.4, 3.1, 0.27, -1.0));
  B.add('counterTop', mat.cream, boxGeo(0.7, 0.07, 1.5, 3.1, 1.27, -1.0));
  B.add('chrome', mat.chrome, boxGeo(0.8, 0.5, 0.45, 0.85, 1.34, -2.0));
  B.add('chrome', mat.chrome, boxGeo(0.12, 0.16, 0.12, 0.65, 1.84, -2.0));
  B.add('chrome', mat.chrome, boxGeo(0.12, 0.16, 0.12, 1.05, 1.84, -2.0));
  B.add('coral', mat.coral, boxGeo(0.84, 0.08, 0.47, 0.85, 1.84, -2.0));
  B.add('wood', mat.woodLight, boxGeo(3.6, 0.05, 0.3, 1.8, 2.0, -3.3));
  B.add('wood', mat.woodLight, boxGeo(3.6, 0.05, 0.3, 1.8, 2.45, -3.3));
  for (let i = 0; i < 12; i++) {
    const x = 0.3 + i * 0.28;
    B.add('cups', mat.cream, cylGeo(0.06, 0.05, 0.12, x, 2.05, -3.3, 10));
    if (i % 2 === 0) B.add('cups', mat.coral, cylGeo(0.07, 0.07, 0.18, x + 0.1, 2.5, -3.3, 10));
  }
  for (const [x, z] of [[0.6, -1.25], [1.4, -1.25], [2.2, -1.25]]) {
    B.add('metalDark', mat.metalDark, cylGeo(0.03, 0.03, 0.72, x, SW, z, 6));
    B.add('stool', mat.coral, cylGeo(0.2, 0.18, 0.08, x, 0.87, z, 16));
  }
  // window bar along the front glass
  B.add('woodLight', mat.woodLight, boxGeo(2.6, 0.06, 0.35, 1.6, 1.1, 1.85));
  const pendants = [];
  for (const [x, z] of [[0.7, -1.7], [1.7, -1.7], [2.7, -1.7]]) {
    B.add('metalDark', mat.metalDark, cylGeo(0.008, 0.008, 0.75, x, 2.55, z, 4), null, false);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.18, 16, 1, true), mat.metalDark);
    shade.position.set(x, 2.55, z);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), M.glow(0xffc070, 6.0, on.cafe));
    bulb.position.set(x, 2.47, z);
    root.add(shade, bulb);
  }
  // plant
  B.add('pot', mat.coral, cylGeo(0.22, 0.17, 0.4, 0.1, 0.27, 1.6, 12));
  const leaf = M.std(0x1e4a33, 0.7);
  for (const [dx, dy, dz, r] of [[0, 0.75, 0, 0.32], [0.15, 0.95, 0.1, 0.22], [-0.12, 1.0, -0.08, 0.2]]) {
    const g = new THREE.IcosahedronGeometry(r, 0);
    g.translate(0.1 + dx, 0.27 + dy, 1.6 + dz);
    B.add('leaf', leaf, g);
  }

  // ---- the barista: Cheng's flame avatar, making coffee
  const avatar = new THREE.Group();
  const avBody = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 18), (() => {
    const m = new THREE.MeshStandardNodeMaterial({ color: 0xff6a3d, roughness: 0.45 });
    m.emissiveNode = mix(color(0xff3d1f), color(0xffb25c), positionLocal.y.add(0.36).div(0.72)).mul(0.65).mul(on.cafe.mul(0.7).add(0.3));
    return m;
  })());
  avBody.scale.set(1, 0.9, 0.95);
  const flameMat = M.glow(0xffb347, 3.2, on.cafe);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.32, 10), flameMat);
  flame.position.set(0.02, 0.36, 0);
  const eyeM = M.std(0x1a0c08, 0.3);
  const eL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), eyeM);
  const eR = eL.clone();
  eL.position.set(-0.12, 0.04, 0.31);
  eR.position.set(0.12, 0.04, 0.31);
  avatar.add(avBody, flame, eL, eR);
  avatar.position.set(1.95, 1.62, -2.65);
  avatar.rotation.y = 0.35;
  root.add(avatar);
  world.anchors.avatar = avatar;
  world.animators.push((t) => {
    avatar.position.y = 1.62 + Math.sin(t * 2.1) * 0.03;
    avatar.rotation.y = 0.35 + Math.sin(t * 0.7) * 0.25;
    flame.scale.set(1 + Math.sin(t * 13) * 0.08, 1 + Math.sin(t * 9.3) * 0.14, 1);
  });
  addClickable(world, avatar, { id: 'avatar', kind: 'about', title: 'Cheng Zheng', meta: 'Behind the café counter — about me', ch: 'HELLO' }, [0.9, 0.9, 0.9]);

  // espresso steam (analytic particles)
  root.add(steamPuff(new THREE.Vector3(0.85, 2.0, -2.0), 40, 0.9, on.cafe));

  // café menu screen (Double Shot Lab), hanging over the corner door
  const cafeTV = makeScreen(world, {
    id: 'cafe-tv', slug: 'double-shot-lab', tex: imgTex['double-shot-lab'], w: 1.25, h: 0.7, group: on.cafe,
    pos: new THREE.Vector3(2.6, 2.32, -0.35), ry: 45 * D2R, frame: mat.black, where: 'Double Shot Lab café · menu screen',
    visit: { az: 45 * D2R, el: 0.12, dist: 8.5 }, brightness: 2.1,
  });
  B.add('metalDark', mat.metalDark, cylGeo(0.012, 0.012, 0.6, 2.4, 2.72, -0.55, 4), null, false);
  B.add('metalDark', mat.metalDark, cylGeo(0.012, 0.012, 0.6, 2.8, 2.72, -0.15, 4), null, false);

  // ---- neon: "Double Shot Lab" on the front fascia + round cup lightbox at the corner (both → About)
  const cafeNeonTex = TX.neonTexture([{ text: 'Double Shot Lab', font: 'Yellowtail, cursive', size: 150, y: 0.52 }], 1024, 256);
  const cafeNeon = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 0.56), M.neonMaterial(cafeNeonTex, 0xff5d5d, 5.5, on.cafe, 1));
  cafeNeon.position.set(1.42, 3.05, 2.245);
  root.add(cafeNeon);
  const cupTex = TX.cupSignTexture();
  const cupBox = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.16, 32), mat.fascia);
  cupBox.rotation.set(Math.PI / 2, 0, 0);
  const cupGroup = new THREE.Group();
  cupGroup.add(cupBox);
  const cupFace = new THREE.Mesh(new THREE.CircleGeometry(0.6, 40), M.neonMaterial(cupTex, 0xff5d5d, 5.0, on.cafe, 2));
  cupFace.position.z = 0.085;
  const cupFace2 = cupFace.clone();
  cupFace2.rotation.y = Math.PI;
  cupFace2.position.z = -0.085;
  cupGroup.add(cupFace, cupFace2);
  cupGroup.position.set(4.6, 4.55, 2.6);
  cupGroup.rotation.y = 45 * D2R;
  root.add(cupGroup);
  B.add('metalDark', mat.metalDark, boxGeo(0.06, 0.06, 0.95, 4.15, 4.52, 2.15, 45 * D2R), COL.METAL);
  const aboutInfo = { id: 'cafe-sign', kind: 'about', title: 'About Cheng', meta: 'Double Shot Lab — the café is the brand', ch: 'ABOUT', where: 'Café sign' };
  addClickable(world, cafeNeon, aboutInfo, [3.4, 0.7, 0.4]);
  addClickable(world, cupGroup, aboutInfo, [1.4, 1.4, 0.5]);
  world.hotspots.push({
    ...aboutInfo, target: new THREE.Vector3(2.6, 3.4, 2.3), normal: new THREE.Vector3(0.3, 0, 1).normalize(), size: [4.2, 2.4], mesh: cafeNeon,
  });

  // ---- studio upstairs: desk, three monitors (two are projects), chair, shelves, lamp
  const studioRoom = new THREE.Mesh(new THREE.BoxGeometry(4.3, 2.75, 5.5), M.interiorMaterial(0x3a4256, on.studio, 0x2a1e14));
  studioRoom.position.set(1.85, up0 + 1.375, -0.75);
  root.add(studioRoom);
  const studioFloor = M.std(0x2b2320, 0.6);
  B.add('studioFloor', studioFloor, prism([[-0.3, -3.5], [4.1, -3.5], [4.1, 1.15], [3.15, 2.1], [-0.3, 2.1]], up0, up0 + 0.02), null, false);
  const deskC = new THREE.Vector3(1.05, up0, -1.45);
  const dir = new THREE.Vector3(Math.SQRT1_2, 0, Math.SQRT1_2);
  const perp = new THREE.Vector3(Math.SQRT1_2, 0, -Math.SQRT1_2);
  B.add('wood', mat.woodLight, boxGeo(3.1, 0.07, 0.85, deskC.x, up0 + 0.76, deskC.z, 45 * D2R));
  for (const s of [-1.4, 1.4]) {
    const p = deskC.clone().addScaledVector(perp, s);
    B.add('metalDark', mat.metalDark, boxGeo(0.06, 0.76, 0.7, p.x, up0, p.z, 45 * D2R));
  }
  const monitors = [
    { s: -1.02, slug: 'realtime-game-platform', yaw: 22, where: 'Upstairs studio · left monitor' },
    { s: 0.0, slug: null, yaw: 0 },
    { s: 1.02, slug: 'operator-portal', yaw: -22, where: 'Upstairs studio · right monitor' },
  ];
  for (const mo of monitors) {
    const p = deskC.clone().addScaledVector(perp, mo.s).addScaledVector(dir, -0.12);
    B.add('metalDark', mat.metalDark, boxGeo(0.07, 0.3, 0.07, p.x, up0 + 0.83, p.z, 45 * D2R));
    B.add('metalDark', mat.metalDark, boxGeo(0.35, 0.02, 0.22, p.x, up0 + 0.83, p.z, 45 * D2R));
    const ry = (45 + mo.yaw) * D2R;
    if (mo.slug) {
      makeScreen(world, {
        id: `studio-${mo.slug}`, slug: mo.slug, tex: imgTex[mo.slug], w: 0.96, h: 0.54, group: on.studio,
        pos: new THREE.Vector3(p.x, up0 + 1.42, p.z), ry, frame: mat.black, where: mo.where, curvature: 0.04, scan: 300,
        visit: { az: (45 + mo.yaw * 0.35) * D2R, el: 0.07, dist: 9.5 },
      });
    } else {
      // centre monitor: a code editor (decor)
      const codeMat = codeScreenMaterial(on.studio);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.6), codeMat);
      m.position.set(p.x, up0 + 1.44, p.z);
      m.rotation.y = ry;
      const fr = new THREE.Mesh(new THREE.BoxGeometry(1.13, 0.68, 0.05), mat.black);
      fr.position.copy(m.position).addScaledVector(dir, -0.03);
      fr.rotation.y = ry;
      root.add(m, fr);
    }
  }
  // chair (empty: he's downstairs making coffee)
  const chairP = deskC.clone().addScaledVector(dir, 0.95);
  B.add('chair', mat.black, boxGeo(0.62, 0.08, 0.6, chairP.x, up0 + 0.5, chairP.z, 45 * D2R));
  B.add('chair', mat.black, boxGeo(0.62, 0.75, 0.07, chairP.x + 0.21, up0 + 0.58, chairP.z + 0.21, 45 * D2R));
  B.add('metalDark', mat.metalDark, cylGeo(0.04, 0.04, 0.5, chairP.x, up0, chairP.z, 6));
  B.add('coral', mat.coral, boxGeo(0.55, 0.32, 0.1, chairP.x + 0.2, up0 + 0.95, chairP.z + 0.2, 45 * D2R));
  // shelf with little things on the north wall
  B.add('woodLight', mat.woodLight, boxGeo(2.6, 0.05, 0.32, 2.4, up0 + 1.9, -3.25));
  const trinketCols = [0xff5d5d, 0xf2b134, 0x46e0d3, 0xcf2f98, 0xf0b27a, 0x59d499];
  for (let i = 0; i < 9; i++) {
    const x = 1.3 + i * 0.26;
    const h = 0.12 + ((i * 37) % 5) * 0.05;
    B.add(`trinket${i % 6}`, M.std(trinketCols[i % 6], 0.5), boxGeo(0.14, h, 0.14, x, up0 + 1.95, -3.25), null, false);
  }
  // sugar tower trinket (stacked)
  for (let k = 0; k < 5; k++) B.add('trinket1', M.std(trinketCols[1], 0.5), cylGeo(0.16 - k * 0.025, 0.17 - k * 0.025, 0.1, 3.7, up0 + 1.95 + k * 0.1, -3.25, 12), null, false);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), M.glow(0xffc27a, 7.0, on.studio));
  const lampP = deskC.clone().addScaledVector(perp, -1.35).addScaledVector(dir, -0.15);
  lamp.position.set(lampP.x, up0 + 1.25, lampP.z);
  B.add('metalDark', mat.metalDark, cylGeo(0.015, 0.02, 0.45, lampP.x, up0 + 0.83, lampP.z, 6), null, false);
  root.add(lamp);
  // poster
  const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.0), new THREE.MeshStandardNodeMaterial({ map: TX.posterTexture(['SHIP', 'THE', 'SLICE'], '#f2b134', '#1a1206'), roughness: 0.8 }));
  poster.position.set(-0.17, up0 + 1.5, -1.6);
  poster.rotation.y = Math.PI / 2;
  root.add(poster);

  // ================================================================= B2 · Night Shift Monsters shop + apartments
  B.add('brickB2', mat.brickB2, boxGeo(5.8, 9.6 - 3.35, 5.8, -3.3, 3.35, -0.7), COL.ROOF);
  B.add('roof', mat.roof, boxGeo(5.8, 0.2, 5.8, -3.3, 9.6, -0.7), COL.ROOF);
  for (const g of [
    boxGeo(5.8, 0.45, 0.18, -3.3, 9.8, 2.11), boxGeo(5.8, 0.45, 0.18, -3.3, 9.8, -3.51),
    boxGeo(0.18, 0.45, 5.8, -0.49, 9.8, -0.7), boxGeo(0.18, 0.45, 5.8, -6.11, 9.8, -0.7),
  ]) B.add('parapet', mat.parapet, g, COL.ROOF);
  // ground floor shell (brick) around the shop window + door
  B.add('brickB2', mat.brickB2, boxGeo(0.5, 3.2, 0.25, -5.95, SW, 2.08), COL.ROOF);
  B.add('brickB2', mat.brickB2, boxGeo(0.35, 3.2, 0.25, -1.92, SW, 2.08), COL.ROOF);
  B.add('brickB2', mat.brickB2, boxGeo(0.35, 3.2, 0.25, -0.57, SW, 2.08), COL.ROOF);
  B.add('brickB2', mat.brickB2, boxGeo(3.6, 0.6, 0.25, -3.9, SW, 2.08), COL.ROOF);
  B.add('brickB2', mat.brickB2, boxGeo(3.6, 0.6, 0.25, -3.9, 2.75, 2.08), COL.ROOF);
  B.add('brickB2', mat.brickB2, boxGeo(1.0, 0.75, 0.25, -1.25, 2.6, 2.08), COL.ROOF);
  B.add('brickB2', mat.brickB2, boxGeo(0.25, 3.2, 5.6, -6.07, SW, -0.7), COL.ROOF);
  B.add('brickB2', mat.brickB2, boxGeo(5.8, 3.2, 0.25, -3.3, SW, -3.47), COL.ROOF);
  B.add('trim', mat.trim, boxGeo(3.7, 0.08, 0.35, -3.9, 0.73, 2.15));
  const shopGlass = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.0), mat.glassStore);
  shopGlass.position.set(-3.9, 0.75 + 1.0, 2.17);
  const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 2.1), mat.glassStore);
  doorGlass.position.set(-1.25, SW + 1.05, 2.12);
  root.add(shopGlass, doorGlass);
  B.add('trim', mat.trim, boxGeo(0.05, 2.0, 0.06, -3.9, 0.75, 2.18));
  B.add('chrome', mat.chrome, boxGeo(0.03, 0.5, 0.04, -0.95, 1.0, 2.18));
  // short awning (amber / navy stripes) so the shop window stays readable from above
  const awningMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.75, side: THREE.DoubleSide });
  awningMat.colorNode = mix(color(0x182033), color(0xc98a1e), step(0.5, fract(positionWorld.x.mul(1.6))));
  const awning = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 0.72), awningMat);
  awning.position.set(-3.9, 2.99, 2.4);
  awning.rotation.x = -32 * D2R;
  awning.castShadow = true;
  root.add(awning);
  world.collidables.push({ mesh: awning, matId: COL.ROOF });
  // shop sign (neon) on the brick above the awning
  const shopNeonTex = TX.neonTexture([{ text: 'NIGHT SHIFT', font: 'Bungee, Impact, sans-serif', size: 150, y: 0.55 }], 1024, 200);
  const shopNeon = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.62), M.neonMaterial(shopNeonTex, 0xf2b134, 5.0, on.shop, 3));
  shopNeon.position.set(-3.6, 3.74, 2.235);
  root.add(shopNeon);
  const monTex = TX.neonTexture([{ text: 'monsters', font: 'Yellowtail, cursive', size: 120, y: 0.5 }], 512, 160);
  const monNeon = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.33), M.neonMaterial(monTex, 0x46e0d3, 5.0, on.shop, 4));
  monNeon.position.set(-2.75, 1.0, 2.1);
  root.add(monNeon);

  // interior
  const shopRoom = new THREE.Mesh(new THREE.BoxGeometry(5.5, 3.1, 5.5), M.interiorMaterial(0x7a5a34, on.shop, 0x3d260c));
  shopRoom.position.set(-3.3, SW + 0.05 + 1.55, -0.7);
  root.add(shopRoom);
  const shopFloor = M.std(0x2e241a, 0.6);
  shopFloor.emissiveNode = color(0x2a1a08).mul(on.shop).mul(0.5);
  B.add('shopFloor', shopFloor, boxGeo(5.5, 0.03, 5.5, -3.3, SW + 0.06, -0.7), null, false);
  B.add('counter', mat.wood, boxGeo(2.9, 1.0, 0.5, -3.8, SW, 1.7));
  B.add('counterTop', mat.woodLight, boxGeo(3.0, 0.06, 0.6, -3.8, SW + 1.0, 1.7));
  // shelves of snacks (instanced)
  B.add('woodLight', mat.woodLight, boxGeo(4.8, 2.3, 0.4, -3.3, SW, -3.2));
  const snacks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.22, 0.12), M.std(0xffffff, 0.6), 96);
  const snackCols = [0xff5d5d, 0xf2b134, 0x46e0d3, 0xcf2f98, 0xf0b27a, 0x59d499, 0xffffff, 0x6fa8dc];
  const tmp = new THREE.Object3D();
  let si = 0;
  for (let row = 0; row < 4; row++) {
    for (let k = 0; k < 24; k++) {
      tmp.position.set(-5.5 + k * 0.19, SW + 0.35 + row * 0.55, -2.95);
      tmp.rotation.y = (Math.sin(si * 7.1) * 0.15);
      tmp.updateMatrix();
      snacks.setMatrixAt(si, tmp.matrix);
      snacks.setColorAt(si, new THREE.Color(snackCols[(si * 5 + row) % snackCols.length]));
      si++;
    }
  }
  root.add(snacks);
  // hanging lamp
  const shade2 = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.25, 18, 1, true), M.std(0x2f5d4a, 0.5, 0.3));
  shade2.position.set(-3.8, 2.62, 1.2);
  const bulb2 = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), M.glow(0xffc070, 7.0, on.shop));
  bulb2.position.set(-3.8, 2.52, 1.2);
  root.add(shade2, bulb2);
  // the two monsters (they'd rather not work)
  const mA = monster({ body: 0x3f9e9a, belly: 0x77c7c0, horn: 0xe9d8a6, scale: 0.9, sleepy: 0.55 });
  mA.position.set(-4.55, SW + 1.05, 1.2);
  mA.rotation.y = 0.25;
  const mB = monster({ body: 0xa06a8f, belly: 0xc895b5, horn: 0xe9d8a6, scale: 1.15, sleepy: 0.95, fangs: true });
  mB.position.set(-3.05, SW + 1.0, 1.1);
  mB.rotation.y = -0.2;
  root.add(mA, mB);
  world.anchors.monsters = [mA, mB];
  world.animators.push((t) => {
    mA.userData.body.scale.y = mA.userData.base * (1 + Math.sin(t * 1.7) * 0.03);
    mA.rotation.z = Math.sin(t * 0.6) * 0.06;
    mB.userData.body.scale.y = mB.userData.base * (1 + Math.sin(t * 1.1 + 1) * 0.04);
    mB.rotation.z = Math.sin(t * 0.45 + 2) * 0.05;
    const blinkA = (t % 4.3) < 0.15 ? 1 : mA.userData.sleepy;
    mA.userData.lids.forEach((l) => (l.scale.y = blinkA));
    for (const m of [mA, mB]) if (m.userData.react > 0) {
      m.userData.react = Math.max(0, m.userData.react - 1 / 60);
      const k = m.userData.react;
      m.position.y = m.userData.y0 + Math.sin(k * Math.PI * 3) * 0.12 * k;
      m.userData.lids.forEach((l) => (l.scale.y = 0.15));
    } else m.userData.y0 = m.position.y;
  });
  mA.userData.y0 = mA.position.y;
  mB.userData.y0 = mB.position.y;
  addClickable(world, mA, { id: 'monster-a', kind: 'monster', title: 'Shift worker #1', meta: 'Would rather not work', ch: '♥', cta: 'Say hi' }, [0.9, 1.0, 0.8], new THREE.Vector3(0, 0.35, 0));
  addClickable(world, mB, { id: 'monster-b', kind: 'monster', title: 'Shift worker #2', meta: 'Asleep. Mostly.', ch: '♥', cta: 'Say hi' }, [1.1, 1.2, 0.9], new THREE.Vector3(0, 0.4, 0));
  // mug with steam on the counter
  B.add('cups', mat.cream, cylGeo(0.09, 0.08, 0.18, -2.55, SW + 1.06, 1.75, 12));
  root.add(steamPuff(new THREE.Vector3(-2.55, SW + 1.3, 1.75), 14, 0.45, on.shop));

  // shop TV (Night Shift Monsters) on a bracket
  B.add('metalDark', mat.metalDark, boxGeo(0.06, 0.5, 0.06, -5.35, 2.75, 1.35));
  const tvBody = new THREE.Mesh(new RoundedBoxGeometry(1.02, 0.84, 0.62, 2, 0.08), M.std(0x2e2a26, 0.55, 0.2));
  tvBody.position.set(-5.35, 2.35, 1.4);
  root.add(tvBody);
  makeScreen(world, {
    id: 'shop-tv', slug: 'night-shift-monsters', tex: imgTex['night-shift-monsters'], w: 0.86, h: 0.66, group: on.shop,
    pos: new THREE.Vector3(-5.35, 2.37, 1.715), ry: 0, frame: null, where: 'Night Shift shop · TV', curvature: 0.24,
    visit: { az: 0.1, el: 0.13, dist: 8.5 },
  });

  // ================================================================= B3 · narrow building (shutter, ghost sign side)
  B.add('plasterB3', mat.plasterB3, boxGeo(3.4, 6.6 - SW, 5.8, -7.9, SW, -0.7), COL.ROOF);
  B.add('roof', mat.roof, boxGeo(3.4, 0.2, 5.8, -7.9, 6.6, -0.7), COL.ROOF);
  for (const g of [
    boxGeo(3.4, 0.4, 0.18, -7.9, 6.8, 2.11), boxGeo(0.18, 0.4, 5.8, -9.51, 6.8, -0.7), boxGeo(3.4, 0.4, 0.18, -7.9, 6.8, -3.51),
  ]) B.add('parapet', mat.parapet, g, COL.ROOF);
  const shutterMat = M.std(0x6d7178, 0.45, 0.6);
  shutterMat.colorNode = mix(color(0x4d5158), color(0x7a7f87), smoothstep(0.3, 0.7, fract(positionWorld.y.mul(9.0))));
  const shutter = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.45), shutterMat);
  shutter.position.set(-7.95, SW + 1.225, 2.22);
  root.add(shutter);
  B.add('trim', mat.trim, boxGeo(2.7, 0.25, 0.3, -7.95, SW + 2.45, 2.2));
  // lit doorway
  const doorLamp = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), M.glow(0xfff0c8, 5.0, on.city));
  doorLamp.position.set(-9.25, 2.75, 2.35);
  root.add(doorLamp);

  // ================================================================= B4 · arcade
  B.add('arcadeWall', mat.arcadeWall, boxGeo(4.6, 0.25, 5.0, 1.9, 4.6, -6.1), COL.ROOF);
  B.add('roof', mat.roof, boxGeo(4.6, 0.12, 5.0, 1.9, 4.85, -6.1), COL.ROOF);
  B.add('arcadeWall', mat.arcadeWall, boxGeo(0.25, 4.45, 0.45, 4.07, SW, -3.85), COL.ROOF);
  B.add('arcadeWall', mat.arcadeWall, boxGeo(0.25, 4.45, 0.45, 4.07, SW, -8.37), COL.ROOF);
  B.add('arcadeWall', mat.arcadeWall, boxGeo(0.25, 1.6, 5.0, 4.07, 3.0, -6.1), COL.ROOF);
  B.add('arcadeWall', mat.arcadeWall, boxGeo(0.25, 0.25, 5.0, 4.07, SW, -6.1), COL.ROOF);
  B.add('arcadeWall', mat.arcadeWall, boxGeo(4.6, 4.45, 0.25, 1.9, SW, -8.47), COL.ROOF);
  for (const g of [boxGeo(4.6, 0.35, 0.16, 1.9, 4.95, -8.52), boxGeo(0.16, 0.35, 5.0, 4.12, 4.95, -6.1)]) B.add('parapet', mat.parapet, g, COL.ROOF);
  const arcGlass = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 2.55), mat.glassStore);
  arcGlass.position.set(4.16, 0.4 + 1.275, -6.1);
  arcGlass.rotation.y = Math.PI / 2;
  root.add(arcGlass);
  const arcRoom = new THREE.Mesh(new THREE.BoxGeometry(4.3, 4.4, 4.7), M.interiorMaterial(0x241a3a, on.arcade, 0x1a0c33));
  arcRoom.position.set(1.85, SW + 2.25, -6.1);
  root.add(arcRoom);
  const carpet = new THREE.MeshStandardNodeMaterial({ roughness: 0.9 });
  {
    const q = positionWorld.xz.mul(3.0);
    const cell = floor(q);
    const h = M.hash21(cell);
    const f = fract(q).sub(0.5);
    const blob = smoothstep(0.18, 0.12, length(f.add(vec2(h.sub(0.5), M.hash21(cell.add(4.0)).sub(0.5)).mul(0.4))));
    const neon = select(h.lessThan(0.33), color(0xff3fa4), select(h.lessThan(0.66), color(0x46e0d3), color(0xf2b134)));
    carpet.colorNode = mix(color(0x120a1e), neon.mul(0.5), blob);
    carpet.emissiveNode = neon.mul(blob).mul(0.35).mul(on.arcade);
  }
  B.add('carpet', carpet, boxGeo(4.3, 0.02, 4.7, 1.85, SW + 0.05, -6.1), null, false);
  // ceiling light strips
  for (const z of [-4.6, -6.1, -7.6]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.05, 0.08), M.glow(z === -6.1 ? 0x46e0d3 : 0xff3fa4, 6.0, on.arcade));
    strip.position.set(1.8, 4.45, z);
    root.add(strip);
  }
  // cabinets
  const cabinets = [
    { z: -4.75, slug: 'sugar-spire', title: 'SUGAR', accent: '#f0b27a', portrait: true },
    { z: -6.15, slug: 'orbital-visualizer', title: 'ORBITAL', accent: '#5fd4d0', portrait: false },
    { z: -7.55, slug: null, title: 'INSERT', accent: '#ff3fa4', portrait: false },
  ];
  const cabBody = [M.std(0x2b1640, 0.5, 0.2), M.std(0x0f2a30, 0.5, 0.2), M.std(0x301018, 0.5, 0.2)];
  cabinets.forEach((cb, i) => {
    const x = 3.05;
    B.add(`cab${i}`, cabBody[i], boxGeo(0.85, 1.2, 0.86, x, SW, cb.z));
    B.add(`cab${i}`, cabBody[i], boxGeo(0.55, 1.05, 0.86, x - 0.15, SW + 1.2, cb.z));
    B.add('black', mat.black, boxGeo(0.4, 0.1, 0.86, x + 0.3, SW + 1.1, cb.z));
    // joystick + buttons
    B.add('metalDark', mat.metalDark, cylGeo(0.015, 0.015, 0.12, x + 0.32, SW + 1.2, cb.z - 0.15, 6), null, false);
    B.add('coral', mat.coral, new THREE.SphereGeometry(0.035, 8, 6).translate(x + 0.32, SW + 1.33, cb.z - 0.15), null, false);
    for (let b = 0; b < 3; b++) B.add(`btn${b}`, M.std([0xff3fa4, 0x46e0d3, 0xf2b134][b], 0.4), cylGeo(0.025, 0.025, 0.02, x + 0.32, SW + 1.2, cb.z + 0.02 + b * 0.09, 8), null, false);
    // marquee
    const mq = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.21), (() => {
      const m = new THREE.MeshBasicNodeMaterial();
      m.colorNode = texture(TX.marqueeTexture(cb.title, cb.accent), uv()).rgb.mul(on.arcade.mul(2.2).add(0.05));
      return m;
    })());
    mq.position.set(x + 0.13, SW + 2.13, cb.z);
    mq.rotation.y = Math.PI / 2;
    root.add(mq);
    const screenPos = new THREE.Vector3(x + 0.14, SW + 1.66, cb.z);
    if (cb.slug) {
      const p = projects.find((pp) => pp.slug === cb.slug);
      makeScreen(world, {
        id: `arcade-${cb.slug}`, slug: cb.slug, tex: imgTex[cb.slug], w: cb.portrait ? 0.5 : 0.66, h: cb.portrait ? 0.66 : 0.5, group: on.arcade,
        pos: screenPos, ry: Math.PI / 2, rx: -14 * D2R, frame: null, where: `Arcade · cabinet ${i + 1}`, curvature: 0.26, scan: 200,
        visit: { az: Math.PI / 2, el: 0.12, dist: 7.5 },
      });
    } else {
      const att = attractScreen(on.arcade);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.5), att);
      m.position.copy(screenPos);
      m.rotation.set(0, Math.PI / 2, 0);
      m.rotateX(-14 * D2R);
      root.add(m);
      addClickable(world, m, { id: 'cabinet-3', kind: 'jingle', title: 'Insert coin', meta: 'High score: CZ · 999 999', ch: 'P1' }, [0.8, 0.7, 0.3]);
    }
  });
  // ARCADE sign
  const arcNeonTex = TX.neonTexture([{ text: 'ARCADE', font: 'Monoton, Impact, sans-serif', size: 150, y: 0.53 }], 1024, 220);
  const arcNeon = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 0.84), M.neonMaterial(arcNeonTex, 0x46e0d3, 5.5, on.arcade, 5));
  arcNeon.position.set(4.215, 3.82, -6.1);
  arcNeon.rotation.y = Math.PI / 2;
  root.add(arcNeon);
  const arcNeon2Tex = TX.neonTexture([{ text: '★ 24H ★', font: 'Bungee, Impact, sans-serif', size: 110, y: 0.55 }], 512, 160);
  const arcNeon2 = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.44), M.neonMaterial(arcNeon2Tex, 0xff3fa4, 5.0, on.arcade, 6));
  arcNeon2.position.set(4.215, 3.2, -6.1);
  arcNeon2.rotation.y = Math.PI / 2;
  root.add(arcNeon2);
  // arcade back door + bulb in the alley
  B.add('metalDark', mat.metalDark, boxGeo(1.0, 2.2, 0.06, 2.6, SW - 0.15, -8.62));
  const backBulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), M.glow(0xfff0c8, 4.0, on.city));
  backBulb.position.set(2.6, 2.5, -8.7);
  root.add(backBulb);

  // ================================================================= B5 · back apartments (fire escape, vending machine)
  B.add('plasterB5', mat.plasterB5, boxGeo(9.2, 8.2 - SW, 5.0, -5.0, SW, -6.1), COL.ROOF);
  B.add('roof', mat.roof, boxGeo(9.2, 0.2, 5.0, -5.0, 8.2, -6.1), COL.ROOF);
  for (const g of [
    boxGeo(9.2, 0.42, 0.18, -5.0, 8.4, -8.51), boxGeo(0.18, 0.42, 5.0, -9.51, 8.4, -6.1), boxGeo(0.18, 0.42, 5.0, -0.49, 8.4, -6.1),
  ]) B.add('parapet', mat.parapet, g, COL.ROOF);
  // fire escape on the alley face
  for (const y of [3.35, 6.55]) {
    B.add('metalDark', mat.metalDark, boxGeo(3.6, 0.06, 1.0, -6.2, y, -9.1), COL.METAL);
    B.add('metalDark', mat.metalDark, boxGeo(3.6, 0.04, 0.04, -6.2, y + 0.95, -9.58));
    for (let k = 0; k <= 8; k++) B.add('metalDark', mat.metalDark, boxGeo(0.03, 0.95, 0.03, -8.0 + k * 0.45, y, -9.58));
  }
  {
    const stairs = new THREE.BoxGeometry(0.7, 0.05, 4.4);
    stairs.rotateX(Math.atan2(3.2, 3.2));
    stairs.rotateY(Math.PI / 2);
    stairs.translate(-6.4, 3.4 + 1.6, -9.3);
    B.add('metalDark', mat.metalDark, stairs);
    B.add('metalDark', mat.metalDark, boxGeo(0.05, 3.2, 0.05, -4.7, 0.2, -9.55));
    B.add('metalDark', mat.metalDark, boxGeo(0.05, 3.2, 0.05, -4.3, 0.2, -9.55));
    for (let k = 0; k < 10; k++) B.add('metalDark', mat.metalDark, boxGeo(0.45, 0.03, 0.03, -4.5, 0.4 + k * 0.3, -9.55));
  }
  // pipes
  for (const x of [-1.2, -1.45]) B.add('metalLight', mat.metalLight, cylGeo(0.06, 0.06, 8.0, x, 0.0, -8.7, 8));
  // AC units on walls & roofs
  for (const [x, y, z] of [[-2.2, 4.4, -8.75], [-7.6, 7.4, -8.75], [-3.0, 5.2, 2.35]]) {
    B.add('metalLight', mat.metalLight, boxGeo(0.8, 0.55, 0.45, x, y, z), COL.METAL);
  }
  for (const [x, z] of [[1.0, -7.2], [2.9, -5.0], [-7.0, -5.0], [-3.4, -7.4], [0.6, 0.4]]) {
    const y = x > -0.4 && z > -3.6 ? 6.6 : (x > -0.4 ? 4.97 : 8.4);
    B.add('metalLight', mat.metalLight, boxGeo(0.95, 0.6, 0.75, x, y, z), COL.METAL);
    B.add('metalDark', mat.metalDark, cylGeo(0.28, 0.28, 0.05, x, y + 0.6, z, 16), COL.METAL);
  }
  // water tank on B2
  {
    const tx = -4.2, tz = -1.6, ty = 9.8;
    for (const [dx, dz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) B.add('metalDark', mat.metalDark, boxGeo(0.08, 1.0, 0.08, tx + dx, ty, tz + dz), COL.METAL);
    B.add('tank', mat.woodLight, cylGeo(0.95, 0.95, 1.6, tx, ty + 1.0, tz, 20), COL.ROOF);
    B.add('tank', mat.woodLight, (() => { const g = new THREE.ConeGeometry(1.05, 0.55, 20); g.translate(tx, ty + 2.6 + 0.27, tz); return g; })(), COL.ROOF);
  }
  // antenna on B5
  B.add('metalLight', mat.metalLight, cylGeo(0.03, 0.03, 2.4, -8.4, 8.4, -7.8, 6));
  B.add('metalLight', mat.metalLight, boxGeo(1.2, 0.03, 0.03, -8.4, 10.2, -7.8));
  const antLight = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), (() => {
    const m = new THREE.MeshBasicNodeMaterial();
    m.colorNode = color(0xff2a2a).mul(step(0.5, fract(time.mul(0.6))).mul(6.0).add(0.1)).mul(on.city);
    return m;
  })());
  antLight.position.set(-8.4, 10.85, -7.8);
  root.add(antLight);

  // ghost sign on the west wall of B5
  const ghost = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), new THREE.MeshStandardNodeMaterial({ map: TX.ghostSignTexture(), transparent: true, roughness: 0.9, depthWrite: false }));
  ghost.position.set(-9.625, 5.6, -6.1);
  ghost.rotation.y = -Math.PI / 2;
  root.add(ghost);

  // vending machine (skills) in the alley
  const vend = new THREE.Group();
  const vBody = new THREE.Mesh(new RoundedBoxGeometry(1.05, 1.9, 0.75, 2, 0.05), M.std(0xdfe6ea, 0.4, 0.2));
  vBody.position.y = 0.95;
  const vFaceMat = new THREE.MeshBasicNodeMaterial();
  vFaceMat.colorNode = texture(TX.vendingTexture(skills), uv()).rgb.mul(on.city.mul(1.7).add(0.06));
  const vFace = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.52), vFaceMat);
  vFace.position.set(0, 1.07, -0.38);
  vFace.rotation.y = Math.PI;
  vend.add(vBody, vFace);
  vend.position.set(-6.4, 0.0, -9.05);
  root.add(vend);
  world.collidables.push({ mesh: vBody, matId: COL.METAL });
  const vendInfo = { id: 'vending', kind: 'about', section: 'skills', title: 'Skills', meta: 'Back-alley vending machine — what I bring', ch: 'SKILLS', where: 'Back alley · vending machine' };
  addClickable(world, vend, vendInfo, [1.2, 2.0, 0.9], new THREE.Vector3(0, 0.95, 0));
  world.hotspots.push({ ...vendInfo, target: new THREE.Vector3(-6.4, 1.2, -9.4), normal: new THREE.Vector3(0, 0, -1), size: [1.0, 1.9], mesh: vFace });

  // dumpster + sleeping cat + crates
  B.add('dumpster', M.std(0x2f4a3a, 0.6, 0.3), boxGeo(1.7, 1.05, 0.95, -2.7, 0.0, -9.75), COL.METAL);
  B.add('dumpster', M.std(0x2f4a3a, 0.6, 0.3), (() => { const g = new THREE.BoxGeometry(1.75, 0.08, 1.05); g.rotateX(-0.08); g.translate(-2.7, 1.1, -9.75); return g; })(), COL.METAL);
  const cat = new THREE.Group();
  const catMat = M.std(0x141418, 0.7);
  const catBody = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), catMat);
  catBody.scale.set(1.4, 0.7, 0.9);
  const catHead = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), catMat);
  catHead.position.set(0.28, 0.02, 0.02);
  const earG = new THREE.ConeGeometry(0.05, 0.1, 6);
  const ear1 = new THREE.Mesh(earG, catMat);
  ear1.position.set(0.3, 0.13, 0.06);
  const ear2 = ear1.clone();
  ear2.position.z = -0.04;
  const tail = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 6, 16, Math.PI), catMat);
  tail.rotation.x = Math.PI / 2;
  tail.position.set(-0.08, -0.08, 0.0);
  cat.add(catBody, catHead, ear1, ear2, tail);
  cat.position.set(-2.95, 1.3, -9.7);
  root.add(cat);
  world.animators.push((t) => { catBody.scale.y = 0.7 + Math.sin(t * 1.3) * 0.03; });
  addClickable(world, cat, { id: 'cat', kind: 'cat', title: 'The night manager', meta: 'Do not disturb', ch: '=^.^=' }, [0.8, 0.5, 0.5]);
  for (const [x, z, s] of [[-0.9, -9.9, 0.55], [-0.85, -9.3, 0.45], [-1.0, -9.6, 0.4]]) B.add('crate', mat.woodLight, boxGeo(s, s, s, x, z === -9.6 ? 0.55 : 0, z), COL.ROOF);

  // ================================================================= street furniture
  // streetlight on the corner
  const pole = { x: 5.6, z: 3.8 };
  B.add('pole', mat.metalDark, cylGeo(0.07, 0.11, 6.0, pole.x, SW, pole.z, 10), COL.METAL);
  {
    const arm = new THREE.CylinderGeometry(0.045, 0.045, 2.0, 8);
    arm.rotateZ(Math.PI / 2);
    arm.rotateY(-45 * D2R);
    arm.translate(pole.x + 0.68, 6.05, pole.z + 0.68);
    B.add('pole', mat.metalDark, arm, COL.METAL);
  }
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.16, 0.32), mat.metalDark);
  head.position.set(7.0, 5.98, 5.2);
  head.rotation.y = -45 * D2R;
  const headLens = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.24), M.glow(0xffd29a, 9.0, on.street));
  headLens.rotation.x = Math.PI / 2;
  headLens.rotation.z = 45 * D2R;
  headLens.position.set(7.0, 5.895, 5.2);
  root.add(head, headLens);
  // light cone
  const coneGeo = new THREE.ConeGeometry(2.7, 5.85, 40, 1, true);
  coneGeo.translate(0, -5.85 / 2, 0);
  const cone = new THREE.Mesh(coneGeo, M.coneMaterial(0xffb45a, 0.22, on.street));
  cone.position.set(7.0, 5.9, 5.2);
  root.add(cone);
  // traffic signal blinking amber at 2 AM
  B.add('pole', mat.metalDark, boxGeo(0.26, 0.75, 0.24, 6.25, 5.0, 4.45, -45 * D2R), COL.METAL);
  const sig = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), (() => {
    const m = new THREE.MeshBasicNodeMaterial();
    m.colorNode = color(0xffa31a).mul(step(0.5, fract(time.mul(0.75))).mul(7.0).add(0.06)).mul(on.street);
    return m;
  })());
  sig.position.set(6.37, 5.37, 4.57);
  root.add(sig);
  // hydrant, bollards
  B.add('coral', mat.coral, cylGeo(0.14, 0.17, 0.62, 5.5, SW, -1.6, 12), COL.METAL);
  B.add('coral', mat.coral, new THREE.SphereGeometry(0.15, 12, 8).translate(5.5, SW + 0.64, -1.6), COL.METAL);
  for (const [x, z] of [[4.75, 3.95], [5.95, 2.75], [6.0, 1.6]]) B.add('pole', mat.metalDark, cylGeo(0.07, 0.07, 0.6, x, SW, z, 10), COL.METAL);

  // post box (contact)
  const post = new THREE.Group();
  const pMat = M.std(0xd23b33, 0.42, 0.25);
  const pBody = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 1.15, 24), pMat);
  pBody.position.y = 0.58 + SW;
  const pCap = new THREE.Mesh(new THREE.SphereGeometry(0.33, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), pMat);
  pCap.position.y = 1.15 + SW;
  const pSlot = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.05), mat.black);
  pSlot.position.set(0, 0.95 + SW, 0.3);
  const pPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.14), new THREE.MeshBasicNodeMaterial({ map: TX.posterTexture(['POST'], '#f3ede1', '#b9473f') }));
  pPlate.position.set(0, 0.72 + SW, 0.322);
  post.add(pBody, pCap, pSlot, pPlate);
  post.position.set(-7.6, 0, 3.55);
  post.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  root.add(post);
  world.collidables.push({ mesh: pCap, matId: COL.METAL });
  const postInfo = { id: 'post', kind: 'contact', title: 'Contact', meta: 'Post box — write to Cheng', ch: 'POST', where: 'Post box' };
  addClickable(world, post, postInfo, [0.9, 1.6, 0.9], new THREE.Vector3(0, 0.8, 0));
  world.hotspots.push({ ...postInfo, target: new THREE.Vector3(-7.6, 0.9, 3.55), normal: new THREE.Vector3(0, 0, 1), size: [1.6, 1.6], mesh: pBody });

  // tree in a planter
  B.add('planter', mat.parapet, boxGeo(0.9, 0.4, 0.9, -9.4, SW, 3.4), COL.ROOF);
  B.add('trunk', mat.wood, cylGeo(0.06, 0.09, 1.8, -9.4, SW + 0.4, 3.4, 8));
  const foliage = M.std(0x1c3b2b, 0.75);
  for (const [dx, dy, dz, r] of [[0, 2.5, 0, 0.75], [0.45, 2.2, 0.25, 0.5], [-0.4, 2.3, -0.2, 0.55], [0.1, 2.95, -0.1, 0.5]]) {
    const g = new THREE.IcosahedronGeometry(r, 1);
    g.translate(-9.4 + dx, SW + dy, 3.4 + dz);
    B.add('foliage', foliage, g, COL.LEAF);
  }

  // parked car on the east street
  {
    const carG = new THREE.Group();
    const paint = M.std(0x8fb3ad, 0.28, 0.45);
    const body = new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.7, 3.3, 3, 0.18), paint);
    body.position.y = 0.72;
    const cabin = new THREE.Mesh(new RoundedBoxGeometry(1.36, 0.62, 1.85, 3, 0.16), paint);
    cabin.position.set(0, 1.32, -0.2);
    const win = new THREE.Mesh(new RoundedBoxGeometry(1.38, 0.42, 1.7, 2, 0.1), M.std(0x0d1118, 0.08, 0.3));
    win.position.set(0, 1.38, -0.2);
    carG.add(body, cabin, win);
    const wheelG = new THREE.CylinderGeometry(0.3, 0.3, 0.22, 16);
    wheelG.rotateZ(Math.PI / 2);
    for (const [x, z] of [[-0.68, 1.05], [0.68, 1.05], [-0.68, -1.05], [0.68, -1.05]]) {
      const w = new THREE.Mesh(wheelG, mat.black);
      w.position.set(x, 0.3, z);
      carG.add(w);
    }
    const tl = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.1, 0.03), M.glow(0xff2a2a, 2.0, on.city));
    tl.position.set(0, 0.85, 1.66);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.03), M.glow(0xfff2d8, 0.6, on.city));
    hl.position.set(0, 0.8, -1.66);
    carG.add(tl, hl);
    carG.position.set(9.4, 0, -5.2);
    carG.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    root.add(carG);
    world.collidables.push({ mesh: cabin, matId: COL.ROOF }, { mesh: body, matId: COL.ROOF });
  }

  // manhole steam
  root.add(steamPuff(new THREE.Vector3(-5.4, 0.05, 7.6), 60, 1.6, float(1.0)));

  // ================================================================= rooftop billboard (procedural ads)
  const featured = projects.filter((p) => p.featured);
  const bbW = 6.0, bbH = 3.375;
  const bbC = new THREE.Vector3(1.9, 8.75, -0.7);
  const bb = {
    order: featured.map((p) => p.slug),
    index: 0,
    mixU: uniform(0),
    hover: uniform(0),
    tex: {},
    overlay: {},
    uni: {},
  };
  featured.forEach((p) => {
    bb.overlay[p.slug] = TX.billboardOverlay(p, projects.indexOf(p) + 1);
  });
  const first = featured[0], second = featured[1];
  bb.uni = {
    mapA: texture(imgTex[first.slug]), mapB: texture(imgTex[second.slug]),
    overlayA: texture(bb.overlay[first.slug]), overlayB: texture(bb.overlay[second.slug]),
    accentA: uniform(new THREE.Color(first.accent)), accentB: uniform(new THREE.Color(second.accent)),
    accent2A: uniform(new THREE.Color(first.accent2)), accent2B: uniform(new THREE.Color(second.accent2)),
  };
  const bbMat = M.billboardMaterial({
    mapA: bb.uni.mapA, mapB: bb.uni.mapB, overlayA: bb.uni.overlayA, overlayB: bb.uni.overlayB,
    mix: bb.mixU, accentA: bb.uni.accentA, accentB: bb.uni.accentB, accent2A: bb.uni.accent2A, accent2B: bb.uni.accent2B,
    hover: bb.hover, group: on.billboard,
  });
  // keep references to the texture nodes created inside the material so we can swap images
  bb.material = bbMat;
  const bbFront = new THREE.Mesh(new THREE.PlaneGeometry(bbW, bbH), bbMat);
  bbFront.position.copy(bbC);
  bbFront.rotation.y = 45 * D2R;
  const bbBack = new THREE.Mesh(new THREE.PlaneGeometry(bbW, bbH), bbMat);
  bbBack.position.copy(bbC);
  bbBack.rotation.y = 45 * D2R + Math.PI;
  root.add(bbFront, bbBack);
  const n = new THREE.Vector3(Math.SQRT1_2, 0, Math.SQRT1_2);
  bbFront.position.addScaledVector(n, 0.13);
  bbBack.position.addScaledVector(n, -0.13);
  B.add('bbFrame', mat.metalDark, boxGeo(bbW + 0.3, 0.16, 0.36, bbC.x, bbC.y + bbH / 2, bbC.z, 45 * D2R), COL.METAL);
  B.add('bbFrame', mat.metalDark, boxGeo(bbW + 0.3, 0.16, 0.36, bbC.x, bbC.y - bbH / 2 - 0.16, bbC.z, 45 * D2R), COL.METAL);
  {
    const right = new THREE.Vector3(Math.SQRT1_2, 0, -Math.SQRT1_2);
    for (const s of [-1, 1]) {
      const p = bbC.clone().addScaledVector(right, s * (bbW / 2 + 0.08));
      B.add('bbFrame', mat.metalDark, boxGeo(0.16, bbH + 0.32, 0.36, p.x, bbC.y - bbH / 2 - 0.16, p.z, 45 * D2R), COL.METAL);
      const leg = bbC.clone().addScaledVector(right, s * 1.9);
      B.add('bbFrame', mat.metalDark, boxGeo(0.14, bbC.y - bbH / 2 - 6.6, 0.14, leg.x, 6.6, leg.z, 45 * D2R), COL.METAL);
    }
    // catwalk + lamps
    const cw = bbC.clone().addScaledVector(n, 0.55);
    B.add('bbFrame', mat.metalDark, boxGeo(bbW, 0.05, 0.6, cw.x, bbC.y - bbH / 2 - 0.35, cw.z, 45 * D2R), COL.METAL);
    for (const s of [-2, 0, 2]) {
      const lp = cw.clone().addScaledVector(right, s).addScaledVector(n, 0.2);
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.18), M.glow(0xfff2d8, 3.0, on.billboard));
      l.position.set(lp.x, bbC.y - bbH / 2 - 0.25, lp.z);
      l.rotation.y = 45 * D2R;
      root.add(l);
    }
  }
  // chasing marquee bulbs around the frame
  {
    const bulbs = [];
    const right = new THREE.Vector3(Math.SQRT1_2, 0, -Math.SQRT1_2);
    const per = 14;
    const pts = [];
    for (let i = 0; i < per; i++) pts.push([-bbW / 2 + (i / (per - 1)) * bbW, bbH / 2 + 0.2]);
    for (let i = 1; i < 7; i++) pts.push([bbW / 2 + 0.2, bbH / 2 - (i / 7) * bbH]);
    for (let i = 0; i < per; i++) pts.push([bbW / 2 - (i / (per - 1)) * bbW, -bbH / 2 - 0.2]);
    for (let i = 1; i < 7; i++) pts.push([-bbW / 2 - 0.2, -bbH / 2 + (i / 7) * bbH]);
    const bulbMat = new THREE.MeshBasicNodeMaterial();
    const k = fract(float(instanceIndex).div(4.0).sub(time.mul(2.2)));
    bulbMat.colorNode = color(0xffd9a0).mul(step(0.5, k).mul(5.0).add(0.4)).mul(on.billboard);
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 8, 6), bulbMat, pts.length);
    pts.forEach(([u, v], i) => {
      const p = bbC.clone().addScaledVector(right, u).addScaledVector(n, 0.2);
      p.y += v;
      tmp.position.copy(p);
      tmp.rotation.set(0, 0, 0);
      tmp.updateMatrix();
      im.setMatrixAt(i, tmp.matrix);
      bulbs.push(p);
    });
    root.add(im);
  }
  world.billboard = bb;
  const bbInfo = { id: 'billboard', kind: 'billboard', title: 'Billboard', meta: 'Featured work on rotation', ch: 'BB', where: 'Rooftop billboard · featured' };
  addClickable(world, bbFront, bbInfo, [bbW, bbH, 0.4]);
  addClickable(world, bbBack, bbInfo, [bbW, bbH, 0.4]);
  world.hotspots.push({ ...bbInfo, target: bbC.clone(), normal: n.clone(), size: [bbW, bbH], mesh: bbFront });

  // ================================================================= lights
  const L = world.lights;
  L.hemi = new THREE.HemisphereLight(0x22304f, 0x0a0b10, 0.95);
  L.moon = new THREE.DirectionalLight(0x8fb0ff, 1.1);
  L.moon.position.set(-14, 20, -12);
  L.street = new THREE.SpotLight(0xffb45a, 90, 0, 0.6, 0.55, 2);
  L.street.position.set(7.0, 5.9, 5.2);
  L.street.target.position.set(7.5, 0, 5.9);
  L.street.castShadow = quality !== 'low';
  L.street.shadow.mapSize.set(1024, 1024);
  L.street.shadow.bias = -0.0004;
  L.street.shadow.camera.near = 0.5;
  L.street.shadow.camera.far = 14;
  L.cafe = new THREE.PointLight(0xff9a52, 30, 9, 2);
  L.cafe.position.set(2.0, 2.4, -0.6);
  L.cafeSign = new THREE.PointLight(0xff4d4d, 12, 6, 2);
  L.cafeSign.position.set(2.2, 3.3, 3.2);
  L.shop = new THREE.PointLight(0xffb347, 34, 9, 2);
  L.shop.position.set(-3.8, 2.45, 1.6);
  L.arcade = new THREE.PointLight(0xa26bff, 24, 8, 2);
  L.arcade.position.set(2.4, 3.2, -6.0);
  L.arcadeSign = new THREE.PointLight(0x46e0d3, 12, 6, 2);
  L.arcadeSign.position.set(5.2, 3.6, -6.0);
  L.studio = new THREE.PointLight(0xffc27a, 18, 7, 2);
  L.studio.position.set(1.4, 5.5, -1.4);
  L.billboard = new THREE.PointLight(0xff5d5d, 40, 14, 2);
  L.billboard.position.copy(bbC).addScaledVector(n, 2.6);
  L.vending = new THREE.PointLight(0x9ff4ec, 8, 5, 2);
  // museum light: the block is a figurine on a stand
  L.display = new THREE.SpotLight(0xc4d2ff, 700, 0, 0.42, 0.9, 2);
  L.display.position.set(-6, 46, 14);
  L.display.target.position.set(0, 0, -1);
  root.add(L.display.target);
  L.vending.position.set(-6.4, 1.3, -9.9);
  for (const k of Object.keys(L)) root.add(L[k]);
  root.add(L.street.target);
  world.lightBase = Object.fromEntries(Object.entries(L).map(([k, l]) => [k, l.intensity]));
  world.lightGroup = {
    street: 'street', cafe: 'cafe', cafeSign: 'cafe', shop: 'shop', arcade: 'arcade', arcadeSign: 'arcade', studio: 'studio', billboard: 'billboard', vending: 'city', display: 'city',
  };

  // anchors for audio / UI
  world.anchors.arcade = new THREE.Vector3(4.4, 1.6, -6.1);
  world.anchors.cafe = new THREE.Vector3(3.8, 1.5, 1.6);

  B.flush(root, world);
  root.traverse((o) => {
    if (o.isMesh && o.layers.mask === 1) o.layers.set(LAYER.MAIN);
  });

  // dock order: walk around the block
  const order = ['billboard', 'cafe-tv', 'studio-realtime-game-platform', 'studio-operator-portal', 'arcade-sugar-spire', 'arcade-orbital-visualizer', 'vending', 'post', 'shop-tv', 'cafe-sign'];
  world.hotspots.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  return world;

  // ------------------------------------------------------------------ local builders

  function makeScreen(w, o) {
    const hover = uniform(0);
    const tune = uniform(0);
    const m = M.screenMaterial({ map: o.tex, aspect: o.w / o.h, group: o.group, hover, tune, curvature: o.curvature ?? 0.16, scan: o.scan ?? 240, brightness: o.brightness ?? 1.35 });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(o.w, o.h), m);
    screen.position.copy(o.pos);
    screen.rotation.set(0, o.ry, 0);
    if (o.rx) screen.rotateX(o.rx);
    root.add(screen);
    if (o.frame) {
      const fr = new THREE.Mesh(new THREE.BoxGeometry(o.w + 0.08, o.h + 0.08, 0.05), o.frame);
      fr.position.copy(o.pos);
      fr.rotation.copy(screen.rotation);
      fr.translateZ(-0.03);
      root.add(fr);
    }
    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(screen.quaternion);
    const p = projects.find((pp) => pp.slug === o.slug);
    const info = {
      id: o.id, kind: 'project', slug: o.slug, title: p.title, meta: `${p.category} · ${p.year}`, ch: `CH ${String(projects.indexOf(p) + 1).padStart(2, '0')}`, where: o.where,
      accent: p.accent,
    };
    const hs = { ...info, target: o.pos.clone(), normal, size: [o.w, o.h], mesh: screen, hoverU: hover, tuneU: tune, visit: o.visit || null };
    w.hotspots.push(hs);
    addClickable(w, screen, info, [o.w * 1.25, o.h * 1.3, 0.25], null, hover, tune);
    return hs;
  }
}

// ------------------------------------------------------------------ clickables & proxies

function addClickable(world, object, info, size, offset = null, hover = null, tune = null) {
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  const proxy = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), proxyMat);
  object.updateMatrixWorld(true);
  if (object.isGroup || offset) {
    proxy.position.copy(object.position);
    if (offset) proxy.position.add(offset);
    proxy.quaternion.copy(object.quaternion);
  } else {
    proxy.position.copy(object.position);
    proxy.quaternion.copy(object.quaternion);
  }
  proxy.layers.set(LAYER.PROXY);
  proxy.userData.info = info;
  proxy.userData.object = object;
  proxy.userData.hover = hover;
  proxy.userData.tune = tune;
  world.root.add(proxy);
  world.clickables.push(proxy);
}

// ------------------------------------------------------------------ props

function monster({ body, belly, horn, scale = 1, sleepy = 0.6, fangs = false }) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardNodeMaterial({ color: body, roughness: 0.65 });
  bodyMat.emissiveNode = uniform(new THREE.Color(body)).mul(0.16).mul(M.U.on.shop);
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 18), bodyMat);
  b.scale.set(1.05, 1.0, 0.9);
  b.position.y = 0.32;
  g.add(b);
  const bellyM = M.std(belly, 0.7);
  const bl = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 12), bellyM);
  bl.scale.set(1, 0.85, 0.5);
  bl.position.set(0, 0.25, 0.25);
  g.add(bl);
  const hornM = M.std(horn, 0.5);
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 10), hornM);
    h.position.set(s * 0.22, 0.7, 0.02);
    h.rotation.z = -s * 0.35;
    g.add(h);
  }
  const white = M.std(0xf4efe6, 0.3);
  const dark = M.std(0x111014, 0.3);
  const lids = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), white);
    e.position.set(s * 0.14, 0.42, 0.33);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), dark);
    p.position.set(s * 0.14, 0.41, 0.4);
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.092, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), bodyMat);
    lid.position.set(s * 0.14, 0.42, 0.335);
    lid.rotation.x = 0.25;
    lid.scale.y = sleepy;
    lids.push(lid);
    g.add(e, p, lid);
  }
  if (fangs) {
    for (const s of [-1, 1]) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.07, 6), white);
      f.position.set(s * 0.07, 0.24, 0.39);
      f.rotation.x = Math.PI;
      g.add(f);
    }
  }
  // paws on the counter
  for (const s of [-1, 1]) {
    const pw = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), bodyMat);
    pw.position.set(s * 0.25, 0.06, 0.42);
    pw.scale.set(1.2, 0.7, 1.2);
    g.add(pw);
  }
  g.scale.setScalar(scale);
  g.userData = { body: b, base: 1.0, lids, sleepy, react: 0 };
  return g;
}

// Camera-facing puffs, fully procedural from the instance index (no per-instance matrices).
function steamPuff(origin, count, height, group) {
  const geo = new THREE.PlaneGeometry(0.22, 0.22);
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const o = uniform(origin.clone());
  const h = uniform(height);
  const id = float(instanceIndex);
  const seed = M.hash11(id.add(o.x.mul(3.1)).add(o.z.mul(1.7)));
  const seed2 = M.hash11(id.mul(1.73).add(5.3));
  const life = fract(time.mul(0.22).add(seed));
  const base = vec3(o.x.add(seed.sub(0.5).mul(0.25)), o.y, o.z.add(seed2.sub(0.5).mul(0.25)));
  const wob = vec3(sin(time.mul(1.3).add(seed.mul(20.0))).mul(0.12).mul(life), life.mul(h), cos(time.mul(1.1).add(seed.mul(13.0))).mul(0.12).mul(life));
  const sizeK = life.mul(1.6).add(0.4);
  const right = vec3(cameraViewMatrix[0].x, cameraViewMatrix[1].x, cameraViewMatrix[2].x);
  const up = vec3(cameraViewMatrix[0].y, cameraViewMatrix[1].y, cameraViewMatrix[2].y);
  m.positionNode = base.add(wob).add(right.mul(positionGeometry.x.mul(sizeK))).add(up.mul(positionGeometry.y.mul(sizeK)));
  const r = length(uv().sub(0.5)).mul(2.0);
  const a = smoothstep(1.0, 0.0, r).mul(smoothstep(0.0, 0.15, life)).mul(smoothstep(1.0, 0.55, life)).mul(0.11);
  m.colorNode = vec4(vec3(0.85, 0.88, 0.95).mul(a).mul(float(0.4).add(group.mul(0.6))).mul(mix(1.0, 0.6, M.U.dawn)), a);
  const mesh = new THREE.Mesh(geo, m);
  mesh.count = count;
  mesh.frustumCulled = false;
  return mesh;
}

function codeScreenMaterial(group) {
  const m = new THREE.MeshBasicNodeMaterial();
  const st = uv();
  const row = floor(st.y.mul(22.0));
  const scroll = floor(time.mul(1.6));
  const len = M.hash21(vec2(row.sub(scroll), 1.0)).mul(0.7).add(0.1);
  const indent = floor(M.hash21(vec2(row.sub(scroll), 7.0)).mul(4.0)).mul(0.05);
  const x = st.x.sub(0.06).sub(indent);
  const on = step(0.0, x).mul(step(x, len)).mul(step(0.25, fract(st.y.mul(22.0)))).mul(step(fract(st.y.mul(22.0)), 0.75));
  const tok = M.hash21(vec2(floor(x.mul(14.0)), row.sub(scroll)));
  const c = select(tok.lessThan(0.3), color(0xff5d5d), select(tok.lessThan(0.55), color(0x46e0d3), select(tok.lessThan(0.7), color(0xf2b134), color(0xd8d2c4))));
  const cursor = step(0.5, fract(time.mul(1.2))).mul(step(abs(st.y.sub(0.1)), 0.02)).mul(step(abs(st.x.sub(0.5)), 0.01));
  m.colorNode = color(0x0b0e16).add(c.mul(on).mul(0.9)).add(vec3(cursor)).mul(group.mul(1.3).add(0.03));
  return m;
}

function attractScreen(group) {
  const m = new THREE.MeshBasicNodeMaterial();
  const st = uv();
  const t = time;
  const stars = step(0.985, M.hash21(floor(st.mul(vec2(64.0, 48.0)).add(vec2(0.0, floor(t.mul(12.0)))))));
  const blink = step(0.5, fract(t.mul(0.8)));
  const band = step(abs(st.y.sub(0.35)), 0.06).mul(step(abs(st.x.sub(0.5)), 0.3)).mul(blink);
  const logo = smoothstep(0.2, 0.18, length(st.sub(vec2(0.5, 0.64)).mul(vec2(1.0, 1.5)))).mul(sin(t.mul(3.0)).mul(0.3).add(0.7));
  const c = color(0x0a0612).add(vec3(stars)).add(color(0xff3fa4).mul(logo)).add(color(0xf2b134).mul(band));
  m.colorNode = c.mul(group.mul(1.4).add(0.03));
  return m;
}
