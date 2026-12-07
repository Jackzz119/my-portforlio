// Living paintings. Each frame is a true window into its own small world: the world is
// rendered every frame into a RenderTarget through an off-axis camera placed where the
// visitor's eye is (Kooima's generalized perspective), so moving past a painting gives
// real parallax. The nearest / visible N paintings stay live; the rest keep their last frame.
import * as THREE from 'three/webgpu';
import { texture, uv, uniform, vec2, vec3, float, color, time, sin, length, smoothstep, exp, min, mix, normalize } from 'three/tsl';
import { buildMiniWorld } from './miniworlds.js';

const one = float(1);

export function createPortals({ renderer, scene, frames, quality }) {
  const cs = renderer.coordinateSystem;
  const list = frames.map((f, i) => {
    const [rw, rh] = quality.portalRes;
    const rt = new THREE.RenderTarget(rw, rh, { type: THREE.HalfFloatType, samples: quality.portalSamples });
    rt.texture.generateMipmaps = false;
    const world = buildMiniWorld(f.st.project, f.w, f.h);
    const cam = new THREE.PerspectiveCamera();
    cam.coordinateSystem = cs; // keep the renderer from overwriting our projection
    const uNear = uniform(0), uEnter = uniform(0);
    const mat = new THREE.MeshBasicNodeMaterial();
    {
      const u0 = uv();
      const c = u0.sub(0.5);
      const d = length(c.mul(vec2(f.w / f.h, 1)));
      const ripple = sin(d.mul(48.0).sub(time.mul(4.0))).mul(0.004).mul(uNear.mul(0.7).add(uEnter.mul(2.5)));
      // three keeps render targets top-down on both backends (screen-space convention);
      // a mesh UV is bottom-up, so flip V when sampling the painting
      const su = u0.add(normalize(c.add(1e-4)).mul(ripple));
      const img = texture(rt.texture, vec2(su.x, one.sub(su.y))).rgb;
      const edge = min(min(u0.x, one.sub(u0.x)).mul(f.w), min(u0.y, one.sub(u0.y)).mul(f.h));
      const glow = exp(edge.mul(-8.0)).mul(uNear.mul(0.7).add(0.22));
      const lit = img.add(color(f.st.accent).mul(glow));
      mat.colorNode = mix(lit, vec3(1.0, 0.95, 0.97).mul(2.2), smoothstep(0.3, 1.0, uEnter));
    }
    mat.fog = false;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(f.w, f.h), mat);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(f.matrix);
    mesh.userData = { type: 'project', slug: f.st.slug };
    scene.add(mesh);
    mesh.updateMatrixWorld(true);
    return {
      f, st: f.st, rt, world, cam, mesh, uNear, uEnter,
      inv: f.matrix.clone().invert(),
      center: new THREE.Vector3().setFromMatrixPosition(f.matrix),
      normal: new THREE.Vector3(0, 0, 1).transformDirection(f.matrix),
      rendered: 0,
    };
  });

  const e = new THREE.Vector3(), toCam = new THREE.Vector3(), pm = new THREE.Matrix4();
  const frustum = new THREE.Frustum(), sphere = new THREE.Sphere();

  // off-axis frustum through the painting's four corners, seen from the eye
  function aim(p, eyeWorld) {
    e.copy(eyeWorld).applyMatrix4(p.inv);
    const ez = Math.max(e.z, 0.08), n = 0.05, far = 250, hw = p.f.w / 2, hh = p.f.h / 2, k = n / ez;
    p.cam.position.set(e.x, e.y, ez);
    p.cam.quaternion.identity();
    p.cam.updateMatrixWorld(true);
    p.cam.projectionMatrix.makePerspective((-hw - e.x) * k, (hw - e.x) * k, (hh - e.y) * k, (-hh - e.y) * k, n, far, cs);
    p.cam.projectionMatrixInverse.copy(p.cam.projectionMatrix).invert();
  }
  function draw(p, eyeWorld, t, dt) {
    aim(p, eyeWorld);
    p.world.update(t, dt);
    renderer.setRenderTarget(p.rt);
    renderer.render(p.world.scene, p.cam);
    p.rendered++;
  }

  let maxLive = quality.livePortals;
  const api = {
    list, meshes: list.map((p) => p.mesh), live: 0,
    setQuality(q) {
      maxLive = q.livePortals;
      for (const p of list) p.rt.setSize(q.portalRes[0], q.portalRes[1]);
    },
    async compile() {
      for (const p of list) {
        aim(p, new THREE.Vector3(...p.center.toArray()).addScaledVector(p.normal, 4));
        await renderer.compileAsync(p.world.scene, p.cam);
      }
    },
    // paint every world once so frozen ones never show black
    primeAll(t = 0) {
      const eye = new THREE.Vector3();
      for (const p of list) { eye.copy(p.center).addScaledVector(p.normal, 4.3).y -= 0.6; draw(p, eye, t, 0); }
      renderer.setRenderTarget(null);
    },
    update(camera, t, dt) {
      pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(pm, cs);
      const scored = [];
      for (const p of list) {
        const d = camera.position.distanceTo(p.center);
        const facing = toCam.subVectors(camera.position, p.center).dot(p.normal) > 0;
        sphere.set(p.center, 2.2);
        const vis = facing && d < 70 && frustum.intersectsSphere(sphere);
        p.uNear.value = Math.min(1, Math.max(0, (7.5 - d) / 5));
        scored.push([vis ? d : 1000 + d, p]);
      }
      scored.sort((a, b) => a[0] - b[0]);
      const n = Math.max(2, maxLive);
      for (let i = 0; i < n; i++) draw(scored[i][1], camera.position, t, dt);
      renderer.setRenderTarget(null);
      api.live = n;
      return n;
    },
    bySlug: (slug) => list.find((p) => p.st.slug === slug),
  };
  return api;
}
