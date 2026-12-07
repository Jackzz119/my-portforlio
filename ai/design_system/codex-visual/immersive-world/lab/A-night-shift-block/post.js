// Post: bloom on the neon, tilt-shift depth of field (the "figurine" look), CRT-in transition,
// vignette and film grain. Built with three.js' RenderPipeline (r187) and TSL display nodes.

import * as THREE from 'three/webgpu';
import {
  pass, uniform, float, vec2, vec3, vec4, screenUV, smoothstep, mix, abs, length, clamp, max, sin, time, fract, dot, renderOutput, floor, step,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { hashBlur } from 'three/addons/tsl/display/hashBlur.js';

export function createPost(renderer, scene, camera) {
  const pipeline = new THREE.RenderPipeline(renderer);
  pipeline.outputColorTransform = false;

  const scenePass = pass(scene, camera);
  const col = scenePass.getTextureNode('output');
  const viewZ = scenePass.getViewZNode();
  const linearDepth = scenePass.getLinearDepthNode();

  const u = {
    focus: uniform(40),      // focus distance (world units along the view axis)
    range: uniform(7),       // in-focus half range
    blur: uniform(1),        // 0 disables the tilt-shift
    crt: uniform(0),         // 0..1 CRT scanline / chroma during the screen transition
    dim: uniform(0),         // darkens the world behind open cards
    grain: uniform(0.03),
    vignette: uniform(1),
  };

  const bloomPass = bloom(col, 0.85, 0.5, 0.82);

  const build = (quality) => {
    // tilt-shift: depth difference from the focus plane, plus a soft band at the top & bottom of frame
    const depth = viewZ.negate();
    const dof = smoothstep(u.range, u.range.mul(2.8), abs(depth.sub(u.focus)));
    const band = smoothstep(0.3, 0.52, abs(screenUV.y.sub(0.52)));
    // the void behind the plinth is a flat gradient: never blur it, or the rain falling past it vanishes
    const background = step(0.995, linearDepth);
    const amount = max(dof, band.mul(0.8)).mul(u.blur).mul(background.oneMinus());

    let base;
    if (quality === 'low') {
      base = col;
    } else {
      base = hashBlur(col, amount.mul(0.011), { repeats: float(18) });
    }

    // CRT transition: scanlines + RGB split, strongest at the edges
    const c = screenUV.sub(0.5);
    const edge = dot(c, c);
    const split = c.mul(edge.mul(0.05).mul(u.crt));
    const rgb = vec3(
      col.sample(screenUV.add(split)).r,
      base.g,
      col.sample(screenUV.sub(split)).b,
    );
    const crtMix = smoothstep(0.0, 0.3, u.crt);
    const merged = mix(base.rgb, rgb, crtMix);
    const scan = sin(screenUV.y.mul(900.0)).mul(0.5).add(0.5);
    const scanned = merged.mul(mix(1.0, scan.mul(0.55).add(0.45), u.crt.mul(0.85)));

    let out = scanned.add(bloomPass.rgb);
    // vignette + dim
    const vig = smoothstep(0.95, 0.25, length(c.mul(vec2(1.15, 1.0))).mul(1.18));
    out = out.mul(mix(1.0, vig, u.vignette.mul(0.85)));
    out = out.mul(float(1.0).sub(u.dim.mul(0.65)));
    // grain (in display space feels nicer, but keep it simple: linear, tiny)
    const g = fract(sin(dot(screenUV.mul(vec2(1280.0, 720.0)).add(floor(time.mul(24.0)).mul(37.0)), vec2(12.9898, 78.233))).mul(43758.5453));
    out = out.add(g.sub(0.5).mul(u.grain));
    pipeline.outputNode = renderOutput(vec4(out, 1.0));
    pipeline.needsUpdate = true;
  };

  return {
    pipeline,
    u,
    bloom: bloomPass,
    setQuality(q) { build(q); },
    render() { pipeline.render(); },
  };
}
