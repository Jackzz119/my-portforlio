/**
 * HeroCinemaScene — the scroll-scrubbed opening film.
 *
 * Beats (progress p ∈ [0,1], see ai/features/hero-scroll-cinema/README.md):
 *   0.00–0.12  dark stage, a cartridge hovers in a beam of light
 *   0.12–0.32  dolly in, the tape slides into the console slot (click shake)
 *   0.32–0.55  power-on: LEDs flip green, four modules pop out and line up
 *   0.55–0.82  each module's screen fades in with a shipped project's key art
 *   0.82–1.00  pull back, the world settles, page scrolls on to the work list
 *
 * Everything is a pure function of the damped progress — scrolling up rewinds.
 */
import { Suspense, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { RoundedBox, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { clamp01, easeInOut, easeOut, seg, smooth, track, trackV3 } from "./cinema/tracks";

const MODULE_ART = [
  { src: "/assets/sugar-spire.jpg", accent: "#f0b27a" },
  { src: "/assets/night-shift.jpg", accent: "#f2b134" },
  { src: "/assets/platform-realtime.jpg", accent: "#ff6363" },
  { src: "/assets/portal-console.jpg", accent: "#59d499" },
];

/* Module resting grid: 2×2 hovering in front of the chassis */
const MODULE_GRID: [number, number, number][] = [
  [-0.92, 2.42, 2.1],
  [0.92, 2.42, 2.1],
  [-0.92, 1.28, 2.1],
  [0.92, 1.28, 2.1],
];

const CAM_POS = [
  { at: 0.0, v: [0, 3.1, 8.4] as [number, number, number] },
  { at: 0.12, v: [0, 2.9, 8.2] as [number, number, number] },
  { at: 0.3, v: [0, 1.5, 6.0] as [number, number, number], ease: easeInOut },
  { at: 0.55, v: [0, 1.2, 6.9] as [number, number, number] },
  { at: 0.82, v: [3.4, 1.7, 6.3] as [number, number, number], ease: easeInOut },
  { at: 1.0, v: [0, 1.6, 11.2] as [number, number, number], ease: easeInOut },
];

const CAM_LOOK = [
  { at: 0.0, v: [0, 2.7, 0] as [number, number, number] },
  { at: 0.12, v: [0, 2.5, 0] as [number, number, number] },
  { at: 0.3, v: [0, 1.1, 0] as [number, number, number], ease: easeInOut },
  { at: 0.55, v: [0, 1.3, 0] as [number, number, number] },
  { at: 0.82, v: [0, 1.5, 0] as [number, number, number] },
  { at: 1.0, v: [0, 1.2, 0] as [number, number, number] },
];

const TAPE_Y = [
  { at: 0.0, v: 3.35 },
  { at: 0.13, v: 3.25 },
  { at: 0.3, v: 1.18, ease: easeInOut }, // swallowed by the slot
  { at: 1.0, v: 1.18 },
];

interface SceneProps {
  /** raw scroll progress 0..1 — damped inside the render loop */
  progress: number;
  isMobile: boolean;
}

/* ------------------------------------------------------------------ */

function Tape({ getP }: { getP: () => number }) {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const grp = g.current;
    if (!grp) return;
    const p = getP();
    const t = clock.getElapsedTime();
    const inserted = seg(p, 0.29, 0.31);
    // hovering bob fades out as the tape docks
    const bob = Math.sin(t * 1.4) * 0.07 * (1 - inserted);
    grp.position.set(0, track(TAPE_Y, p) + bob, 0);
    grp.rotation.z = (1 - smooth(seg(p, 0.12, 0.3))) * Math.sin(t * 0.9) * 0.05;
  });
  return (
    <group ref={g}>
      <RoundedBox args={[1.7, 1.05, 0.26]} radius={0.05} smoothness={4}>
        <meshStandardMaterial color="#2b2a26" roughness={0.5} metalness={0.35} />
      </RoundedBox>
      {/* label stripe */}
      <mesh position={[0, 0.12, 0.135]}>
        <boxGeometry args={[1.4, 0.5, 0.012]} />
        <meshStandardMaterial color="#f0b27a" roughness={0.7} emissive="#e8907c" emissiveIntensity={0.38} />
      </mesh>
      <mesh position={[0, -0.34, 0.135]}>
        <boxGeometry args={[0.9, 0.1, 0.012]} />
        <meshStandardMaterial color="#101010" roughness={0.9} />
      </mesh>
    </group>
  );
}

