import { Component, Suspense, memo, useMemo, useRef, useState, useEffect, useCallback } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';

export const ROOM = { w: 30, d: 18, h: 5.5 };
const WAINSCOT_H = 1.1;
const BENCH_HALF_W = 1.65;
const BENCH_HALF_D = 0.85;
const EYE_HEIGHT = 1.72;

export function buildSlots(count) {
  const eye = 1.9;
  const inset = 0.06;
  const walls = [
    { len: ROOM.w, make: (t) => ({ position: [(-ROOM.w / 2) + t * ROOM.w, eye, -ROOM.d / 2 + inset], rotationY: 0, normal: [0, 0, 1] }) },
    { len: ROOM.d, make: (t) => ({ position: [ROOM.w / 2 - inset, eye, (-ROOM.d / 2) + t * ROOM.d], rotationY: -Math.PI / 2, normal: [-1, 0, 0] }) },
    { len: ROOM.w, make: (t) => ({ position: [(ROOM.w / 2) - t * ROOM.w, eye, ROOM.d / 2 - inset], rotationY: Math.PI, normal: [0, 0, -1] }) },
    { len: ROOM.d, make: (t) => ({ position: [-ROOM.w / 2 + inset, eye, (ROOM.d / 2) - t * ROOM.d], rotationY: Math.PI / 2, normal: [1, 0, 0] }) },
  ];
  const perimeter = walls.reduce((s, w) => s + w.len, 0);
  const slots = [];
  let assigned = 0;
  walls.forEach((w, i) => {
    const share = i === walls.length - 1 ? count - assigned : Math.round((w.len / perimeter) * count);
    assigned += share;
    for (let k = 0; k < share; k++) {
      const t = (k + 1) / (share + 1);
      slots.push(w.make(t));
    }
  });
  return slots;
}

function clampToRoom(x, z, prevX, prevZ) {
  const pad = 1.0;
  let nx = THREE.MathUtils.clamp(x, -ROOM.w / 2 + pad, ROOM.w / 2 - pad);
  let nz = THREE.MathUtils.clamp(z, -ROOM.d / 2 + pad, ROOM.d / 2 - pad);

  if (Math.abs(nx) < BENCH_HALF_W && Math.abs(nz) < BENCH_HALF_D) {
    if (prevX != null && Math.abs(prevX) >= BENCH_HALF_W) {
      nx = prevX;
    } else if (prevZ != null && Math.abs(prevZ) >= BENCH_HALF_D) {
      nz = prevZ;
    } else {
      nz = nz >= 0 ? BENCH_HALF_D + 0.15 : -BENCH_HALF_D - 0.15;
    }
  }
  return [nx, nz];
}

/* Ultra-lightweight Lambert/Basic architecture (zero heavy PBR fragment shaders) */
const Room = memo(function Room({ onFloorClick }) {
  const handleClick = useCallback((e) => {
    e.stopPropagation();
    onFloorClick?.(e.point);
  }, [onFloorClick]);

  return (
    <group>
      {/* Floor — click only, pure meshBasicMaterial (zero light shaders!) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} onClick={handleClick}>
        <planeGeometry args={[ROOM.w, ROOM.d]} />
        <meshBasicMaterial color="#6a4a33" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
        <planeGeometry args={[3.2, ROOM.d - 2]} />
        <meshBasicMaterial color="#4c2a23" />
      </mesh>

      {/* Ceiling */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, ROOM.h, 0]}>
        <planeGeometry args={[ROOM.w, ROOM.d]} />
        <meshBasicMaterial color="#f2ead9" />
      </mesh>

      <CeilingTrim />
      <WallPanel position={[0, ROOM.h / 2, -ROOM.d / 2]} rotation={[0, 0, 0]} w={ROOM.w} />
      <WallPanel position={[0, ROOM.h / 2, ROOM.d / 2]} rotation={[0, Math.PI, 0]} w={ROOM.w} />
      <WallPanel position={[-ROOM.w / 2, ROOM.h / 2, 0]} rotation={[0, Math.PI / 2, 0]} w={ROOM.d} />
      <WallPanel position={[ROOM.w / 2, ROOM.h / 2, 0]} rotation={[0, -Math.PI / 2, 0]} w={ROOM.d} />
      <Bench />
      <Chandelier />
    </group>
  );
});

