import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { BrandMark } from './BrandMark';

interface WormholePortalProps {
  onEnter: () => void;
}

/**
 * Full-screen space entry gateway:
 * Subtle architectural star-grid, ContractIQ lockup,
 * "ENTER THE WORMHOLE / WHERE IT ALL CONNECTS.",
 * and a velvety Lovable-textured swirling purple-pink-orange wormhole
 * with a soft feathered core (zero sharp circle edges).
 */
export const WormholePortal: React.FC<WormholePortalProps> = ({ onEnter }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [warping, setWarping] = useState(false);

  const triggerEnter = () => {
    if (warping) return;
    setWarping(true);
    setTimeout(() => {
      onEnter();
    }, 620);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !warping) {
        triggerEnter();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const onResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', onResize, { passive: true });

    const stars = Array.from({ length: 140 }, () => ({
      x: Math.random(),
      y: Math.random() * 0.86,
      r: Math.random() * 1.7 + 0.65,
      a: Math.random() * 0.52 + 0.36,
      twinkle: Math.random() * Math.PI * 2,
      bright: Math.random() > 0.78,
    }));

    const vortexArms = 4;
    const particles = Array.from({ length: 200 }, (_, i) => ({
      arm: i % vortexArms,
      dist: 0.16 + ((i * 0.6180339) % 1) * 0.84,
      offsetAngle: (Math.random() - 0.5) * 0.45,
      size: 1.4 + Math.random() * 2.1,
      speed: 0.12 + Math.random() * 0.12,
      warmth: i % vortexArms >= 2 ? 1 : 0,
    }));

    let rafId = 0;
    const start = performance.now();

    const draw = (now: number) => {
      const t = reducedMotion ? 0 : (now - start) * 0.001;
      const warpFactor = warping ? 1.75 : 1;

      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = '#030106';
      ctx.fillRect(0, 0, width, height);

      // Subtle architectural space grid
      ctx.strokeStyle = 'rgba(178, 140, 255, 0.04)';
      ctx.lineWidth = 1;
      const cell = 44;
      for (let x = (width / 2) % cell; x < width; x += cell) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += cell) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      const cx = width * 0.5;
      const cy = height * 0.95;
      const rxBase = Math.min(width * 0.52, 650) * warpFactor;
      const ryBase = Math.min(height * 0.42, 380) * warpFactor;

      // 1. Velvety Lovable-style multi-stop blurred color bloom (blue-violet -> hot pink -> orange)
      ctx.save();
      ctx.filter = 'blur(56px)';

      const leftBloom = ctx.createRadialGradient(
        cx - rxBase * 0.36,
        cy - ryBase * 0.42,
        10,
        cx - rxBase * 0.24,
        cy - ryBase * 0.25,
        rxBase * 0.85
      );
      leftBloom.addColorStop(0, 'rgba(79, 70, 229, 0.78)'); // royal indigo-blue
      leftBloom.addColorStop(0.42, 'rgba(124, 58, 237, 0.65)'); // vibrant purple
      leftBloom.addColorStop(0.75, 'rgba(219, 39, 119, 0.28)'); // pink bridge
      leftBloom.addColorStop(1, 'rgba(3, 1, 6, 0)');
      ctx.fillStyle = leftBloom;
      ctx.beginPath();
      ctx.arc(cx - rxBase * 0.22, cy - ryBase * 0.16, rxBase * 0.85, 0, Math.PI * 2);
      ctx.fill();

      const rightBloom = ctx.createRadialGradient(
        cx + rxBase * 0.34,
        cy - ryBase * 0.38,
        10,
        cx + rxBase * 0.2,
        cy - ryBase * 0.2,
        rxBase * 0.82
      );
      rightBloom.addColorStop(0, 'rgba(249, 115, 22, 0.86)'); // Lovable warm orange
      rightBloom.addColorStop(0.4, 'rgba(236, 72, 153, 0.68)'); // Lovable hot magenta-pink
      rightBloom.addColorStop(0.76, 'rgba(124, 58, 237, 0.26)');
      rightBloom.addColorStop(1, 'rgba(3, 1, 6, 0)');
      ctx.fillStyle = rightBloom;
      ctx.beginPath();
      ctx.arc(cx + rxBase * 0.2, cy - ryBase * 0.16, rxBase * 0.82, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 2. Soft, wide, heavily blurred rotating spiral arms (organic fluid feel, zero sharp lines)
      ctx.save();
      ctx.filter = 'blur(22px)';
      ctx.globalCompositeOperation = 'screen';

      for (let arm = 0; arm < vortexArms; arm++) {
        const armBase = (arm / vortexArms) * Math.PI * 2 + t * 0.36;
        const isWarm = arm % 2 === 1;

        ctx.beginPath();
        for (let step = 0; step <= 44; step++) {
          const frac = step / 44;
          const dist = 0.16 + frac * 0.88;
          const theta = armBase - frac * 2.85;
          const x = cx + Math.cos(theta) * (rxBase * dist);
          const y = cy + Math.sin(theta) * (ryBase * dist * 0.72) - dist * ryBase * 0.24;
          if (step === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }

        const armGrad = ctx.createLinearGradient(cx - rxBase, cy - ryBase, cx + rxBase, cy);
        if (isWarm) {
          armGrad.addColorStop(0, 'rgba(139, 92, 246, 0.35)');
          armGrad.addColorStop(0.5, 'rgba(236, 72, 153, 0.75)');
          armGrad.addColorStop(1, 'rgba(249, 115, 22, 0.88)');
        } else {
          armGrad.addColorStop(0, 'rgba(67, 56, 202, 0.82)');
          armGrad.addColorStop(0.55, 'rgba(147, 51, 234, 0.68)');
          armGrad.addColorStop(1, 'rgba(236, 72, 153, 0.35)');
        }

        ctx.strokeStyle = armGrad;
        ctx.lineWidth = 40;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      ctx.restore();

      // 2.5 Deep space stars rendered above blooms so night sky & edge stars remain crisp
      ctx.save();
      for (const s of stars) {
        const sx = s.x * width;
        const sy = s.y * height;
        const twinkle = 0.68 + 0.32 * Math.sin(t * 1.35 + s.twinkle);
        const alpha = Math.min(0.95, s.a * twinkle);
        ctx.fillStyle = s.bright
          ? `rgba(248, 245, 255, ${alpha.toFixed(2)})`
          : `rgba(224, 214, 255, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, s.r * 0.65, 0, Math.PI * 2);
        ctx.fill();
        if (s.bright) {
          ctx.fillStyle = `rgba(216, 198, 255, ${(alpha * 0.25).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, s.r * 1.85, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // 3. Soft cosmic dust drifting inward
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (const p of particles) {
        const d = ((p.dist - t * p.speed + 10) % 0.84) + 0.16;
        const theta =
          (p.arm / vortexArms) * Math.PI * 2 + t * 0.36 - d * 2.85 + p.offsetAngle;
        const px = cx + Math.cos(theta) * (rxBase * d);
        const py = cy + Math.sin(theta) * (ryBase * d * 0.72) - d * ryBase * 0.24;

        if (py > height + 10 || py < height * 0.4) continue;

        const alpha = Math.sin(((d - 0.16) / 0.84) * Math.PI) * 0.52;
        ctx.fillStyle = p.warmth
          ? `rgba(253, 186, 116, ${alpha.toFixed(2)})`
          : `rgba(196, 181, 253, ${alpha.toFixed(2)})`;
        ctx.fillRect(px, py, p.size, p.size);
      }
      ctx.restore();

      // 4. Completely feathered, soft-edged dark center void (NO hard circle/ellipse boundary!)
      ctx.save();
      ctx.filter = 'blur(36px)';
      const voidRadius = rxBase * 0.36;
      const holeGrad = ctx.createRadialGradient(cx, cy + 12, 0, cx, cy + 12, voidRadius);
      holeGrad.addColorStop(0, 'rgba(2, 1, 5, 0.96)');
      holeGrad.addColorStop(0.45, 'rgba(4, 2, 10, 0.72)');
      holeGrad.addColorStop(1, 'rgba(4, 2, 10, 0)');
      ctx.fillStyle = holeGrad;
      ctx.beginPath();
      ctx.arc(cx, cy + 12, voidRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (!reducedMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    };
  }, [warping]);

  return (
    <div className={`wormhole-portal ${warping ? 'is-warping' : ''}`}>
      <canvas ref={canvasRef} className="wormhole-canvas" aria-hidden="true" />
      <div className="wormhole-grain" aria-hidden="true" />

      <div className="wormhole-center-stage">
        <div className="wormhole-logo">
          <BrandMark size={46} />
        </div>

        <p className="wormhole-headline">
          ENTER THE WORMHOLE
          <br />
          WHERE IT ALL <span className="wormhole-connects">CONNECTS.</span>
        </p>

        <button
          type="button"
          className="btn-wormhole-enter"
          onClick={triggerEnter}
        >
          <span>Enter ContractIQ</span>
          <ArrowRight size={18} aria-hidden="true" />
        </button>

        <span className="wormhole-key-hint">Press Enter or click to launch</span>
      </div>

      <button
        type="button"
        className="wormhole-click-hotspot"
        onClick={triggerEnter}
        aria-label="Enter the ContractIQ wormhole"
      />
    </div>
  );
};
