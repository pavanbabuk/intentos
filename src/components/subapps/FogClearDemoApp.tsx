import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, Radio, RotateCcw } from 'lucide-react';
import type { CanvasNode, SurfaceTier } from '../../core/types';
import { useStateBusChannel } from '../../core/stateBus';

interface FogClearDemoAppProps {
  node: CanvasNode;
  tier?: SurfaceTier;
  /** Fired only when a live camera stream was actually stopped. */
  onCameraStopped?: () => void;
}

const CANVAS_W = 960;
const CANVAS_H = 540;

/**
 * Hardware cutoff helper: immediately stops all MediaStream tracks and clears
 * the video element's srcObject so browser camera indicators turn off right away.
 */
export function stopMediaStream(
  stream: MediaStream | null,
  videoEl?: HTMLVideoElement | null
): void {
  if (stream) {
    for (const track of stream.getTracks()) {
      track.stop();
    }
  }
  if (videoEl) {
    videoEl.pause?.();
    videoEl.srcObject = null;
  }
}

/**
 * Pure code-first optical reveal canvas: draws a crisp procedural horizon
 * calibration scene beneath a wipeable condensation fog layer. Optionally
 * accepts live local webcam frames with graceful fallback when unavailable.
 */
export function FogClearDemoApp({ node, tier = 'canvas', onCameraStopped }: FogClearDemoAppProps) {
  const sceneRef = useRef<HTMLCanvasElement>(null);
  const fogRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const drawingRef = useRef(false);
  const mountedRef = useRef(true);
  const tierRef = useRef<SurfaceTier>(tier);
  const prevTierRef = useRef<SurfaceTier>(tier);
  tierRef.current = tier;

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
    ctx.arc(CANVAS_W * 0.72, CANVAS_H * 0.33, 46, 0, Math.PI * 2);
    ctx.fill();

    // Layered topographic ridges
    const drawRidge = (pts: Array<[number, number]>, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, CANVAS_H);
      pts.forEach(([x, y]) => ctx.lineTo(x * CANVAS_W, y * CANVAS_H));
      ctx.lineTo(CANVAS_W, CANVAS_H);
      ctx.closePath();
      ctx.fill();
    };

    drawRidge(
      [[0, 0.65], [0.15, 0.49], [0.31, 0.58], [0.49, 0.42], [0.66, 0.56], [0.84, 0.45], [1, 0.55]],
      '#183636'
    );
    drawRidge(
      [[0, 0.76], [0.18, 0.62], [0.37, 0.72], [0.57, 0.57], [0.78, 0.68], [1, 0.63]],
      '#112728'
    );

    // Subtle optical focus reticles
    ctx.strokeStyle = 'rgba(232, 243, 242, 0.32)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(CANVAS_W / 2, CANVAS_H / 2, 92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(CANVAS_W / 2 - 122, CANVAS_H / 2);
    ctx.lineTo(CANVAS_W / 2 - 72, CANVAS_H / 2);
    ctx.moveTo(CANVAS_W / 2 + 72, CANVAS_H / 2);
    ctx.lineTo(CANVAS_W / 2 + 122, CANVAS_H / 2);
    ctx.stroke();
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
    for (let i = 0; i < 220; i += 1) {
      const x = (i * 151) % CANVAS_W;
      const y = (i * 97 + (i % 7) * 29) % CANVAS_H;
      const r = 2 + (i % 5) * 1.8;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    setRevealedPct(0);
  }, [fogDensity]);

  const stopCamera = useCallback(() => {
    if (!streamRef.current && !videoRef.current?.srcObject) {
      setCameraActive(false);
      return;
    }
    stopMediaStream(streamRef.current, videoRef.current);
    streamRef.current = null;
    setCameraActive(false);
    onCameraStopped?.();
    setCameraNote(null);
    const ctx = sceneRef.current?.getContext('2d');
    if (ctx) drawProceduralScene(ctx);
  }, [drawProceduralScene, onCameraStopped]);

  useEffect(() => {
    const sceneCanvas = sceneRef.current;
    if (!sceneCanvas) return;
    const ctx = sceneCanvas.getContext('2d');
    if (!ctx) return;
    drawProceduralScene(ctx);
    paintFogLayer();
  }, [drawProceduralScene, paintFogLayer]);

  // Immediately stop hardware camera when stepping down from Full-Bleed or Sheet
  useEffect(() => {
    const prev = prevTierRef.current;
    prevTierRef.current = tier;
    const exitedFullBleed = prev === 'fullbleed' && tier !== 'fullbleed';
    const exitedSheetToCanvas = prev === 'sheet' && tier === 'canvas';
    if (exitedFullBleed || exitedSheetToCanvas) {
      stopCamera();
    }
  }, [stopCamera, tier]);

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
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopMediaStream(streamRef.current, videoRef.current);
      streamRef.current = null;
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
    // Sample sparsely for fast zero-jank readout at 960x540
    for (let i = 3; i < data.length; i += 128) {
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

    const scaledRadius = brushRadius * (CANVAS_W / 520);
    ctx.globalCompositeOperation = 'destination-out';
    const rg = ctx.createRadialGradient(x, y, scaledRadius * 0.25, x, y, scaledRadius);
    rg.addColorStop(0, 'rgba(0,0,0,1)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(x, y, scaledRadius, 0, Math.PI * 2);
    ctx.fill();
  };

  const toggleCamera = async () => {
    if (cameraActive) {
      stopCamera();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraNote('Camera API unavailable here — continuing with code-first optical scene.');
      return;
    }
    const launchTier = tierRef.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } });
      // Guard race: if user exited Full-Bleed/Sheet or unmounted while permission prompt was open, stop immediately
      if (!mountedRef.current || (launchTier === 'fullbleed' && tierRef.current !== 'fullbleed')) {
        stopMediaStream(stream, null);
        return;
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        void videoRef.current.play().catch(() => {});
      }
      setCameraActive(true);
      setCameraNote(null);
    } catch {
      setCameraNote('Camera permission unavailable — using local procedural scene instead.');
    }
  };

  const isFullBleed = tier === 'fullbleed';

  const lensBlock = (
    <div
      className={
        isFullBleed
          ? 'relative h-screen w-screen overflow-hidden bg-[#102124]'
          : 'relative overflow-hidden rounded-xl border border-[var(--border-card)] bg-[#102124]'
      }
    >
      <video ref={videoRef} playsInline muted className="hidden" />
      <canvas
        ref={sceneRef}
        width={CANVAS_W}
        height={CANVAS_H}
        className={isFullBleed ? 'block h-full w-full object-cover touch-none' : 'block w-full touch-none'}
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
      {revealedPct === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6 text-center">
          <span className="rounded-full bg-black/20 px-4 py-1.5 text-[14px] font-medium text-[#1a1918]/80 backdrop-blur-[2px]">
            Drag across the lens to wipe fog clear
          </span>
        </div>
      )}
      <div
        className={`pointer-events-none absolute rounded-full bg-black/55 px-2.5 py-1 font-mono-tabular text-[11px] font-medium text-white backdrop-blur-sm ${
          isFullBleed ? 'top-4 right-4' : 'top-2.5 right-2.5'
        }`}
      >
        {revealedPct}% clear
      </div>
      {cameraActive && (
        <div
          data-testid="camera-on-indicator"
          role="status"
          className={`pointer-events-none absolute flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm ${
            isFullBleed ? 'top-16 left-4' : 'top-2.5 left-2.5'
          }`}
        >
          <span className="h-2 w-2 rounded-full bg-red-400 motion-safe:animate-pulse" aria-hidden="true" />
          Camera on · on-device only
        </div>
      )}
    </div>
  );

  return (
    <div
      data-testid={isFullBleed ? 'fog-fullbleed-root' : 'fog-canvas-root'}
      className={
        isFullBleed
          ? 'relative h-screen w-screen overflow-hidden bg-[#102124]'
          : 'space-y-3.5'
      }
    >
      {lensBlock}

      <div
        className={
          isFullBleed
            ? 'fixed right-3 bottom-4 left-3 z-[60] mx-auto flex max-w-[740px] flex-col gap-2.5 rounded-2xl border border-white/15 bg-black/55 p-3.5 text-white shadow-2xl backdrop-blur-xl sm:bottom-5'
            : 'space-y-3.5'
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <div className={`flex justify-between ${isFullBleed ? 'text-[11.5px]' : 'text-[12px]'}`}>
              <label
                htmlFor={`fog-brush-${node.id}`}
                className={isFullBleed ? 'font-medium text-white/80' : 'font-medium text-[var(--text-secondary)]'}
              >
                Wipe Radius
              </label>
              <span className={`font-mono-tabular ${isFullBleed ? 'text-white' : 'text-[var(--text-ink)]'}`}>
                {brushRadius} px
              </span>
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
            <div className={`flex justify-between ${isFullBleed ? 'text-[11.5px]' : 'text-[12px]'}`}>
              <label
                htmlFor={`fog-dens-${node.id}`}
                className={isFullBleed ? 'font-medium text-white/80' : 'font-medium text-[var(--text-secondary)]'}
              >
                Fog Density
              </label>
              <span className={`font-mono-tabular ${isFullBleed ? 'text-white' : 'text-[var(--text-ink)]'}`}>
                {fogDensity}%
              </span>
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
              className={
                isFullBleed
                  ? 'inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[12px] font-medium text-white hover:bg-white/20'
                  : 'inline-flex items-center gap-1.5 rounded-full border border-[var(--border-card)] bg-[var(--bg-subtle)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-ink)] hover:bg-[var(--bg-hover)]'
              }
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Re-fog lens
            </button>
            <button
              type="button"
              data-testid="fog-camera-toggle"
              onClick={(e) => {
                e.stopPropagation();
                void toggleCamera();
              }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium transition ${
                isFullBleed
                  ? cameraActive
                    ? 'border-red-400/70 bg-red-600/90 font-semibold text-white hover:bg-red-600'
                    : 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                  : cameraActive
                  ? 'border-red-300 bg-red-50 font-semibold text-red-700 hover:bg-red-100'
                  : 'border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              {cameraActive ? <CameraOff className="h-3.5 w-3.5" /> : <Camera className="h-3.5 w-3.5" />}
              {cameraActive ? 'Stop Camera' : 'Try Live Camera'}
            </button>
          </div>
          <div className={`flex items-center gap-2 text-[11px] ${isFullBleed ? 'text-white/75' : 'text-[var(--text-muted)]'}`}>
            {busVisibility && (
              <span
                data-testid="fog-dehaze-badge"
                className={
                  isFullBleed
                    ? 'inline-flex items-center gap-1 rounded-full border border-[#51b2af]/50 bg-[#152e2d]/80 px-2 py-0.5 font-mono-tabular text-[10px] font-medium text-[#8fd9d7]'
                    : 'inline-flex items-center gap-1 rounded-full border border-[var(--accent-teal-border)] bg-[var(--accent-teal-soft)] px-2 py-0.5 font-mono-tabular text-[10px] font-medium text-[var(--accent-teal-ink)]'
                }
              >
                <Radio className="h-2.5 w-2.5" />
                Synced visibility · {busVisibility.fogDensityPct}% fog
              </span>
            )}
            <span>Runs on this device · nothing recorded</span>
          </div>
        </div>

        {(cameraActive || isFullBleed) && (
          <p
            data-testid="fog-trust-note"
            className={
              isFullBleed
                ? 'text-[11.5px] text-white/80'
                : 'text-[11.5px] text-[var(--text-muted)]'
            }
          >
            Same frame, enhanced by wiping — not a substitute for visibility. Don&rsquo;t use while driving.
            Back, Esc, or Stop Camera cuts the camera instantly.
          </p>
        )}
        {cameraNote && (
          <p
            className={
              isFullBleed
                ? 'rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-[11.5px] text-white/90'
                : 'rounded-lg border border-[var(--border-card)] bg-[var(--bg-subtle)] px-3 py-2 text-[12px] text-[var(--text-secondary)]'
            }
          >
            {cameraNote}
          </p>
        )}
      </div>
    </div>
  );
}
