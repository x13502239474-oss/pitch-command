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
 * Broadcast-grade High-DPI Canvas 2D renderer for the 22-player match simulation.
 * Features stadium turf vignette, penalty D-arcs, goal nets, ball trail,
 * stamina rings, directional chevrons, and animated GOAL broadcast overlay.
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
  const ballTrailRef = useRef<Array<{ x: number; y: number }>>([]);
  const lastGoalSeqRef = useRef<number>(0);
  const goalBannerUntilRef = useRef<number>(0);
  const goalBannerTextRef = useRef<string>('');

  useEffect(() => {
    if (!frame) return;
    prevFrameRef.current = currFrameRef.current ?? frame;
    currFrameRef.current = frame;
    frameTimeRef.current = performance.now();

    ballTrailRef.current.push({ x: frame.ball.x, y: frame.ball.y });
    if (ballTrailRef.current.length > 10) {
      ballTrailRef.current.shift();
    }

    const latestGoal = [...frame.recentEvents].reverse().find((e) => e.type === 'GOAL');
    if (latestGoal && latestGoal.sequence > lastGoalSeqRef.current) {
      lastGoalSeqRef.current = latestGoal.sequence;
      goalBannerUntilRef.current = performance.now() + 2600;
      goalBannerTextRef.current = latestGoal.description;
    }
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

      const pad = 16;
      const availW = Math.max(100, w - pad * 2);
      const availH = Math.max(80, h - pad * 2);
      const pitchAspect = PITCH_LENGTH / PITCH_WIDTH;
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

      // Stadium dark apron
      ctx.fillStyle = '#07111a';
      ctx.fillRect(0, 0, w, h);

      // Outer grass apron around touchlines
      ctx.fillStyle = '#0e3f21';
      ctx.fillRect(ox - 8, oy - 8, drawW + 16, drawH + 16);

      // Mowed stadium turf stripes (14 crisp stripes)
      const stripes = 14;
      const stripeW = drawW / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#14582c' : '#186634';
        ctx.fillRect(ox + i * stripeW, oy, stripeW + 0.6, drawH);
      }

      // Subtle stadium floodlight radial glow
      const flood = ctx.createRadialGradient(
        ox + drawW / 2,
        oy + drawH / 2,
        drawW * 0.08,
        ox + drawW / 2,
        oy + drawH / 2,
        drawW * 0.68
      );
      flood.addColorStop(0, 'rgba(255,255,255,0.06)');
      flood.addColorStop(1, 'rgba(0,0,0,0.22)');
      ctx.fillStyle = flood;
      ctx.fillRect(ox, oy, drawW, drawH);

      // Crisp chalk markings
      ctx.strokeStyle = 'rgba(255,255,255,0.84)';
      ctx.lineWidth = 1.6;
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

      // Penalty boxes, 6-yard boxes & Penalty D-arcs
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

      // Penalty spots + D-arcs
      const leftSpotX = ox + 165 * sx;
      const rightSpotX = ox + drawW - 165 * sx;
      const midY = oy + drawH / 2;
      ctx.beginPath();
      ctx.arc(leftSpotX, midY, 2.6, 0, Math.PI * 2);
      ctx.arc(rightSpotX, midY, 2.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(leftSpotX, midY, 138 * sx, -0.65, 0.65);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rightSpotX, midY, 138 * sx, Math.PI - 0.65, Math.PI + 0.65);
      ctx.stroke();

      // Corner arcs
      const cr = 16 * sx;
      ctx.beginPath(); ctx.arc(ox, oy, cr, 0, Math.PI / 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(ox + drawW, oy, cr, Math.PI / 2, Math.PI); ctx.stroke();
      ctx.beginPath(); ctx.arc(ox, oy + drawH, cr, -Math.PI / 2, 0); ctx.stroke();
      ctx.beginPath(); ctx.arc(ox + drawW, oy + drawH, cr, Math.PI, Math.PI * 1.5); ctx.stroke();

      // Goals with net cross-hatching
      const goalH = 112 * sy;
      const goalY = oy + (drawH - goalH) / 2;
      const goalDepth = 9;
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(ox - goalDepth, goalY, goalDepth, goalH);
      ctx.fillRect(ox + drawW, goalY, goalDepth, goalH);
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.strokeRect(ox - goalDepth, goalY, goalDepth, goalH);
      ctx.strokeRect(ox + drawW, goalY, goalDepth, goalH);

      const curr = currFrameRef.current;
      const prev = prevFrameRef.current;
      if (curr) {
        const alpha = Math.min(1, (now - frameTimeRef.current) / 100);
        const prevMap = new Map(prev?.players.map((p) => [p.id, p]));
        const radius = Math.max(8, Math.min(13.5, drawW * 0.015));

        // Ball motion trail
        const trail = ballTrailRef.current;
        if (trail.length > 2) {
          for (let i = 1; i < trail.length; i++) {
            const t0 = trail[i - 1];
            const t1 = trail[i];
            ctx.beginPath();
            ctx.moveTo(ox + t0.x * sx, oy + t0.y * sy);
            ctx.lineTo(ox + t1.x * sx, oy + t1.y * sy);
            ctx.strokeStyle = `rgba(255, 255, 255, ${(i / trail.length) * 0.28})`;
            ctx.lineWidth = Math.max(1.2, (i / trail.length) * 3.2);
            ctx.stroke();
          }
        }

        // Draw 22 players
        for (const p of curr.players) {
          const pp = prevMap.get(p.id);
          const lx = pp ? pp.x + (p.x - pp.x) * alpha : p.x;
          const ly = pp ? pp.y + (p.y - pp.y) * alpha : p.y;
          const px = ox + lx * sx;
          const py = oy + ly * sy;

          const fill = p.side === 'HOME' ? homeColor : awayColor;
          const stroke = p.side === 'HOME' ? homeSecondary : awaySecondary;

          // Ground shadow
          ctx.beginPath();
          ctx.ellipse(px + 1.5, py + 3.5, radius * 0.95, radius * 0.65, 0, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(0,0,0,0.34)';
          ctx.fill();

          // Active carrier broadcast ring
          if (p.hasBall) {
            ctx.beginPath();
            ctx.arc(px, py, radius + 5, 0, Math.PI * 2);
            ctx.strokeStyle = '#facc15';
            ctx.lineWidth = 2.2;
            ctx.stroke();
          }

          // Subtle stamina arc outside marker
          const stamRatio = Math.max(0, Math.min(1, p.stamina / 100));
          ctx.beginPath();
          ctx.arc(px, py, radius + 2.2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * stamRatio);
          ctx.strokeStyle = stamRatio > 0.6 ? 'rgba(52,211,153,0.75)' : stamRatio > 0.35 ? 'rgba(251,191,36,0.85)' : 'rgba(248,113,113,0.9)';
          ctx.lineWidth = 1.6;
          ctx.stroke();

          // Directional chevron
          const fx = px + Math.cos(p.facing) * (radius + 4);
          const fy = py + Math.sin(p.facing) * (radius + 4);
          ctx.beginPath();
          ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
          ctx.fillStyle = '#fde047';
          ctx.fill();

          // Player jersey disc with subtle gradient sheen
          const pg = ctx.createRadialGradient(px - radius * 0.3, py - radius * 0.3, 1, px, py, radius);
          pg.addColorStop(0, fill);
          pg.addColorStop(1, fill);
          ctx.beginPath();
          ctx.arc(px, py, radius, 0, Math.PI * 2);
          ctx.fillStyle = pg;
          ctx.fill();
          ctx.strokeStyle = stroke;
          ctx.lineWidth = 1.8;
          ctx.stroke();

          // Shirt number
          ctx.fillStyle = stroke;
          ctx.font = `800 ${Math.max(8, Math.round(radius * 0.9))}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(p.shirtNumber), px, py + 0.5);

          // Broadcast nameplate
          if (showNames && (p.hasBall || drawW > 520)) {
            const label = p.name.length > 7 ? p.name.slice(0, 7) : p.name;
            ctx.font = `600 ${Math.max(8, Math.round(radius * 0.78))}px system-ui, sans-serif`;
            const tw = ctx.measureText(label).width + 8;
            ctx.fillStyle = p.hasBall ? 'rgba(234, 179, 8, 0.92)' : 'rgba(7, 11, 20, 0.8)';
            ctx.beginPath();
            ctx.roundRect(px - tw / 2, py + radius + 3, tw, 13, 4);
            ctx.fill();
            ctx.fillStyle = p.hasBall ? '#090f1a' : '#f8fafc';
            ctx.fillText(label, px, py + radius + 9.5);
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
        const ballR = Math.max(4.4, radius * 0.45) + Math.min(3, blz * 0.08);

        ctx.beginPath();
        ctx.ellipse(bpx + 2, bpy + 3 + blz * 0.14, ballR, ballR * 0.7, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(bpx, bpy - blz * 0.16, ballR, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }

      // Broadcast GOAL! Overlay Banner
      if (now < goalBannerUntilRef.current) {
        const bw = Math.min(drawW * 0.82, 420);
        const bh = 56;
        const bx = (w - bw) / 2;
        const by = oy + 18;
        ctx.fillStyle = 'rgba(6, 12, 22, 0.92)';
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 12);
        ctx.fill();
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#34d399';
        ctx.font = '900 15px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('GOAL! 进球播报', w / 2, by + 20);

        ctx.fillStyle = '#f8fafc';
        ctx.font = '600 11px system-ui, sans-serif';
        const txt = goalBannerTextRef.current.slice(0, 34);
        ctx.fillText(txt, w / 2, by + 40);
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
      className="h-full w-full touch-none rounded-xl shadow-2xl"
    />
  );
}