function WallPanel({ position, rotation, w }) {
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, WAINSCOT_H / 2, 0]}>
        <planeGeometry args={[w, ROOM.h - WAINSCOT_H]} />
        <meshBasicMaterial color="#ebe2ce" />
      </mesh>
      <mesh position={[0, -ROOM.h / 2 + WAINSCOT_H / 2, 0.005]}>
        <planeGeometry args={[w, WAINSCOT_H]} />
        <meshBasicMaterial color="#d2c3a6" />
      </mesh>
      <mesh position={[0, -ROOM.h / 2 + WAINSCOT_H, 0.02]}>
        <boxGeometry args={[w, 0.04, 0.04]} />
        <meshBasicMaterial color="#b99149" />
      </mesh>
      <mesh position={[0, -ROOM.h / 2 + 0.08, 0.03]}>
        <boxGeometry args={[w, 0.16, 0.06]} />
        <meshBasicMaterial color="#241c16" />
      </mesh>
    </group>
  );
}

const FloorTargetMarker = memo(function FloorTargetMarker({ markerRef }) {
  return (
    <group ref={markerRef} visible={false} position={[0, 0.018, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh>
        <ringGeometry args={[0.24, 0.34, 24]} />
        <meshBasicMaterial color="#ebd08c" transparent opacity={0.9} />
      </mesh>
      <mesh>
        <circleGeometry args={[0.08, 16]} />
        <meshBasicMaterial color="#f7f4ee" transparent opacity={0.8} />
      </mesh>
    </group>
  );
});

function CeilingTrim() {
  const y = ROOM.h - 0.03;
  return (
    <group>
      <mesh position={[0, y, -ROOM.d / 2 + 0.05]}>
        <boxGeometry args={[ROOM.w, 0.06, 0.1]} />
        <meshBasicMaterial color="#b99149" />
      </mesh>
      <mesh position={[0, y, ROOM.d / 2 - 0.05]}>
        <boxGeometry args={[ROOM.w, 0.06, 0.1]} />
        <meshBasicMaterial color="#b99149" />
      </mesh>
      <mesh position={[-ROOM.w / 2 + 0.05, y, 0]}>
        <boxGeometry args={[0.1, 0.06, ROOM.d]} />
        <meshBasicMaterial color="#b99149" />
      </mesh>
      <mesh position={[ROOM.w / 2 - 0.05, y, 0]}>
        <boxGeometry args={[0.1, 0.06, ROOM.d]} />
        <meshBasicMaterial color="#b99149" />
      </mesh>
    </group>
  );
}

function Bench() {
  return (
    <group position={[0, 0, 0]}>
      <mesh position={[0, 0.42, 0]}>
        <boxGeometry args={[2.4, 0.08, 0.7]} />
        <meshBasicMaterial color="#1c1917" />
      </mesh>
      <mesh position={[0, 0.48, 0]}>
        <boxGeometry args={[2.35, 0.04, 0.66]} />
        <meshBasicMaterial color="#362c24" />
      </mesh>
      {[[-1.05, 0.21, -0.28], [1.05, 0.21, -0.28], [-1.05, 0.21, 0.28], [1.05, 0.21, 0.28]].map((p, i) => (
        <mesh key={i} position={p}>
          <cylinderGeometry args={[0.03, 0.03, 0.42, 8]} />
          <meshBasicMaterial color="#b99149" />
        </mesh>
      ))}
    </group>
  );
}

function Chandelier() {
  return (
    <group position={[0, ROOM.h - 0.4, 0]}>
      <mesh position={[0, 0.2, 0]}>
        <cylinderGeometry args={[0.01, 0.01, 0.4, 6]} />
        <meshBasicMaterial color="#1c1917" />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.55, 0.03, 8, 24]} />
        <meshBasicMaterial color="#c49a52" />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.14, 12, 12]} />
        <meshBasicMaterial color="#fff2d6" />
      </mesh>
    </group>
  );
}

class TextureBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

function fitText(ctx, text, maxWidth) {
  if (!text) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxWidth) {
    s = s.slice(0, -1);
  }
  return `${s.trimEnd()}…`;
}

const MuseumPlaque = memo(function MuseumPlaque({ title, artist, year, active, onClick }) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#f7f4ee';
      ctx.fillRect(0, 0, 256, 64);

      ctx.strokeStyle = 'rgba(158, 120, 56, 0.42)';
      ctx.lineWidth = 2;
      ctx.strokeRect(4, 4, 248, 56);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.fillStyle = '#1c1917';
      ctx.font = '600 15px Georgia, "Times New Roman", serif';
      const titleLine = fitText(ctx, title || 'Untitled', 228);
      ctx.fillText(titleLine, 128, 24);

      const subtitle = [artist, year].filter(Boolean).join(' · ');
      if (subtitle) {
        ctx.fillStyle = '#6f6558';
        ctx.font = '500 11px system-ui, -apple-system, sans-serif';
        const subLine = fitText(ctx, subtitle, 228);
        ctx.fillText(subLine, 128, 45);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }, [title, artist, year]);

  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <group
      position={[0, -1.36, 0.05]}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
      }}
    >
      <mesh position={[0, 0, -0.005]}>
        <planeGeometry args={[1.18, 0.28]} />
        <meshBasicMaterial color={active ? '#c49a52' : '#9e7838'} />
      </mesh>
      <mesh>
        <planeGeometry args={[1.1, 0.23]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  );
});

const PaintingFrame = memo(function PaintingFrame({ painting, index, slot, active, onPaintingClick }) {
  const texUrl = painting.textureUrl || painting.imageUrl;
  const handleSelect = useCallback(() => onPaintingClick(painting, index), [onPaintingClick, painting, index]);
  return (
    <group position={slot.position} rotation={[0, slot.rotationY, 0]}>
      <TextureBoundary key={texUrl} fallback={<FramePlaceholder />}>
        <Suspense fallback={<FramePlaceholder />}>
          <PaintingMesh
            textureUrl={texUrl}
            highlight={active}
            onClick={handleSelect}
          />
        </Suspense>
      </TextureBoundary>

      <MuseumPlaque
        title={painting.title}
        artist={painting.artist}
        year={painting.year}
        active={active}
        onClick={handleSelect}
      />
    </group>
  );
});

function FramePlaceholder() {
  return (
    <mesh>
      <planeGeometry args={[1.6, 2.0]} />
      <meshBasicMaterial color="#382c22" />
    </mesh>
  );
}

const PaintingMesh = memo(function PaintingMesh({ textureUrl, highlight, onClick }) {
  const tex = useTexture(textureUrl);

  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    invalidate();
  }, [tex, invalidate]);

  const img = tex.image;
  const aspect = img && img.width && img.height ? img.width / img.height : 0.8;
  const maxH = 2.0;
  const maxW = 2.6;
  let h = maxH;
  let w = maxH * aspect;
  if (w > maxW) {
    w = maxW;
    h = maxW / aspect;
  }

  const frameThickness = 0.09;
  const frameDepth = 0.08;
  const outerColor = highlight ? '#c49a52' : '#261c15';
  const linerColor = highlight ? '#ebd08c' : '#9e7838';

  return (
    <group
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[w + frameThickness * 2, h + frameThickness * 2, frameDepth]} />
        <meshBasicMaterial color={outerColor} />
      </mesh>
      <mesh position={[0, 0, frameDepth / 2 + 0.001]}>
        <planeGeometry args={[w + 0.05, h + 0.05]} />
        <meshBasicMaterial color={linerColor} />
      </mesh>
      <mesh position={[0, 0, frameDepth / 2 + 0.003]}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial map={tex} />
      </mesh>
    </group>
  );
});