function Chassis({ getP }: { getP: () => number }) {
  const ledRefs = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const glowRef = useRef<THREE.PointLight>(null);
  const beamRef = useRef<THREE.PointLight>(null);

  useFrame(() => {
    const p = getP();
    // LEDs flip red → green, staggered right after the click
    ledRefs.current.forEach((mat, i) => {
      if (!mat) return;
      const on = seg(p, 0.335 + i * 0.02, 0.36 + i * 0.02);
      mat.color.lerpColors(new THREE.Color("#5a2020"), new THREE.Color("#59d499"), on);
    });
    if (glowRef.current) glowRef.current.intensity = track([{ at: 0, v: 0.4 }, { at: 0.36, v: 0.4 }, { at: 0.55, v: 3.4 }, { at: 1, v: 3.4 }], p);
    // the beam that spotlights the hovering tape fades once power is on
    if (beamRef.current) beamRef.current.intensity = track([{ at: 0, v: 30 }, { at: 0.3, v: 30 }, { at: 0.42, v: 9 }, { at: 1, v: 9 }], p);
  });

  return (
    <group>
      <RoundedBox args={[4.6, 2.6, 1.5]} radius={0.1} smoothness={4} position={[0, 0, 0]}>
        <meshStandardMaterial color="#28261f" roughness={0.42} metalness={0.6} />
      </RoundedBox>
      {/* slot on top */}
      <mesh position={[0, 1.31, 0]}>
        <boxGeometry args={[2.0, 0.1, 0.62]} />
        <meshStandardMaterial color="#050505" roughness={0.9} />
      </mesh>
      {/* LED row on the front face */}
      {MODULE_ART.map((m, i) => (
        <mesh key={m.accent} position={[-1.5 + i * 1.0, 0.95, 0.76]}>
          <sphereGeometry args={[0.045, 12, 12]} />
          <meshBasicMaterial ref={(el) => (ledRefs.current[i] = el)} color="#5a2020" />
        </mesh>
      ))}
      {/* vent lines */}
      {[-0.4, -0.15, 0.1].map((y) => (
        <mesh key={y} position={[0, y - 0.45, 0.76]}>
          <boxGeometry args={[3.4, 0.045, 0.012]} />
          <meshStandardMaterial color="#0b0b0a" roughness={0.95} />
        </mesh>
      ))}
      <pointLight ref={glowRef} position={[0, -1.8, 1.4]} color="#ff6363" distance={7} intensity={0.4} />
      {/* the beam over the hovering tape — a front-top point light, no target wiring needed */}
      <pointLight ref={beamRef} position={[0, 4.8, 3.2]} color="#ffe8d0" distance={11} decay={1.6} intensity={30} />
    </group>
  );
}

function CinemaModule({
  index,
  texture,
  getP,
}: {
  index: number;
  texture: THREE.Texture;
  getP: () => number;
}) {
  const g = useRef<THREE.Group>(null);
  const screen = useRef<THREE.MeshBasicMaterial>(null);
  const home = MODULE_GRID[index];

  useFrame(({ clock }) => {
    const grp = g.current;
    if (!grp) return;
    const p = getP();
    const t = clock.getElapsedTime();
    // pop out of the chassis, staggered
    const pop = easeOut(seg(p, 0.38 + index * 0.035, 0.52 + index * 0.035));
    const idle = Math.sin(t * 0.9 + index * 1.8) * 0.035 * pop;
    grp.position.set(
      THREE.MathUtils.lerp(home[0] * 0.3, home[0], pop),
      THREE.MathUtils.lerp(0.2, home[1], pop) + idle,
      THREE.MathUtils.lerp(0.4, home[2], pop),
    );
    grp.scale.setScalar(Math.max(0.001, pop));
    grp.rotation.y = Math.sin(t * 0.5 + index) * 0.04 * pop;
    // screen fades in during beat 3
    if (screen.current) screen.current.opacity = smooth(seg(p, 0.57 + index * 0.05, 0.65 + index * 0.05));
  });

  return (
    <group ref={g}>
      <RoundedBox args={[1.55, 0.98, 0.3]} radius={0.05} smoothness={4}>
        <meshStandardMaterial color="#22211f" roughness={0.45} metalness={0.5} emissive={MODULE_ART[index].accent} emissiveIntensity={0.06} />
      </RoundedBox>
      {/* the screen — key art of a shipped project */}
      <mesh position={[0, 0.02, 0.157]}>
        <planeGeometry args={[1.36, 0.765]} />
        <meshBasicMaterial ref={screen} map={texture} transparent opacity={0} toneMapped={false} />
      </mesh>
      {/* grip slot */}
      <mesh position={[0, -0.4, 0.15]}>
        <boxGeometry args={[0.6, 0.04, 0.02]} />
        <meshStandardMaterial color="#0c0c0c" roughness={0.9} />
      </mesh>
    </group>
  );
}

