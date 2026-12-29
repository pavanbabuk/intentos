import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, Radio, RotateCcw } from 'lucide-react';
import type { CanvasNode } from '../../core/types';
import { useStateBusChannel } from '../../core/stateBus';

interface FogClearDemoAppProps {
  node: CanvasNode;
}

const CANVAS_W = 520;
const CANVAS_H = 260;

/**
 * Pure code-first optical reveal canvas: draws a crisp procedural horizon
 * calibration scene beneath a wipeable condensation fog layer. Optionally
 * accepts live local webcam frames with graceful fallback when unavailable.
 */
export function FogClearDemoApp({ node }: FogClearDemoAppProps) {
  const sceneRef = useRef<HTMLCanvasElement>(null);
  const fogRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const drawingRef = useRef(false);

  const [brushRadius, setBrushRadius] = useState(44);
  const [fogDensity, setFogDensity] = useState(84);
  const [revealedPct, setRevealedPct] = useState(0);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraNote, setCameraNote] = useState<string | null>(null);
  const busVisibility = useStateBusChannel('sensitivity.visibilityLevel');

  useEffect(() => {
    if (busVisibility) {
      setFogDensity(busVisibility.fogDensityPct);
    }
  }, [busVisibility]);

  const drawProceduralScene = useCallback((ctx: CanvasRenderingContext2D) => {
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    grad.addColorStop(0, '#102124');
    grad.addColorStop(0.58, '#1e4a49');
    grad.addColorStop(1, '#2c3d3f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Subtle warm sun disc
    ctx.fillStyle = 'rgba(245, 224, 180, 0.88)';
    ctx.beginPath();
    ctx.arc(372, 86, 28, 0, Math.PI * 2);
    ctx.fill();

    // Layered topographic ridges
    const drawRidge = (pts: Array<[number, number]>, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, CANVAS_H);
      pts.forEach(([x, y]) => ctx.lineTo(x, y));
      ctx.lineTo(CANVAS_W, CANVAS_H);
      ctx.closePath();
      ctx.fill();
    };

    drawRidge(
      [[0, 168], [80, 128], [160, 152], [255, 108], [345, 146], [435, 118], [520, 142]],
      '#183636'
    );
    drawRidge(
      [[0, 198], [95, 162], [190, 186], [295, 148], [405, 178], [520, 164]],
      '#112728'
    );

    // Subtle optical focus reticles
    ctx.strokeStyle = 'rgba(232, 243, 242, 0.32)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(CANVAS_W / 2, CANVAS_H / 2, 54, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(CANVAS_W / 2 - 70, CANVAS_H / 2);
    ctx.lineTo(CANVAS_W / 2 - 42, CANVAS_H / 2);
    ctx.moveTo(CANVAS_W / 2 + 42, CANVAS_H / 2);
    ctx.lineTo(CANVAS_W / 2 + 70, CANVAS_H / 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(247, 246, 242, 0.85)';
    ctx.font = '500 11px JetBrains Mono, monospace';
    ctx.fillText('OPTICAL REF · CODE-FIRST SCENE', 18, 26);
    ctx.fillText('ON-DEVICE · ZERO UPLOAD', 18, CANVAS_H - 16);
  }, []);

  const paintFogLayer = useCallback(() => {
    const fogCanvas = fogRef.current;
    if (!fogCanvas) return;
    const ctx = fogCanvas.getContext('2d');
    if (!ctx) return;

    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.fillStyle = `rgba(232, 230, 224, ${(fogDensity / 100).toFixed(2)})`;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Subtle frosted condensation specks (pure deterministic math)
    for (let i = 0; i < 160; i += 1) {
      const x = (i * 97) % CANVAS_W;
      const y = (i * 53 + (i % 7) * 19) % CANVAS_H;
      const r = 1.5 + (i % 5) * 1.1;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(26, 25, 24, 0.56)';
    ctx.font = '500 13px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Drag across the lens to wipe fog clear', CANVAS_W / 2, CANVAS_H / 2 + 4);
    ctx.textAlign = 'start';
    setRevealedPct(0);
  }, [fogDensity]);

  useEffect(() => {
    const sceneCanvas = sceneRef.current;
    if (!sceneCanvas) return;
    const ctx = sceneCanvas.getContext('2d');
    if (!ctx) return;
    drawProceduralScene(ctx);
    paintFogLayer();
  }, [drawProceduralScene, paintFogLayer]);

  // Optional live camera frame loop
  useEffect(() => {
    if (!cameraActive) return;
    let raf = 0;
    const tick = () => {
      const v = videoRef.current;
      const c = sceneRef.current;
      if (v && c && v.readyState >= 2) {
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.drawImage(v, 0, 0, CANVAS_W, CANVAS_H);
        }
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [cameraActive]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const measureReveal = () => {
    const fogCanvas = fogRef.current;
    if (!fogCanvas) return;
    const ctx = fogCanvas.getContext('2d');
    if (!ctx) return;
    const data = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H).data;
    let cleared = 0;
    let total = 0;
    // Sample every 16th pixel for fast zero-jank readout
    for (let i = 3; i < data.length; i += 64) {
      total += 1;
      if (data[i] < 60) cleared += 1;
    }
    setRevealedPct(Math.round((cleared / Math.max(1, total)) * 100));
  };

  const wipeAt = (clientX: number, clientY: number) => {
    const fogCanvas = fogRef.current;
    if (!fogCanvas) return;
    const rect = fogCanvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * CANVAS_W;
    const y = ((clientY - rect.top) / rect.height) * CANVAS_H;
    const ctx = fogCanvas.getContext('2d');
    if (!ctx) return;

    ctx.globalCompositeOperation = 'destination-out';
    const rg = ctx.createRadialGradient(x, y, brushRadius * 0.25, x, y, brushRadius);
    rg.addColorStop(0, 'rgba(0,0,0,1)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(x, y, brushRadius, 0, Math.PI * 2);
    ctx.fill();
  };

  const toggleCamera = async () => {
    if (cameraActive) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setCameraActive(false);
      setCameraNote(null);
      const ctx = sceneRef.current?.getContext('2d');
      if (ctx) drawProceduralScene(ctx);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraNote('Camera API unavailable here — continuing with code-first optical scene.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
      setCameraNote(null);
    } catch {
      setCameraNote('Camera permission unavailable — using local procedural scene instead.');
    }
  };

  return (
    <div className="space-y-3.5">
      <div className="relative overflow-hidden rounded-xl border border-[var(--border-card)] bg-[#102124]">
        <video ref={videoRef} playsInline muted className="hidden" />
        <canvas
          ref={sceneRef}
          width={CANVAS_W}
          height={CANVAS_H}
          className="block w-full touch-none"
        />
        <canvas
          ref={fogRef}
          width={CANVAS_W}
          height={CANVAS_H}
          className="absolute inset-0 h-full w-full cursor-crosshair touch-none"
          aria-label="Fog clear interactive lens canvas"
          onPointerDown={(e) => {
            e.stopPropagation();
            drawingRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            wipeAt(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (!drawingRef.current) return;
            e.stopPropagation();
            wipeAt(e.clientX, e.clientY);
          }}
          onPointerUp={() => {
            drawingRef.current = false;
            measureReveal();
          }}
          onPointerCancel={() => {
            drawingRef.current = false;
          }}
        />
        <div className="pointer-events-none absolute top-2.5 right-2.5 rounded-full bg-black/55 px-2.5 py-1 font-mono-tabular text-[11px] font-medium text-white backdrop-blur-sm">
          {revealedPct}% clear
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <div className="flex justify-between text-[12px]">
            <label htmlFor={`fog-brush-${node.id}`} className="font-medium text-[var(--text-secondary)]">
              Wipe Radius
            </label>
            <span className="font-mono-tabular text-[var(--text-ink)]">{brushRadius} px</span>
          </div>
          <input
            id={`fog-brush-${node.id}`}
            type="range"
            min={18}
            max={96}
            step={2}
            value={brushRadius}
            onChange={(e) => setBrushRadius(Number(e.target.value))}
            className="intentos-slider"
          />
        </div>
        <div className="space-y-1">
          <div className="flex justify-between text-[12px]">
            <label htmlFor={`fog-dens-${node.id}`} className="font-medium text-[var(--text-secondary)]">
              Fog Density
            </label>
            <span className="font-mono-tabular text-[var(--text-ink)]">{fogDensity}%</span>
          </div>
          <input
            id={`fog-dens-${node.id}`}
            type="range"
            min={35}
            max={98}
            step={1}
            value={fogDensity}
            onChange={(e) => setFogDensity(Number(e.target.value))}
            className="intentos-slider"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              paintFogLayer();
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-card)] bg-[var(--bg-subtle)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-ink)] hover:bg-[var(--bg-hover)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Re-fog lens
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void toggleCamera();
            }}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium transition ${
              cameraActive
                ? 'border-[var(--accent-teal)] bg-[var(--accent-teal-soft)] text-[var(--accent-teal-ink)]'
                : 'border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            {cameraActive ? <CameraOff className="h-3.5 w-3.5" /> : <Camera className="h-3.5 w-3.5" />}
            {cameraActive ? 'Stop Camera' : 'Try Live Camera'}
          </button>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
          {busVisibility && (
            <span
              data-testid="fog-dehaze-badge"
              className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-teal-border)] bg-[var(--accent-teal-soft)] px-2 py-0.5 font-mono-tabular text-[10px] font-medium text-[var(--accent-teal-ink)]"
            >
              <Radio className="h-2.5 w-2.5" />
              Dehaze: {busVisibility.dehazePreset} ({busVisibility.fogDensityPct}%)
            </span>
          )}
          <span>100% local canvas processing</span>
        </div>
      </div>

      {cameraNote && (
        <p className="rounded-lg border border-[var(--border-card)] bg-[var(--bg-subtle)] px-3 py-2 text-[12px] text-[var(--text-secondary)]">
          {cameraNote}
        </p>
      )}
    </div>
  );
}
