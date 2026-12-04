import { useEffect, useRef } from 'react';
import { PITCH_LENGTH, PITCH_WIDTH, type MatchFrame } from '@pitch-command/shared';

interface PitchCanvasProps {
  frame: MatchFrame | null;
  homeColor: string;
  homeSecondary: string;
  awayColor: string;
  awaySecondary: string;
  showNames?: boolean;
}

/**
 * Decoupled High-DPI Canvas 2D renderer for the 22-player match simulation.
 * Uses requestAnimationFrame interpolation so rendering FPS never affects server simulation.
 */
export function PitchCanvas({
  frame,
  homeColor,
  homeSecondary,
  awayColor,
  awaySecondary,
  showNames = true,
}: PitchCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevFrameRef = useRef<MatchFrame | null>(null);
  const currFrameRef = useRef<MatchFrame | null>(null);
  const frameTimeRef = useRef<number>(performance.now());

  useEffect(() => {
    if (!frame) return;
    prevFrameRef.current = currFrameRef.current ?? frame;
    currFrameRef.current = frame;
    frameTimeRef.current = performance.now();
  }, [frame]);

  useEffect(() => {
    let rafId = 0;

    const draw = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(draw);
        return;
      }

      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(300, Math.floor(rect.width * dpr));
      const targetH = Math.max(180, Math.floor(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);

      const w = rect.width;
      const h = rect.height;

      // Compute aspect-preserving pitch viewport inside container
      const pad = 12;
      const availW = Math.max(100, w - pad * 2);
      const availH = Math.max(80, h - pad * 2);
      const pitchAspect = PITCH_LENGTH / PITCH_WIDTH; // 1.6
      let drawW = availW;
      let drawH = drawW / pitchAspect;
      if (drawH > availH) {
        drawH = availH;
        drawW = drawH * pitchAspect;
      }
      const ox = (w - drawW) / 2;
      const oy = (h - drawH) / 2;
      const sx = drawW / PITCH_LENGTH;
      const sy = drawH / PITCH_WIDTH;

      // Background
      ctx.fillStyle = '#09111c';
      ctx.fillRect(0, 0, w, h);

      // Pitch grass stripes
      const stripes = 10;
      const stripeW = drawW / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#155e2e' : '#186a35';
        ctx.fillRect(ox + i * stripeW, oy, stripeW + 0.5, drawH);
      }

      // Pitch markings
      ctx.strokeStyle = 'rgba(255,255,255,0.78)';
      ctx.lineWidth = 1.5;

      // Outer touchline/goal line
      ctx.strokeRect(ox, oy, drawW, drawH);

      // Halfway line & center circle
      ctx.beginPath();
      ctx.moveTo(ox + drawW / 2, oy);
      ctx.lineTo(ox + drawW / 2, oy + drawH);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(ox + drawW / 2, oy + drawH / 2, 138 * sx, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ox + drawW / 2, oy + drawH / 2, 3, 0, Math.PI * 2);
      ctx.fill();

      // Penalty boxes (250 deep, 590 wide) & 6-yard boxes
      const penW = 250 * sx;
      const penH = 590 * sy;
      const penY = oy + (drawH - penH) / 2;
      ctx.strokeRect(ox, penY, penW, penH);
      ctx.strokeRect(ox + drawW - penW, penY, penW, penH);

      const sixW = 84 * sx;
      const sixH = 270 * sy;
      const sixY = oy + (drawH - sixH) / 2;
      ctx.strokeRect(ox, sixY, sixW, sixH);
      ctx.strokeRect(ox + drawW - sixW, sixY, sixW, sixH);

      // Penalty spots
      ctx.beginPath();
      ctx.arc(ox + 165 * sx, oy + drawH / 2, 2.5, 0, Math.PI * 2);
      ctx.arc(ox + drawW - 165 * sx, oy + drawH / 2, 2.5, 0, Math.PI * 2);
      ctx.fill();

      // Goals
      const goalH = 112 * sy;
      const goalY = oy + (drawH - goalH) / 2;
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(ox - 7, goalY, 7, goalH);
      ctx.fillRect(ox + drawW, goalY, 7, goalH);
      ctx.strokeRect(ox - 7, goalY, 7, goalH);
      ctx.strokeRect(ox + drawW, goalY, 7, goalH);

      const curr = currFrameRef.current;
      const prev = prevFrameRef.current;
      if (curr) {
        const alpha = Math.min(1, (now - frameTimeRef.current) / 100);
        const prevMap = new Map(prev?.players.map((p) => [p.id, p]));
        const radius = Math.max(7.5, Math.min(13, drawW * 0.0145));

        // Draw 22 players
        for (const p of curr.players) {
          const pp = prevMap.get(p.id);
          const lx = pp ? pp.x + (p.x - pp.x) * alpha : p.x;
          const ly = pp ? pp.y + (p.y - pp.y) * alpha : p.y;
          const px = ox + lx * sx;
          const py = oy + ly * sy;

          const fill = p.side === 'HOME' ? homeColor : awayColor;
          const stroke = p.side === 'HOME' ? homeSecondary : awaySecondary;

          // Active carrier halo
          if (p.hasBall) {
            ctx.beginPath();
            ctx.arc(px, py, radius + 4.5, 0, Math.PI * 2);
            ctx.strokeStyle = '#facc15';
            ctx.lineWidth = 2;
            ctx.stroke();
          }

          // Facing triangle indicator
          const fx = px + Math.cos(p.facing) * (radius + 3);
          const fy = py + Math.sin(p.facing) * (radius + 3);
          ctx.beginPath();
          ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
          ctx.fillStyle = '#fde047';
          ctx.fill();

          // Player marker circle
          ctx.beginPath();
          ctx.arc(px, py, radius, 0, Math.PI * 2);
          ctx.fillStyle = fill;
          ctx.fill();
          ctx.strokeStyle = stroke;
          ctx.lineWidth = 1.8;
          ctx.stroke();

          // Shirt number
          ctx.fillStyle = stroke;
          ctx.font = `700 ${Math.max(8, Math.round(radius * 0.92))}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(p.shirtNumber), px, py + 0.5);

          // Optional name label (only for ball carrier or when pitch is wide enough)
          if (showNames && (p.hasBall || drawW > 540)) {
            ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
            const label = p.name.length > 6 ? p.name.slice(0, 6) : p.name;
            ctx.font = `500 ${Math.max(8, Math.round(radius * 0.8))}px sans-serif`;
            const tw = ctx.measureText(label).width + 6;
            ctx.fillRect(px - tw / 2, py + radius + 2, tw, 12);
            ctx.fillStyle = '#f8fafc';
            ctx.fillText(label, px, py + radius + 8);
          }
        }

        // Draw ball + height shadow
        const bx0 = prev?.ball.x ?? curr.ball.x;
        const by0 = prev?.ball.y ?? curr.ball.y;
        const bz0 = prev?.ball.z ?? curr.ball.z;
        const blx = bx0 + (curr.ball.x - bx0) * alpha;
        const bly = by0 + (curr.ball.y - by0) * alpha;
        const blz = bz0 + (curr.ball.z - bz0) * alpha;
        const bpx = ox + blx * sx;
        const bpy = oy + bly * sy;
        const ballR = Math.max(4, radius * 0.45) + Math.min(3, blz * 0.08);

        // Shadow
        ctx.beginPath();
        ctx.ellipse(bpx + 2, bpy + 3 + blz * 0.12, ballR, ballR * 0.7, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fill();

        // Ball
        ctx.beginPath();
        ctx.arc(bpx, bpy - blz * 0.15, ballR, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [homeColor, homeSecondary, awayColor, awaySecondary, showNames]);

  return (
    <canvas
      ref={canvasRef}
      className="h-full w-full touch-none rounded-lg"
    />
  );
}