function Dust({ getP, count }: { getP: () => number; count: number }) {
  const pts = useRef<THREE.Points>(null);
  const mat = useRef<THREE.PointsMaterial>(null);
  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 7;
      arr[i * 3 + 1] = Math.random() * 5 - 1;
      arr[i * 3 + 2] = Math.random() * 3 - 0.5;
    }
    return arr;
  }, [count]);

  useFrame(({ clock }) => {
    const p = getP();
    if (mat.current) mat.current.opacity = seg(p, 0.4, 0.6) * 0.5;
    const points = pts.current;
    if (!points) return;
    points.rotation.y = clock.getElapsedTime() * 0.03;
    points.position.y = (clock.getElapsedTime() * 0.08) % 1.5;
  });

  return (
    <points ref={pts}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial ref={mat} size={0.035} color="#e8d8c0" transparent opacity={0} depthWrite={false} />
    </points>
  );
}

/* ------------------------------------------------------------------ */

function Rig({ progress, isMobile }: SceneProps) {
  const damped = useRef(0);
  const getP = () => damped.current;
  const textures = useTexture(MODULE_ART.map((m) => m.src));

  useMemo(() => {
    textures.forEach((t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
    });
  }, [textures]);

  const camPos = useMemo(() => new THREE.Vector3(), []);
  const camLook = useMemo(() => new THREE.Vector3(), []);
  const zScale = isMobile ? 1.32 : 1;

  useFrame(({ camera, clock, pointer }, dt) => {
    // damped chase — the "film" feel: picture catches up to the scrollbar
    damped.current = THREE.MathUtils.damp(damped.current, progress, 4, Math.min(dt, 0.05));
    const p = clamp01(damped.current);

    trackV3(CAM_POS, p, camPos);
    trackV3(CAM_LOOK, p, camLook);
    // cartridge click: a two-frame shake right as it docks
    const clickP = seg(p, 0.295, 0.35);
    const shake = clickP > 0 && clickP < 1 ? Math.sin(clickP * 28) * 0.055 * (1 - clickP) : 0;
    // handheld idle sway
    const t = clock.getElapsedTime();
    camera.position.set(
      camPos.x * 1 + pointer.x * 0.25,
      camPos.y * zScale * 0.9 + shake + Math.sin(t * 0.6) * 0.03 - pointer.y * 0.15,
      camPos.z * zScale,
    );
    camera.lookAt(camLook);
  });

  return (
    <group>
      <ambientLight intensity={0.58} />
      <directionalLight position={[4, 5, 6]} intensity={1.5} color="#fff4e8" />
      <directionalLight position={[-5, -1, 3]} intensity={0.35} color="#6fa8dc" />
      {/* warm rim from behind so the chassis separates from the void */}
      <directionalLight position={[0, 4, -6]} intensity={0.9} color="#ffb08a" />
      <Chassis getP={getP} />
      <Tape getP={getP} />
      {textures.map((tex, i) => (
        <CinemaModule key={MODULE_ART[i].src} index={i} texture={tex} getP={getP} />
      ))}
      <Dust getP={getP} count={isMobile ? 50 : 130} />
    </group>
  );
}

export default function HeroCinemaScene({ progress, isMobile }: SceneProps) {
  return (
    <Canvas
      dpr={[1, isMobile ? 1.5 : 2]}
      camera={{ position: [0, 3.1, 8.4], fov: 40 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      style={{ background: "transparent" }}
      aria-hidden="true"
    >
      <Suspense fallback={null}>
        <Rig progress={progress} isMobile={isMobile} />
      </Suspense>
    </Canvas>
  );
}
