import React, { useEffect, useRef } from 'react';

/**
 * Interactive 3D Halftone Dot Sphere inspired by Samsung CXL Brut Works reference:
 * Purple-to-orange gradient dots arranged in a spherical lattice that gently rotate
 * and tilt interactively with pointer movement.
 */
export const DotMatrixSphere: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const size = 400;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    // Fibonacci sphere points
    const points: Array<{ x: number; y: number; z: number; hueMix: number }> = [];
    const total = 150;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < total; i++) {
      const y = 1 - (i / (total - 1)) * 2;
      const radiusAtY = Math.sqrt(1 - y * y);
      const theta = goldenAngle * i;
      const x = Math.cos(theta) * radiusAtY;
      const z = Math.sin(theta) * radiusAtY;
      points.push({ x, y, z, hueMix: (x + 1) * 0.5 });
    }

    const pointer = { rx: 0.25, ry: 0.2, trx: 0.25, try: 0.2 };
    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const nx = (e.clientX - (rect.left + rect.width / 2)) / 360;
      const ny = (e.clientY - (rect.top + rect.height / 2)) / 360;
      pointer.trx = Math.max(-0.7, Math.min(0.7, ny * 0.65));
      pointer.try = Math.max(-0.7, Math.min(0.7, nx * 0.65));
    };

    window.addEventListener('pointermove', onMove, { passive: true });

    let rafId = 0;
    const start = performance.now();

    const render = (now: number) => {
      const elapsed = reducedMotion ? 0 : (now - start) * 0.00045;
      pointer.rx += (pointer.trx - pointer.rx) * 0.06;
      pointer.ry += (pointer.try - pointer.ry) * 0.06;

      ctx.clearRect(0, 0, size, size);

      const angleY = elapsed + pointer.ry;
      const angleX = 0.2 + pointer.rx;
      const cosY = Math.cos(angleY);
      const sinY = Math.sin(angleY);
      const cosX = Math.cos(angleX);
      const sinX = Math.sin(angleX);

      const projected = points
        .map((p) => {
          // Rotate Y
          const x1 = p.x * cosY - p.z * sinY;
          const z1 = p.x * sinY + p.z * cosY;
          // Rotate X
          const y2 = p.y * cosX - z1 * sinX;
          const z2 = p.y * sinX + z1 * cosX;

          const perspective = 2.6 / (2.6 - z2);
          return {
            sx: size / 2 + x1 * 145 * perspective,
            sy: size / 2 + y2 * 145 * perspective,
            z: z2,
            r: Math.max(2.5, (4.2 + z2 * 4.4) * perspective),
            mix: Math.max(0, Math.min(1, (x1 + 1) * 0.5)),
          };
        })
        .sort((a, b) => a.z - b.z);

      for (const dot of projected) {
        const depthAlpha = Math.max(0.18, Math.min(0.98, 0.48 + dot.z * 0.55));
        // Color interpolates cleanly between Royal Purple (#7C3AED), Magenta (#E0389E), and Warm Orange (#FF702A)
        let r: number;
        let g: number;
        let b: number;
        if (dot.mix < 0.5) {
          const k = dot.mix * 2;
          r = Math.round(124 + (224 - 124) * k);
          g = Math.round(58 + (56 - 58) * k);
          b = Math.round(237 + (158 - 237) * k);
        } else {
          const k = (dot.mix - 0.5) * 2;
          r = Math.round(224 + (255 - 224) * k);
          g = Math.round(56 + (118 - 56) * k);
          b = Math.round(158 + (48 - 158) * k);
        }

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${depthAlpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(dot.sx, dot.sy, dot.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="dot-sphere-canvas"
      aria-label="Interactive 3D dot matrix sphere"
    />
  );
};
