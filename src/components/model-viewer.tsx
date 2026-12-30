"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { PRINTER } from "@/lib/pricing";
import type { Placement, Transform } from "@/lib/stl";
import type { CameraKind, GizmoMode, ViewerApi, ViewerState, ViewerView } from "@/lib/viewer3d";

type Props = {
  positions: Float32Array | null;
  tint: string;
  dims: { width: number; depth: number; height: number } | null;
  transform: Transform;
  placement: Placement;
  editable?: boolean;
  mode?: GizmoMode | null;
  onMode?: (mode: GizmoMode) => void;
  snapTranslate?: number | null;
  snapRotate?: number | null;
  onChange?: (transform: Transform, placement: Placement) => void;
  onDragEnd?: () => void;
  fileName?: string | null;
  onRemove?: () => void;
  notice?: string | null;
};

const VIEWS: { key: ViewerView; label: string; hint: string }[] = [
  { key: "iso", label: "ISO", hint: "Isometric view" },
  { key: "top", label: "Top", hint: "Look straight down the Z axis" },
  { key: "bottom", label: "Bot", hint: "Look at the underside" },
  { key: "front", label: "Front", hint: "Front view" },
  { key: "back", label: "Back", hint: "Back view" },
  { key: "left", label: "Left", hint: "Left side view" },
  { key: "right", label: "Right", hint: "Right side view" },
];

const MODES: { key: GizmoMode; label: string; path: string }[] = [
  { key: "translate", label: "Move", path: "M12 3v18M3 12h18m0 0-3-3m3 3-3 3M6 9 3 12m3-3-3 3m15-3-3-3m3 3-3 3" },
  { key: "rotate", label: "Rotate", path: "M20 12a8 8 0 1 1-3-6.2M20 4v5h-5" },
  { key: "scale", label: "Scale", path: "M14 4h6v6M4 20l16-16M4 14v6h6" },
];

const round1 = (v: number) => (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10);

