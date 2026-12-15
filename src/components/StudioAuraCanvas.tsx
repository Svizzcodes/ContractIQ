import React, { useEffect, useRef } from 'react';

interface StudioAuraCanvasProps {
  variant?: 'fluid-silk' | 'fluid-purple-black' | 'dot-wave-matrix' | 'sunset-horizontal';
}

/**
 * Reference-matched fluid studio wallpapers (zero roaming circle blobs):
 * - fluid-silk: Sculpted horizontal purple & burnt-orange silk folds (media_1797363040929)
 * - fluid-purple-black: Organic undulating liquid lavender waves on matte black (media_1797363363584 rotated)
 * - dot-wave-matrix: Illuminated halftone LED dot-grid rippling in a wave (media_1797363370112 rotated)
 * - sunset-horizontal: Smooth dark midnight-to-violet-to-burnt-orange sweep (media_1797363601295 rotated)
 */
export const StudioAuraCanvas: React.FC<StudioAuraCanvasProps> = ({
  variant = 'fluid-silk',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = (canvas.width = canvas.parentElement?.clientWidth || window.innerWidth);
    let height = (canvas.height = canvas.parentElement?.clientHeight || window.innerHeight);

    const onResize = () => {
      width = canvas.width = canvas.parentElement?.clientWidth || window.innerWidth;
      height = canvas.height = canvas.parentElement?.clientHeight || window.innerHeight;
    };

    window.addEventListener('resize', onResize, { passive: true });

    let rafId = 0;
    const startTime = performance.now();

    const drawFluidSilk = (t: number) => {
      // Base dark obsidian plum
      const baseGrad = ctx.createLinearGradient(0, 0, width, height);
      baseGrad.addColorStop(0, '#07030E');
      baseGrad.addColorStop(0.55, '#130829');
      baseGrad.addColorStop(1, '#08030F');
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, width, height);

      // Draw 3 sweeping fluid silk ribbon folds across the canvas
      ctx.save();
      ctx.filter = 'blur(42px)';

      // Fold 1: Deep royal violet silk ridge sweeping diagonally
      const g1 = ctx.createLinearGradient(0, height * 0.1, width * 0.9, height * 0.9);
      g1.addColorStop(0, 'rgba(91, 44, 214, 0.05)');
      g1.addColorStop(0.45, 'rgba(124, 58, 237, 0.72)');
      g1.addColorStop(0.75, 'rgba(178, 140, 255, 0.42)');
      g1.addColorStop(1, 'rgba(20, 8, 42, 0)');
      ctx.fillStyle = g1;
      ctx.beginPath();
      ctx.moveTo(0, height * 0.65);
      for (let x = 0; x <= width; x += 40) {
        const y =
          height * 0.52 +
          Math.sin(x * 0.0032 + t * 0.9) * (height * 0.14) +
          Math.cos(x * 0.0018 - t * 0.6) * (height * 0.08);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      ctx.fill();

      // Fold 2: Warm burnt sunset orange silk sweep on lower-right / sweeping across
      const g2 = ctx.createLinearGradient(width * 0.25, height * 0.3, width, height);
      g2.addColorStop(0, 'rgba(216, 59, 158, 0.18)');
      g2.addColorStop(0.55, 'rgba(232, 92, 34, 0.68)');
      g2.addColorStop(0.88, 'rgba(255, 134, 62, 0.58)');
      g2.addColorStop(1, 'rgba(12, 4, 20, 0.05)');
      ctx.fillStyle = g2;
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let x = 0; x <= width; x += 40) {
        const y =
          height * 0.72 -
          (x / width) * (height * 0.28) +
          Math.sin(x * 0.0036 - t * 0.8 + 1.4) * (height * 0.1);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    };

    const drawFluidPurpleBlack = (t: number) => {
      // Pure matte obsidian ground matching media_1797363363584 (rotated horizontal)
      ctx.fillStyle = '#06030A';
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.filter = 'blur(38px)';

      // Top fluid lavender-violet wave band
      const topWave = ctx.createLinearGradient(0, 0, 0, height * 0.55);
      topWave.addColorStop(0, 'rgba(178, 128, 255, 0.72)');
      topWave.addColorStop(0.45, 'rgba(109, 40, 217, 0.65)');
      topWave.addColorStop(1, 'rgba(6, 3, 10, 0)');
      ctx.fillStyle = topWave;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(width, 0);
      for (let x = width; x >= 0; x -= 36) {
        const y =
          height * 0.28 +
          Math.sin(x * 0.0042 + t * 1.1) * (height * 0.11) +
          Math.cos(x * 0.0024 - t * 0.7) * (height * 0.06);
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();

      // Bottom fluid purple-lilac wave band leaving dramatic dark black channel in the middle
      const botWave = ctx.createLinearGradient(0, height * 0.45, 0, height);
      botWave.addColorStop(0, 'rgba(6, 3, 10, 0)');
      botWave.addColorStop(0.45, 'rgba(98, 36, 214, 0.68)');
      botWave.addColorStop(1, 'rgba(192, 148, 255, 0.65)');
      ctx.fillStyle = botWave;
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let x = 0; x <= width; x += 36) {
        const y =
          height * 0.74 +
          Math.cos(x * 0.0038 - t * 0.95 + 1.2) * (height * 0.11) +
          Math.sin(x * 0.0021 + t * 0.65) * (height * 0.05);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    };

    const drawDotWaveMatrix = (t: number) => {
      // Deep black base matching media_1797363370112 (rotated horizontal)
      ctx.fillStyle = '#040208';
      ctx.fillRect(0, 0, width, height);

      const spacing = 18;
      const cols = Math.ceil(width / spacing);
      const rows = Math.ceil(height / spacing);

      for (let r = 0; r < rows; r++) {
        const ny = r / Math.max(1, rows);
        for (let c = 0; c < cols; c++) {
          const nx = c / Math.max(1, cols);
          // Smooth flowing wave field across the dot grid
          const wave1 = Math.sin(nx * 5.2 - t * 1.15 + Math.cos(ny * 3.1 + t * 0.6));
          const wave2 = Math.cos(ny * 4.4 + nx * 2.8 + t * 0.85);
          const intensity = Math.max(0, Math.min(1, (wave1 * 0.55 + wave2 * 0.45 + 0.5) * 0.92));

          if (intensity < 0.14) continue;

          const px = c * spacing + spacing * 0.5;
          const py = r * spacing + spacing * 0.5;
          const radius = 1.4 + intensity * 3.6;

          // Deep violet -> bright lavender -> crisp lilac-white highlight
          const red = Math.round(91 + intensity * 145);
          const green = Math.round(35 + intensity * 172);
          const blue = Math.round(205 + intensity * 50);
          ctx.fillStyle = `rgba(${red}, ${green}, ${blue}, ${(0.22 + intensity * 0.72).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(px, py, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const drawSunsetHorizontal = (t: number) => {
      // Smooth dark midnight -> royal violet -> magenta -> warm burnt orange sweep (media_1797363601295)
      const shift = Math.sin(t * 0.7) * 0.08;
      const grad = ctx.createLinearGradient(0, 0, width, height * (0.85 + shift));
      grad.addColorStop(0, '#090315');
      grad.addColorStop(0.32, '#240A59');
      grad.addColorStop(0.58, '#5E18D8');
      grad.addColorStop(0.78, '#B8347B');
      grad.addColorStop(1, '#D86B22');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Darken top edge slightly so foreground typography remains crisp
      const topShade = ctx.createLinearGradient(0, 0, 0, height);
      topShade.addColorStop(0, 'rgba(7, 3, 13, 0.65)');
      topShade.addColorStop(0.6, 'rgba(7, 3, 13, 0.28)');
      topShade.addColorStop(1, 'rgba(7, 3, 13, 0.52)');
      ctx.fillStyle = topShade;
      ctx.fillRect(0, 0, width, height);
    };

    const render = (now: number) => {
      const t = reducedMotion ? 0 : (now - startTime) * 0.00075;

      if (variant === 'fluid-silk') drawFluidSilk(t);
      else if (variant === 'fluid-purple-black') drawFluidPurpleBlack(t);
      else if (variant === 'dot-wave-matrix') drawDotWaveMatrix(t);
      else drawSunsetHorizontal(t);

      if (!reducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    };
  }, [variant]);

  return <canvas ref={canvasRef} className="studio-aura-canvas" aria-hidden="true" />;
};
