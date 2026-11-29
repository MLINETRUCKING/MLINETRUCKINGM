import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";

const AMBER = "#d98d1f";
const STEEL = "#9aa7b4";
const ROAD = "#e3e6ea";

/** Animated dashed center line on the road */
function Road() {
  const dashes = useRef<THREE.Group>(null);
  const DASH_COUNT = 14;
  const GAP = 4;

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const g = dashes.current;
    if (!g) return;
    for (const dash of g.children) {
      dash.position.z += dt * 4;
      if (dash.position.z > 14) dash.position.z -= DASH_COUNT * GAP;
    }
  });

  return (
    <group position={[0, -2.2, -10]}>
      {/* road surface */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, -10]}>
        <planeGeometry args={[7, 80]} />
        <meshStandardMaterial color={ROAD} />
      </mesh>
      {/* edge lines */}
      {[-3.2, 3.2].map((x) => (
        <mesh key={x} rotation-x={-Math.PI / 2} position={[x, 0.01, -10]}>
          <planeGeometry args={[0.12, 80]} />
          <meshStandardMaterial color="#c9ced6" />
        </mesh>
      ))}
      {/* moving dashes */}
      <group ref={dashes}>
        {Array.from({ length: DASH_COUNT }, (_, i) => (
          <mesh
            key={i}
            rotation-x={-Math.PI / 2}
            position={[0, 0.02, 14 - i * GAP]}
          >
            <planeGeometry args={[0.18, 1.6]} />
            <meshStandardMaterial color={AMBER} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** Low-poly traffic light cycling red → green → amber */
function TrafficLight({ position }: { position: [number, number, number] }) {
  const [active, setActive] = useState(0); // 0 red, 1 green, 2 amber
  const timer = useRef(0);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    timer.current += dt;
    const durations = [4, 4, 1.2];
    if (timer.current >= durations[active]) {
      timer.current = 0;
      setActive((active + 1) % 3);
    }
  });

  const lights: { y: number; color: string; idx: number }[] = [
    { y: 0.62, color: "#ef4444", idx: 0 },
    { y: 0, color: "#f59e0b", idx: 2 },
    { y: -0.62, color: "#22c55e", idx: 1 },
  ];

  return (
    <group position={position}>
      {/* pole */}
      <mesh position={[0, 1.1, 0]}>
        <cylinderGeometry args={[0.07, 0.09, 2.2, 10]} />
        <meshStandardMaterial color="#8a929c" />
      </mesh>
      {/* head */}
      <mesh position={[0, 2.75, 0]}>
        <boxGeometry args={[0.55, 1.7, 0.4]} />
        <meshStandardMaterial color="#4a5058" />
      </mesh>
      {lights.map((l) => (
        <mesh key={l.idx} position={[0, 2.75 + l.y, 0.22]}>
          <sphereGeometry args={[0.17, 16, 16]} />
          <meshStandardMaterial
            color={l.color}
            emissive={l.color}
            emissiveIntensity={active === l.idx ? 1.6 : 0.06}
          />
        </mesh>
      ))}
    </group>
  );
}

/** Slow-drifting abstract shapes */
function AbstractShapes() {
  const group = useRef<THREE.Group>(null);
  const shapes = useMemo(
    () => [
      { geo: "ico", pos: [-6, 1.5, -8], scale: 1.1, color: STEEL, speed: 0.15 },
      { geo: "torus", pos: [6, 2.5, -12], scale: 1.3, color: AMBER, speed: 0.1 },
      { geo: "ico", pos: [4.5, -0.5, -6], scale: 0.7, color: "#c3cad2", speed: 0.22 },
      { geo: "torus", pos: [-5, 3, -14], scale: 1.6, color: "#ccd2d9", speed: 0.08 },
      { geo: "octa", pos: [0, 4, -16], scale: 1.2, color: STEEL, speed: 0.12 },
    ],
    []
  );

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const g = group.current;
    if (!g) return;
    g.children.forEach((child, i) => {
      child.rotation.x += dt * shapes[i].speed;
      child.rotation.y += dt * shapes[i].speed * 1.4;
      child.position.y =
        shapes[i].pos[1] +
        Math.sin(state.clock.elapsedTime * 0.4 + i * 1.7) * 0.35;
    });
  });

  return (
    <group ref={group}>
      {shapes.map((s, i) => (
        <mesh key={i} position={s.pos as [number, number, number]} scale={s.scale}>
          {s.geo === "ico" ? (
            <icosahedronGeometry args={[1, 0]} />
          ) : s.geo === "torus" ? (
            <torusGeometry args={[1, 0.32, 12, 28]} />
          ) : (
            <octahedronGeometry args={[1, 0]} />
          )}
          <meshStandardMaterial color={s.color} flatShading transparent opacity={0.7} />
        </mesh>
      ))}
    </group>
  );
}

export function Backdrop3D() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  return (
    <div
      aria-hidden
      className="no-print pointer-events-none fixed inset-0 z-0"
    >
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 1.2, 6], fov: 55 }}
        gl={{ antialias: true }}
      >
        <color attach="background" args={["#f4f5f7"]} />
        <fog attach="fog" args={["#f4f5f7", 12, 42]} />
        <ambientLight intensity={1.1} />
        <directionalLight position={[6, 10, 6]} intensity={1.2} />
        <Road />
        <TrafficLight position={[5.4, -2.2, -9]} />
        <AbstractShapes />
      </Canvas>
    </div>
  );
}