export function ModelViewer({
  positions,
  tint,
  dims,
  transform,
  placement,
  editable = false,
  mode = null,
  onMode,
  snapTranslate = null,
  snapRotate = null,
  onChange,
  onDragEnd,
  fileName,
  onRemove,
  notice,
}: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const changeRef = useRef<Props["onChange"]>(undefined);
  const dragEndRef = useRef<Props["onDragEnd"]>(undefined);

  useEffect(() => {
    changeRef.current = onChange;
    dragEndRef.current = onDragEnd;
  }, [onChange, onDragEnd]);

  const [api, setApi] = useState<ViewerApi | null>(null);
  const [fallback, setFallback] = useState(false);
  const [grid, setGrid] = useState(true);
  const [box, setBox] = useState(false);
  const [wire, setWire] = useState(false);
  const [view, setView] = useState<ViewerView | null>("iso");
  const [cameraKind, setCameraKind] = useState<CameraKind>("perspective");

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let scene: ViewerApi | null = null;
    let cancelled = false;
    import("@/lib/viewer3d")
      .then(({ createScene }) => {
        if (cancelled) return;
        scene = createScene(host, {
          editable,
          onChange: (t, p) => changeRef.current?.(t, p),
          onDragEnd: () => dragEndRef.current?.(),
          onOrbit: () => setView(null),
        });
        setApi(scene);
      })
      .catch(() => {
        if (!cancelled) setFallback(true);
      });
    return () => {
      cancelled = true;
      scene?.dispose();
    };
  }, [editable]);

  const state: ViewerState = useMemo(
    () => ({
      positions,
      tint,
      wireframe: wire,
      grid,
      box,
      view,
      camera: cameraKind,
      mode: editable ? mode : null,
      snapTranslate,
      snapRotate,
      transform,
      placement,
    }),
    [positions, tint, wire, grid, box, view, cameraKind, editable, mode, snapTranslate, snapRotate, transform, placement]
  );

  useEffect(() => {
    api?.update(state);
  }, [api, state]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const digit = Number(e.key);
      if (Number.isInteger(digit) && digit >= 1 && digit <= VIEWS.length) {
        setView(VIEWS[digit - 1].key);
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "o") setCameraKind((c) => (c === "orthographic" ? "perspective" : "orthographic"));
      if (key === "f") api?.fit();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [api]);

  const toggles: { key: string; label: string; on: boolean; run: () => void; path: string }[] = [
    { key: "ortho", label: "Orthographic camera", on: cameraKind === "orthographic", run: () => setCameraKind((c) => (c === "orthographic" ? "perspective" : "orthographic")), path: "M4 8h16v8H4zM4 8 8 4h8l4 4M4 16l4 4h8l4-4" },
    { key: "grid", label: "Plate grid", on: grid, run: () => setGrid((v) => !v), path: "M3 9h18M3 15h18M9 3v18M15 3v18" },
    { key: "box", label: "Bounding box", on: box, run: () => setBox((v) => !v), path: "M5 5h14v14H5zM5 12h14" },
    { key: "wire", label: "Wireframe", on: wire, run: () => setWire((v) => !v), path: "M12 3 3 9l9 12 9-12-9-6ZM3 9h18M12 3v18" },
    { key: "fit", label: "Zoom to fit", on: false, run: () => api?.fit(), path: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" },
    { key: "reset", label: "Reset view", on: false, run: () => { setView("iso"); api?.fit(); }, path: "M3 12a9 9 0 1 0 3-6.7M3 4v5h5" },
  ];

  return (
    <div className="relative overflow-hidden rounded-2xl border border-line bg-[linear-gradient(160deg,#f2f7f5,#e7efec)]">
      <div className="relative">
        {fileName && (
          <div className="absolute left-4 top-4 z-10 max-w-[55%] truncate rounded-lg border border-line bg-white/90 px-3 py-1.5 font-mono text-xs text-ink">
            {fileName}
          </div>
        )}
        {fileName && onRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="absolute right-4 top-4 z-10 rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:border-ink"
          >
            × Remove
          </button>
        )}

        <div ref={hostRef} className="h-[340px] w-full sm:h-[440px]" />

        {fallback && <PlateFallback dims={dims} tint={tint} />}

        {editable && onMode && (
          <div className="absolute left-3 top-1/2 z-10 flex -translate-y-1/2 flex-col gap-1.5 rounded-xl border border-line bg-white/85 p-1.5 backdrop-blur">
            {MODES.map((m) => (
              <button
                key={m.key}
                type="button"
                title={`${m.label} the part`}
                aria-label={`${m.label} the part`}
                aria-pressed={mode === m.key}
                onClick={() => onMode(m.key)}
                className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                  mode === m.key
                    ? "border-brand-dark bg-brand text-white"
                    : "border-transparent text-ink-soft hover:border-line hover:bg-mist"
                }`}
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d={m.path} />
                </svg>
              </button>
            ))}
          </div>
        )}

        {notice && (
          <p className="absolute inset-x-4 bottom-4 z-10 rounded-xl border border-line bg-white/95 px-4 py-3 text-xs leading-5 text-ink-soft">
            {notice}
          </p>
        )}

        <div className="pointer-events-none absolute bottom-4 left-4 z-10 flex flex-wrap items-center gap-2">
          <span className="rounded-lg border border-line bg-white/90 px-3 py-1.5 font-mono text-xs">
            {dims ? (
              <>
                <span className="font-bold text-brand">W {round1(dims.width)}</span>{" "}
                <span className="font-bold text-brand">D {round1(dims.depth)}</span>{" "}
                <span className="font-bold text-brand">H {round1(dims.height)}</span> mm
              </>
            ) : (
              "no model measured"
            )}
          </span>
          {editable && positions && (
            <span className="rounded-lg border border-line bg-white/90 px-3 py-1.5 font-mono text-[11px] text-ink-soft">
              X {round1(placement.x)} · Y {round1(placement.y)} · Z {round1(placement.z)} mm · {round1(transform.scale)}% ·
              RX {transform.rotationX}° RY {transform.rotationY}° RZ {transform.rotationZ}°
            </span>
          )}
        </div>
        <span className="pointer-events-none absolute bottom-4 right-4 z-10 rounded-lg border border-line bg-white/90 px-3 py-1.5 font-mono text-[11px] text-ink-soft">
          {PRINTER.label} · {PRINTER.bed.width} × {PRINTER.bed.depth} × {PRINTER.bed.height} mm
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-white/70 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1">
          {VIEWS.map((v, i) => (
            <button
              key={v.key}
              type="button"
              title={v.hint}
              aria-label={v.hint}
              aria-pressed={view === v.key}
              onClick={() => setView(v.key)}
              className={`rounded-md px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wider transition ${
                view === v.key ? "bg-brand text-white" : "text-ink-soft hover:bg-mist hover:text-ink"
              }`}
            >
              {v.label}
              <span className="ml-1 hidden text-[9px] font-normal opacity-60 sm:inline">{i + 1}</span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          {toggles.map((t) => (
            <button
              key={t.key}
              type="button"
              title={t.label}
              aria-label={t.label}
              aria-pressed={t.on || undefined}
              onClick={t.run}
              className={`flex h-7 w-7 items-center justify-center rounded-md border transition ${
                t.on ? "border-brand-dark bg-brand text-white" : "border-transparent text-ink-soft hover:border-line hover:bg-mist"
              }`}
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d={t.path} />
              </svg>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function PlateFallback({ dims, tint }: { dims: Props["dims"]; tint: string }) {
  const bed = PRINTER.bed;
  const scale = 300 / bed.width;
  const w = dims ? Math.min(dims.width, bed.width) * scale : 0;
  const d = dims ? Math.min(dims.depth, bed.depth) * scale : 0;
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-[linear-gradient(160deg,#f2f7f5,#e7efec)]">
      <svg viewBox={`0 0 ${bed.width * scale} ${bed.depth * scale}`} className="h-[62%] w-[70%]" role="img" aria-label="Top-down plate footprint">
        <rect x="0" y="0" width={bed.width * scale} height={bed.depth * scale} rx="6" fill="#2b3138" />
        <rect x={bed.width * scale * 0.055} y="0" width={bed.width * scale * 0.11} height={bed.depth * scale} fill="#8f9aa4" opacity="0.35" />
        <rect x={bed.width * scale * 0.835} y="0" width={bed.width * scale * 0.11} height={bed.depth * scale} fill="#8f9aa4" opacity="0.35" />
        {dims && <rect x={(bed.width * scale - w) / 2} y={(bed.depth * scale - d) / 2} width={w} height={d} fill={tint} stroke="#ffffff" strokeWidth="1.5" opacity="0.9" />}
      </svg>
      <p className="absolute bottom-16 left-1/2 -translate-x-1/2 rounded-lg bg-white/90 px-3 py-1.5 text-[11px] text-ink-soft">
        Top-down footprint — 3D preview needs WebGL, which this browser has disabled.
      </p>
    </div>
  );
}