const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight']);

function StreetViewController({
  onNearest,
  paintingPositions,
  slots,
  glideTarget,
  floorTarget,
  markerRef,
  onUserInteract,
  poseRef,
  dragMovedRef,
}) {
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);

  const yawRef = useRef(0);
  const pitchRef = useRef(0);
  const targetYawRef = useRef(0);
  const targetPitchRef = useRef(0);

  const keys = useRef({});
  const nearestIndex = useRef(null);
  const moveTargetRef = useRef(null);
  const lastMinimapUpdate = useRef(0);

  const { forward, right, velocity, euler } = useMemo(() => ({
    forward: new THREE.Vector3(),
    right: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    euler: new THREE.Euler(0, 0, 0, 'YXZ'),
  }), []);

  useEffect(() => {
    camera.rotation.order = 'YXZ';
    yawRef.current = 0;
    pitchRef.current = 0;
    targetYawRef.current = 0;
    targetPitchRef.current = 0;
  }, [camera]);

  useEffect(() => {
    if (!glideTarget || glideTarget.index == null) return;
    const slot = slots[glideTarget.index];
    if (!slot) return;

    const dist = 3.1;
    const [px, pz] = clampToRoom(
      slot.position[0] + slot.normal[0] * dist,
      slot.position[2] + slot.normal[2] * dist
    );
    const dx = slot.position[0] - px;
    const dz = slot.position[2] - pz;
    const dy = (slot.position[1] - 0.05) - EYE_HEIGHT;
    const horizDist = Math.hypot(dx, dz) || 1;

    const desiredYaw = Math.atan2(-dx, -dz);
    const desiredPitch = Math.atan2(dy, horizDist);

    let deltaYaw = desiredYaw - targetYawRef.current;
    while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
    while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;

    targetYawRef.current += deltaYaw;
    targetPitchRef.current = THREE.MathUtils.clamp(desiredPitch, -0.5, 0.5);
    moveTargetRef.current = { x: px, z: pz };
    if (markerRef.current) markerRef.current.visible = false;
    invalidate();
  }, [glideTarget, slots, markerRef, invalidate]);

  useEffect(() => {
    if (!floorTarget) return;
    const [nx, nz] = clampToRoom(floorTarget.x, floorTarget.z);
    moveTargetRef.current = { x: nx, z: nz };
    if (markerRef.current) {
      markerRef.current.position.set(nx, 0.018, nz);
      markerRef.current.visible = true;
    }
    invalidate();
  }, [floorTarget, markerRef, invalidate]);

  useEffect(() => {
    const dom = gl.domElement;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let totalDrag = 0;

    const onPointerDown = (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      totalDrag = 0;
      dragMovedRef.current = false;
      dom.style.cursor = 'grabbing';
    };

    const onPointerMove = (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      totalDrag += Math.hypot(dx, dy);
      if (totalDrag > 6 && !dragMovedRef.current) {
        dragMovedRef.current = true;
        onUserInteract?.();
      }
      const sensitivity = e.pointerType === 'touch' ? 0.0052 : 0.0036;
      targetYawRef.current += dx * sensitivity;
      targetPitchRef.current = THREE.MathUtils.clamp(
        targetPitchRef.current + dy * sensitivity,
        -0.55,
        0.55
      );
      invalidate();
    };

    const onPointerUp = () => {
      if (!dragging) return;
      dragging = false;
      dom.style.cursor = 'grab';
    };

    const onWheel = (e) => {
      e.preventDefault();
      onUserInteract?.();
      moveTargetRef.current = null;
      const step = THREE.MathUtils.clamp(-e.deltaY * 0.006, -1.2, 1.2);
      camera.getWorldDirection(forward);
      forward.y = 0;
      if (forward.lengthSq() > 0.0001) {
        forward.normalize();
        const [nx, nz] = clampToRoom(
          camera.position.x + forward.x * step,
          camera.position.z + forward.z * step,
          camera.position.x,
          camera.position.z
        );
        camera.position.x = nx;
        camera.position.z = nz;
        invalidate();
      }
    };

    dom.style.cursor = 'grab';
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      dom.style.cursor = '';
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
    };
  }, [gl, camera, forward, onUserInteract, dragMovedRef]);

  useEffect(() => {
    const press = (event) => {
      if (!movementKeys.has(event.code) || event.repeat) return;
      moveTargetRef.current = null;
      if (markerRef.current) markerRef.current.visible = false;
      onUserInteract?.();
      keys.current[event.code] = true;
      invalidate();
    };
    const release = (event) => {
      if (!movementKeys.has(event.code)) return;
      delete keys.current[event.code];
    };
    const clear = () => { keys.current = {}; };
    window.addEventListener('keydown', press);
    window.addEventListener('keyup', release);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', press);
      window.removeEventListener('keyup', release);
      window.removeEventListener('blur', clear);
    };
  }, [onUserInteract, markerRef]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.04);
    let moved = false;

    const rotAlpha = 1 - Math.exp(-12 * dt);
    const yawDiff = targetYawRef.current - yawRef.current;
    const pitchDiff = targetPitchRef.current - pitchRef.current;
    if (Math.abs(yawDiff) > 0.0004 || Math.abs(pitchDiff) > 0.0004) {
      yawRef.current += yawDiff * rotAlpha;
      pitchRef.current += pitchDiff * rotAlpha;
      euler.set(pitchRef.current, yawRef.current, 0, 'YXZ');
      camera.quaternion.setFromEuler(euler);
      moved = true;
    }

    if (moveTargetRef.current) {
      const posAlpha = 1 - Math.exp(-5.5 * dt);
      const dx = moveTargetRef.current.x - camera.position.x;
      const dz = moveTargetRef.current.z - camera.position.z;
      if (Math.hypot(dx, dz) < 0.04) {
        camera.position.x = moveTargetRef.current.x;
        camera.position.z = moveTargetRef.current.z;
        moveTargetRef.current = null;
        if (markerRef.current) markerRef.current.visible = false;
      } else {
        const [nx, nz] = clampToRoom(
          camera.position.x + dx * posAlpha,
          camera.position.z + dz * posAlpha,
          camera.position.x,
          camera.position.z
        );
        camera.position.x = nx;
        camera.position.z = nz;
        moved = true;
      }
    } else {
      const pressed = keys.current;
      const depth = Number(Boolean(pressed.KeyW)) - Number(Boolean(pressed.KeyS));
      const strafe = Number(Boolean(pressed.KeyD)) - Number(Boolean(pressed.KeyA));
      if (depth || strafe) {
        const speed = (pressed.ShiftLeft || pressed.ShiftRight ? 8.2 : 4.2) * dt;
        camera.getWorldDirection(forward);
        forward.y = 0;
        forward.normalize();
        right.crossVectors(forward, camera.up).normalize();
        velocity.copy(forward).multiplyScalar(depth).addScaledVector(right, strafe).normalize().multiplyScalar(speed);
        const [nx, nz] = clampToRoom(
          camera.position.x + velocity.x,
          camera.position.z + velocity.z,
          camera.position.x,
          camera.position.z
        );
        if (nx !== camera.position.x || nz !== camera.position.z) {
          camera.position.x = nx;
          camera.position.z = nz;
          moved = true;
        }
      }
    }

    if (!moved) return;

    invalidate();

    const now = state.clock.elapsedTime;
    if (poseRef?.current && now - lastMinimapUpdate.current > 0.05) {
      lastMinimapUpdate.current = now;
      camera.getWorldDirection(forward);
      poseRef.current.update(camera.position.x, camera.position.z, Math.atan2(forward.x, forward.z));
    }

    let bestIndex = null;
    let bestDistance = 4.4 ** 2;
    for (let i = 0; i < paintingPositions.length; i++) {
      const distance = camera.position.distanceToSquared(paintingPositions[i]);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = i;
      }
    }
    if (nearestIndex.current !== bestIndex) {
      nearestIndex.current = bestIndex;
      onNearest(bestIndex);
    }
  });

  return null;
}

