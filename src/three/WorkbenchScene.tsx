import { Suspense, useMemo, useRef } from "react";
import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { useNavigate } from "react-router-dom";
import { workbenchModules } from "../content/projects";

interface ModuleSpec {
  slug: string;
  title: string;
  accent: string;
  docked: [number, number, number];
  spread: [number, number, number];
}

const GAP = 0.14;
const W = 1.42;
const H = 1.02;

/** 2×2 dock layout; spread positions push each module outward along its own diagonal. */
const MODULES: ModuleSpec[] = workbenchModules.slice(0, 4).map((p, i) => {
  const col = i % 2 === 0 ? -1 : 1;
  const row = i < 2 ? 1 : -1;
  return {
    slug: p.slug,
    title: p.shortTitle,
    accent: p.theme.accent,
    docked: [(col * (W + GAP)) / 2, (row * (H + GAP)) / 2, 0],
    spread: [col * 2.5, row * 1.7, 0.9],
  };
});

interface SceneProps {
  /** 0 = docked, 1 = fully spread (driven by hero scroll progress) */
  progress: number;
  hovered: string | null;
  onHover: (slug: string | null) => void;
}

function WorkbenchModule({
  spec,
  progress,
  hovered,
  onHover,
  index,
}: SceneProps & { spec: ModuleSpec; index: number }) {
  const mesh = useRef<THREE.Group>(null);
  const mat = useRef<THREE.MeshStandardMaterial>(null);
  const navigate = useNavigate();
  const isHovered = hovered === spec.slug;

  const ledColor = useMemo(() => new THREE.Color(spec.accent), [spec.accent]);

  useFrame(({ clock }) => {
    const g = mesh.current;
    if (!g) return;
    const t = clock.getElapsedTime();
    // Idle breathing: tiny float + barely-there tilt, unique phase per module
    const breathe = Math.sin(t * 0.8 + index * 1.7) * 0.02;
    const px = THREE.MathUtils.lerp(spec.docked[0], spec.spread[0], progress);
    const py = THREE.MathUtils.lerp(spec.docked[1], spec.spread[1], progress);
    const pz = THREE.MathUtils.lerp(spec.docked[2], spec.spread[2], progress);
    g.position.set(px, py + breathe, pz);
    g.rotation.x = THREE.MathUtils.lerp(0, 0.12 * (index % 2 === 0 ? 1 : -1), progress);
    g.rotation.y = breathe * 0.6;
    const target = isHovered ? 1.05 : 1;
    g.scale.setScalar(THREE.MathUtils.lerp(g.scale.x, target, 0.18));
    if (mat.current) {
      const targetEmissive = isHovered ? 0.55 : 0.12;
      mat.current.emissiveIntensity = THREE.MathUtils.lerp(
        mat.current.emissiveIntensity,
        targetEmissive,
        0.2,
      );
    }
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    navigate(`/work/${spec.slug}`);
  };

  return (
    <group ref={mesh} position={spec.docked}>
      <RoundedBox
        args={[W, H, 0.34]}
        radius={0.055}
        smoothness={4}
        onClick={handleClick}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHover(spec.slug);
        }}
        onPointerOut={() => {
          onHover(null);
        }}
      >
        <meshStandardMaterial
          ref={mat}
          color="#242422"
          roughness={0.42}
          metalness={0.55}
          emissive={ledColor}
          emissiveIntensity={0.12}
        />
      </RoundedBox>
      {/* Face plate in the module's accent material */}
      <RoundedBox args={[W * 0.72, H * 0.6, 0.05]} radius={0.03} smoothness={4} position={[0, 0.04, 0.18]}>
        <meshStandardMaterial color={spec.accent} roughness={0.55} metalness={0.15} />
      </RoundedBox>
      {/* Status LED */}
      <mesh position={[W * 0.38, H * 0.36, 0.18]}>
        <sphereGeometry args={[0.035, 12, 12]} />
        <meshBasicMaterial color={spec.accent} />
      </mesh>
      {/* Grip slot */}
      <mesh position={[0, -H * 0.38, 0.175]}>
        <boxGeometry args={[W * 0.4, 0.035, 0.02]} />
        <meshStandardMaterial color="#0c0c0c" roughness={0.9} />
      </mesh>
    </group>
  );
}

function WorkbenchRig({ progress, hovered, onHover }: SceneProps) {
  const rig = useRef<THREE.Group>(null);

  useFrame(({ pointer }) => {
    const g = rig.current;
    if (!g) return;
    // Pointer parallax: small, springy, never theatrical
    g.rotation.y = THREE.MathUtils.lerp(g.rotation.y, pointer.x * 0.16, 0.06);
    g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, -pointer.y * 0.1 + progress * 0.1, 0.06);
  });

  return (
    <group ref={rig} rotation={[0.08, -0.1, 0]}>
      {/* Chassis frame behind the modules */}
      <RoundedBox args={[W * 2 + GAP + 0.5, H * 2 + GAP + 0.5, 0.22]} radius={0.09} smoothness={4} position={[0, 0, -0.22]}>
        <meshStandardMaterial color="#171716" roughness={0.35} metalness={0.7} />
      </RoundedBox>
      {MODULES.map((spec, i) => (
        <WorkbenchModule
          key={spec.slug}
          spec={spec}
          index={i}
          progress={progress}
          hovered={hovered}
          onHover={onHover}
        />
      ))}
      {/* Ambient underglow strip */}
      <pointLight position={[0, -1.9, 0.9]} intensity={3.2} color="#ff6363" distance={5} />
    </group>
  );
}

export default function WorkbenchScene({ progress, hovered, onHover }: SceneProps) {
  const isMobile = typeof window !== "undefined" && window.innerWidth < 760;

  return (
    <Canvas
      dpr={[1, isMobile ? 1.5 : 2]}
      camera={{ position: [0, 0.15, isMobile ? 7.8 : 6.6], fov: 38 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      style={{ background: "transparent" }}
      aria-hidden="true"
    >
      <Suspense fallback={null}>
        <ambientLight intensity={0.5} />
        <directionalLight position={[3, 4, 5]} intensity={1.6} color="#fff4e8" />
        <directionalLight position={[-4, -1, 2]} intensity={0.35} color="#6fa8dc" />
        <WorkbenchRig progress={progress} hovered={hovered} onHover={onHover} />
      </Suspense>
    </Canvas>
  );
}