export const MuseumScene = memo(function MuseumScene({
  paintings,
  onSelect,
  onFocusIndex,
  onNearestChange,
  onUserInteract,
  glideTarget,
  poseRef,
}) {
  const slots = useMemo(() => buildSlots(paintings.length), [paintings.length]);
  const positions = useMemo(() => slots.map((s) => new THREE.Vector3(s.position[0], s.position[1], s.position[2])), [slots]);
  const [nearestIndex, setNearestIndex] = useState(null);
  const [floorTarget, setFloorTarget] = useState(null);
  const [isSoftwareGpu, setIsSoftwareGpu] = useState(false);
  const markerRef = useRef(null);
  const dragMovedRef = useRef(false);

  const handleFloorClick = useCallback((pt) => {
    if (dragMovedRef.current) return;
    onUserInteract?.();
    setFloorTarget({ x: pt.x, z: pt.z, nonce: Date.now() });
  }, [onUserInteract]);

  const handlePaintingClick = useCallback((painting, idx) => {
    if (dragMovedRef.current) return;
    if (nearestIndex === idx) {
      onSelect(painting);
    } else {
      onFocusIndex?.(idx);
    }
  }, [nearestIndex, onSelect, onFocusIndex]);

  useEffect(() => {
    const handler = (e) => {
      if (e.code === 'KeyE' && nearestIndex !== null) {
        onSelect(paintings[nearestIndex]);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [paintings, onSelect, nearestIndex]);

  return (
    <div className="relative h-full w-full">
      {isSoftwareGpu && (
        <div
          className="pointer-events-none absolute right-4 top-4 z-30 max-w-xs rounded-xl px-3 py-2 text-[11px] leading-snug"
          style={{
            background: 'rgba(139, 46, 46, 0.92)',
            color: '#fbf8f1',
            border: '1px solid rgba(255, 255, 255, 0.25)',
          }}
        >
          Trình duyệt đang chạy WebGL bằng CPU (SwiftShader). Bật <strong>Tăng tốc đồ họa</strong> tại <code>chrome://settings/system</code> để đạt 60 FPS.
        </div>
      )}
      <Canvas
        frameloop="demand"
        camera={{ position: [0, EYE_HEIGHT, ROOM.d / 2 - 2.2], fov: 68, near: 0.1, far: 80 }}
        gl={{ antialias: false, stencil: false, powerPreference: 'high-performance' }}
        dpr={0.85}
        onCreated={({ gl }) => {
          try {
            const ctx = gl.getContext();
            const dbg = ctx.getExtension('WEBGL_debug_renderer_info');
            const renderer = dbg ? String(ctx.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
            if (/swiftshader|software|llvmpipe|microsoft basic/i.test(renderer)) {
              setIsSoftwareGpu(true);
              gl.setPixelRatio(0.6);
            }
          } catch {
            /* ignore */
          }
        }}
      >
        <color attach="background" args={['#14110e']} />

        <Room onFloorClick={handleFloorClick} />
        <FloorTargetMarker markerRef={markerRef} />

        {paintings.map((p, i) => (
          <PaintingFrame
            key={p.id}
            painting={p}
            index={i}
            slot={slots[i]}
            active={i === nearestIndex}
            onPaintingClick={handlePaintingClick}
          />
        ))}

        <StreetViewController
          paintingPositions={positions}
          slots={slots}
          glideTarget={glideTarget}
          floorTarget={floorTarget}
          markerRef={markerRef}
          onUserInteract={onUserInteract}
          poseRef={poseRef}
          dragMovedRef={dragMovedRef}
          onNearest={(idx) => {
            setNearestIndex(idx);
            onNearestChange(idx !== null ? paintings[idx] : null, idx);
          }}
        />
      </Canvas>
    </div>
  );
});
