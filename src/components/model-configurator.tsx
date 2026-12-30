"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ModelViewer } from "./model-viewer";
import {
  IDENTITY_PLACEMENT,
  IDENTITY_TRANSFORM,
  orientedStats,
  parseModel,
  rotateInWorld,
  supportsPreview,
  type MeshStats,
  type Placement,
  type Transform,
} from "@/lib/stl";
import {
  COLORS,
  CURRENCY,
  DEFAULT_CONFIG,
  FINISHINGS,
  FEES,
  INFILLS,
  MATERIALS,
  PRINTER,
  QUALITIES,
  describeConfig,
  money,
  priceQuote,
} from "@/lib/pricing";
import { clearQuoteDraft, loadQuoteDraft, saveQuoteDraft, type QuoteDraft } from "@/lib/quote-draft";
import type { GizmoMode } from "@/lib/viewer3d";

type Props = { mode: "draft" | "job" };
type Pose = { transform: Transform; placement: Placement };
type Fields = { x: string; y: string; z: string; rx: string; ry: string; rz: string; scale: string };

const ACCEPT = ".stl,.obj,.3mf,.step,.stp,.gcode";
const PARSE_LIMIT_BYTES = 60 * 1024 * 1024;

const round1 = (v: number) => (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10);
const text = (v: number) => String(Math.round(v * 10) / 10);

const fieldsOf = ({ transform, placement }: Pose): Fields => ({
  x: text(placement.x),
  y: text(placement.y),
  z: text(placement.z),
  rx: text(transform.rotationX),
  ry: text(transform.rotationY),
  rz: text(transform.rotationZ),
  scale: text(transform.scale),
});

const numberIn = (value: string, fallback: number, min: number, max: number): number => {
  const n = Number(value.trim());
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

const TRANSLATION_SNAPS = [0, 1, 5, 10, 25];
const ANGLE_SNAPS = [0, 1, 5, 15, 45, 90];

export function ModelConfigurator({
  mode,
  onFileChange,
  externalFile,
  onQuoteChange,
}: {
  mode: "draft" | "job";
  onFileChange?: (file: File | null) => void;
  externalFile?: File | null;
  onQuoteChange?: (file: File, total: number) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [mesh, setMesh] = useState<{ positions: Float32Array; stats: MeshStats } | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [pose, setPose] = useState<Pose>({ transform: IDENTITY_TRANSFORM, placement: IDENTITY_PLACEMENT });
  const poseRef = useRef(pose);
  const pastRef = useRef<Pose[]>([]);
  const futureRef = useRef<Pose[]>([]);
  const [pending, setPending] = useState<Fields>(fieldsOf(pose));
  const [gizmo, setGizmo] = useState<GizmoMode | null>("translate");
  const [snapTranslate, setSnapTranslate] = useState<number | null>(5);
  const [snapRotate, setSnapRotate] = useState<number | null>(15);
  const [history, setHistory] = useState({ past: 0, future: 0 });

  const { transform, placement } = pose;

  const [config, setConfig] = useState({ ...DEFAULT_CONFIG });
  const configsByKeyRef = useRef<Record<string, typeof DEFAULT_CONFIG>>({});
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [openStep, setOpenStep] = useState(3);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dragStart = useRef<Pose | null>(null);
  const keptPose = useRef<Pose | null>(null);

  const stats = useMemo(() => (mesh ? orientedStats(mesh.positions, mesh.stats, transform) : null), [mesh, transform]);

  const quote = useMemo(
    () =>
      stats
        ? priceQuote({ ...config, quantity: Number(config.quantity) || 1, stats, placement })
        : null,
    [config, stats, placement]
  );

  useEffect(() => {
    if (file) {
      configsByKeyRef.current[`${file.name}:${file.size}`] = config;
    }
  }, [file, config]);

  useEffect(() => {
    if (file && quote) {
      onQuoteChange?.(file, quote.total);
    }
  }, [file, quote, onQuoteChange]);

  const tint = COLORS.find((c) => c.id === config.color)?.hex ?? "#c0392b";

  // The pose lives in a ref as well as in state: several edits can land in one React batch
  // (key auto-repeat, a fast click run), and reading render-scope state there would let the
  // later edit undo the earlier one.
  function apply(next: Pose, from: "commit" | "undo" | "redo" | "reset") {
    const previous = poseRef.current;
    if (from === "commit" || from === "redo") pastRef.current = [...pastRef.current.slice(-49), previous];
    if (from === "undo") {
      pastRef.current = pastRef.current.slice(0, -1);
      futureRef.current = [previous, ...futureRef.current].slice(0, 50);
    }
    if (from === "commit") futureRef.current = [];
    if (from === "redo") futureRef.current = futureRef.current.slice(1);
    if (from === "reset") { pastRef.current = []; futureRef.current = []; }
    poseRef.current = next;
    setPose(next);
    setPending(fieldsOf(next));
    setHistory({ past: pastRef.current.length, future: futureRef.current.length });
  }

  const patch = (over: Partial<Pose>) => apply({ ...poseRef.current, ...over }, "commit");

  const centre = () => patch({ placement: { ...poseRef.current.placement, x: 0, z: 0 } });
  const dropToBed = () => patch({ placement: { ...poseRef.current.placement, y: 0 } });
  const flip = () => patch({ transform: rotateInWorld(poseRef.current.transform, "x", 180) });
  const resetPose = () =>
    patch({ transform: { ...IDENTITY_TRANSFORM, unit: poseRef.current.transform.unit }, placement: IDENTITY_PLACEMENT });

  function undo() {
    if (!pastRef.current.length) return;
    apply(pastRef.current[pastRef.current.length - 1], "undo");
  }

  function redo() {
    if (!futureRef.current.length) return;
    apply(futureRef.current[0], "redo");
  }

  function applyFields() {
    const { transform: t, placement: p } = poseRef.current;
    apply(
      {
        transform: {
          unit: t.unit,
          scale: numberIn(pending.scale, t.scale, 1, 1000),
          rotationX: numberIn(pending.rx, t.rotationX, -1080, 1080),
          rotationY: numberIn(pending.ry, t.rotationY, -1080, 1080),
          rotationZ: numberIn(pending.rz, t.rotationZ, -1080, 1080),
        },
        placement: {
          x: numberIn(pending.x, p.x, -2000, 2000),
          y: numberIn(pending.y, p.y, -2000, 2000),
          z: numberIn(pending.z, p.z, -2000, 2000),
        },
      },
      "commit"
    );
  }

  function onGizmoChange(nextTransform: Transform, nextPlacement: Placement) {
    if (!dragStart.current) dragStart.current = poseRef.current;
    const next = { transform: nextTransform, placement: nextPlacement };
    poseRef.current = next;
    setPose(next);
    setPending(fieldsOf(next));
  }

  function onGizmoDragEnd() {
    const start = dragStart.current;
    dragStart.current = null;
    if (!start) return;
    pastRef.current = [...pastRef.current.slice(-49), start];
    futureRef.current = [];
    setHistory({ past: pastRef.current.length, future: 0 });
  }

  useEffect(() => {
    if (mode !== "job") return;
    const draft = loadQuoteDraft();
    if (!draft) return;
    setConfig({ ...DEFAULT_CONFIG, ...draft.config });
    const pose = { transform: draft.transform, placement: draft.placement };
    keptPose.current = pose;
    apply(pose, "reset");
    setTitle(draft.title ?? "");
    setNotes(draft.notes ?? "");
  }, [mode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const key = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && key === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && key === "y") {
        e.preventDefault();
        redo();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || !mesh) return;
      if (key === "t") setGizmo("translate");
      if (key === "r") setGizmo("rotate");
      if (key === "s") setGizmo("scale");
      if (e.key === "Escape") setGizmo(null);
      if (key === "c") centre();
      if (key === "g") dropToBed();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  async function loadPickedFile(picked: File) {
    setError(null);
    setDone(null);
    setParseError(null);
    setMesh(null);
    setFile(picked);
    const savedConfig = configsByKeyRef.current[`${picked.name}:${picked.size}`];
    setConfig(savedConfig ? { ...savedConfig } : { ...DEFAULT_CONFIG });
    setTitle((t) => t || picked.name.replace(/\.[^.]+$/, ""));

    if (!supportsPreview(picked.name)) {
      setParseError(`.${picked.name.split(".").pop()?.toLowerCase()} files cannot be measured in the browser — send it anyway and we quote it by hand.`);
      return;
    }
    if (picked.size > PARSE_LIMIT_BYTES) {
      setParseError("This file is over 60 MB, too large to preview here — send it anyway and we quote it by hand.");
      return;
    }
    setBusy(true);
    try {
      const parsed = await parseModel(picked.name, await picked.arrayBuffer());
      setMesh(parsed);
      const untouched = keptPose.current === poseRef.current;
      apply(
        untouched && keptPose.current ? keptPose.current : { transform: IDENTITY_TRANSFORM, placement: IDENTITY_PLACEMENT },
        "reset"
      );
      keptPose.current = null;
    } catch (err) {
      setParseError(err instanceof Error ? err.message : "Could not read this file.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (externalFile && externalFile !== file) {
      void loadPickedFile(externalFile);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalFile]);

  async function choose(list: FileList | null) {
    const picked = list?.[0];
    if (!picked) return;
    onFileChange?.(picked);
    await loadPickedFile(picked);
  }

  function removeFile() {
    setFile(null);
    setMesh(null);
    setParseError(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  function draftPayload(): QuoteDraft {
    return {
      config: { ...config },
      transform,
      placement,
      title,
      notes,
      stats: stats ? { ...stats } : null,
      savedAt: Date.now(),
    };
  }

  async function submit() {
    if (!file) return setError("Attach a model file first.");
    if (title.trim().length < 2) return setError("Give the job a title.");
    setError(null);
    setSubmitting(true);
    try {
      const form = new FormData();
      form.append("title", title.trim());
      form.append("material", MATERIALS.find((m) => m.id === config.material)?.label ?? config.material);
      form.append("notes", notes.trim());
      form.append("config", JSON.stringify(draftPayload()));
      form.append("files", file);
      const res = await fetch("/api/orders", { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Upload failed. Try again.");
        return;
      }
      clearQuoteDraft();
      setDone(data.orderId);
    } catch {
      setError("Network error — nothing was uploaded. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const steps = [
    { label: "Print Quality", summary: QUALITIES.find((q) => q.id === config.quality)?.label ?? "" },
    { label: "Material", summary: MATERIALS.find((m) => m.id === config.material)?.label ?? "" },
    { label: "Infill", summary: INFILLS.find((i) => i.id === config.infill)?.label ?? "" },
    {
      label: "Finalize",
      summary: `${COLORS.find((c) => c.id === config.color)?.label ?? ""} · ×${config.quantity}`,
    },
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-4">
        <ModelViewer
          positions={mesh?.positions ?? null}
          tint={tint}
          dims={stats}
          transform={transform}
          placement={placement}
          editable
          mode={gizmo}
          onMode={setGizmo}
          snapTranslate={snapTranslate}
          snapRotate={snapRotate}
          onChange={onGizmoChange}
          onDragEnd={onGizmoDragEnd}
          fileName={file?.name ?? null}
          onRemove={file ? removeFile : undefined}
          notice={busy ? "Reading mesh…" : parseError}
        />

        <div className="rounded-xl border border-neutral-200 bg-white p-4 sm:p-5">
          <label className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed border-neutral-200 bg-neutral-50/40 px-6 py-7 text-center transition hover:border-brand">
            <svg viewBox="0 0 24 24" className="h-8 w-8 text-brand" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 16V4m0 0L7 9m5-5 5 5M4 20h16" />
            </svg>
            <span className="text-sm font-semibold">Upload Model</span>
            <span className="text-xs text-neutral-500">Drag a single model in, or click to choose · STL and OBJ are measured live</span>
            <input ref={inputRef} type="file" accept={ACCEPT} className="hidden" onChange={(e) => choose(e.target.files)} />
          </label>

          <div className="mt-5 space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-sm font-semibold">File Unit</p>
                <div className="mt-2 inline-flex rounded-xl border border-neutral-200 bg-neutral-50 p-1">
                  {(["mm", "inch"] as const).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => patch({ transform: { ...poseRef.current.transform, unit: u } })}
                      className={`rounded-xl px-4 py-1.5 text-xs font-bold capitalize transition ${
                        transform.unit === u ? "bg-brand text-neutral-950" : "text-neutral-500 hover:text-neutral-950"
                      }`}
                    >
                      {u === "mm" ? "MM" : "Inch"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={undo}
                  disabled={!history.past}
                  className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs font-bold text-neutral-950 hover:border-ink disabled:opacity-35"
                >
                  Undo{history.past ? ` (${history.past})` : ""}
                </button>
                <button
                  type="button"
                  onClick={redo}
                  disabled={!history.future}
                  className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs font-bold text-neutral-950 hover:border-ink disabled:opacity-35"
                >
                  Redo{history.future ? ` (${history.future})` : ""}
                </button>
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold">Position, rotation &amp; scale</p>
                <div className="flex flex-wrap items-center gap-3 text-xs text-neutral-500">
                  <label className="flex items-center gap-1.5">
                    Move snap
                    <select
                      value={String(snapTranslate ?? 0)}
                      onChange={(e) => setSnapTranslate(Number(e.target.value) || null)}
                      className="rounded-xl border border-neutral-200 bg-white px-2 py-1 text-xs outline-none focus:border-brand"
                      aria-label="Translation snap step"
                    >
                      {TRANSLATION_SNAPS.map((s) => (
                        <option key={s} value={s}>{s ? `${s} mm` : "off"}</option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-1.5">
                    Angle snap
                    <select
                      value={String(snapRotate ?? 0)}
                      onChange={(e) => setSnapRotate(Number(e.target.value) || null)}
                      className="rounded-xl border border-neutral-200 bg-white px-2 py-1 text-xs outline-none focus:border-brand"
                      aria-label="Rotation snap step"
                    >
                      {ANGLE_SNAPS.map((s) => (
                        <option key={s} value={s}>{s ? `${s}°` : "off"}</option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Field label="X" value={pending.x} onChange={(v) => setPending((p) => ({ ...p, x: v }))} suffix="mm" onEnter={applyFields} />
                <Field label="Y" value={pending.y} onChange={(v) => setPending((p) => ({ ...p, y: v }))} suffix="mm" onEnter={applyFields} />
                <Field label="Z" value={pending.z} onChange={(v) => setPending((p) => ({ ...p, z: v }))} suffix="mm" onEnter={applyFields} />
                <span className="text-line">|</span>
                <Field label="RX" value={pending.rx} onChange={(v) => setPending((p) => ({ ...p, rx: v }))} suffix="°" onEnter={applyFields} />
                <Field label="RY" value={pending.ry} onChange={(v) => setPending((p) => ({ ...p, ry: v }))} suffix="°" onEnter={applyFields} />
                <Field label="RZ" value={pending.rz} onChange={(v) => setPending((p) => ({ ...p, rz: v }))} suffix="°" onEnter={applyFields} />
                <Field label="Scale" value={pending.scale} onChange={(v) => setPending((p) => ({ ...p, scale: v }))} suffix="%" onEnter={applyFields} />
                <button
                  type="button"
                  disabled={!mesh}
                  onClick={applyFields}
                  className="rounded-xl border border-neutral-200 bg-white px-4 py-2 text-xs font-bold text-neutral-950 hover:border-ink disabled:opacity-40"
                >
                  Apply
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Action disabled={!mesh} onClick={centre} hint="C">
                  Centre on plate
                </Action>
                <Action disabled={!mesh} onClick={dropToBed} hint="G">
                  Drop to bed
                </Action>
                <Action disabled={!mesh} onClick={flip}>
                  Flip over
                </Action>
                <Action disabled={!mesh} onClick={resetPose}>
                  Reset pose
                </Action>
              </div>

              <p className="mt-2 text-xs text-neutral-500">
                {mesh
                  ? `Measured ${round1(stats?.width ?? 0)} × ${round1(stats?.depth ?? 0)} × ${round1(stats?.height ?? 0)} mm on a ${PRINTER.bed.width} × ${PRINTER.bed.depth} × ${PRINTER.bed.height} mm plate.`
                  : "Dimensions appear once a model is measured."}
              </p>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-neutral-500">
                Drag the gizmo to move · T move, R rotate, S scale, Esc hide · 1–7 views, O orthographic, F fit · Ctrl+Z undo
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {steps.map((step, i) => (
          <section key={step.label} className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
            <button
              type="button"
              onClick={() => setOpenStep(openStep === i ? -1 : i)}
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left"
              aria-expanded={openStep === i}
            >
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-xl text-[11px] font-bold ${openStep === i ? "bg-brand text-neutral-950" : "bg-ink text-neutral-950"}`}>
                {i + 1}
              </span>
              <span className="font-display flex-1 text-sm font-bold">{step.label}</span>
              {openStep !== i && <span className="truncate text-xs text-neutral-500">{step.summary}</span>}
              <svg viewBox="0 0 24 24" className={`h-4 w-4 text-neutral-500 transition ${openStep === i ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>

            {openStep === i && (
              <div className="animate-step-in space-y-4 border-t border-neutral-200 px-4 py-4">
                {i === 0 && (
                  <OptionList
                    options={QUALITIES.map((q) => ({ id: q.id, label: q.label, note: `${q.layerHeight} mm layers · ${q.blurb}` }))}
                    value={config.quality}
                    onChange={(quality) => setConfig((c) => ({ ...c, quality }))}
                  />
                )}
                {i === 1 && (
                  <OptionList
                    options={MATERIALS.map((m) => ({ id: m.id, label: m.label, note: `${m.density} g/cm³ · ${m.blurb} · ${CURRENCY}${m.pricePerKg}/kg` }))}
                    value={config.material}
                    onChange={(material) => setConfig((c) => ({ ...c, material }))}
                  />
                )}
                {i === 2 && (
                  <OptionList
                    options={INFILLS.map((f) => ({ id: f.id, label: f.label, note: f.blurb }))}
                    value={config.infill}
                    onChange={(infill) => setConfig((c) => ({ ...c, infill }))}
                  />
                )}
                {i === 3 && (
                  <>
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-neutral-500">Colour</p>
                      <div className="mt-3 grid grid-cols-5 gap-3">
                        {COLORS.map((color) => (
                          <button
                            key={color.id}
                            type="button"
                            onClick={() => setConfig((c) => ({ ...c, color: color.id }))}
                            aria-pressed={config.color === color.id}
                            className="group text-center"
                          >
                            <span
                              className={`mx-auto block h-11 w-11 rounded-xl transition ${
                                config.color === color.id ? "ring-2 ring-white ring-offset-2 ring-offset-neutral-900" : "group-hover:scale-105"
                              }`}
                              style={{
                                background: color.hex
                                  ? `conic-gradient(from 210deg, ${color.hex}, ${shade(color.hex, -22)}, ${color.hex})`
                                  : "repeating-conic-gradient(#c9ced4 0% 25%, #eef0f2 0% 50%)",
                              }}
                            />
                            <span className="mt-1.5 block text-[10px] leading-3 text-neutral-500">{color.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="block">
                      <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-neutral-500">Finishing</span>
                      <select
                        value={config.finishing}
                        onChange={(e) => setConfig((c) => ({ ...c, finishing: e.target.value }))}
                        className="mt-2 w-full rounded-xl border border-neutral-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand"
                      >
                        {FINISHINGS.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.label}
                            {f.pricePerPiece > 0 ? ` (+${money(f.pricePerPiece)} each)` : ""}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="flex flex-wrap items-end justify-between gap-4">
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-neutral-500">Quantity</p>
                        <div className="mt-2 inline-flex items-center rounded-xl border border-neutral-200">
                          <Step onClick={() => setConfig((c) => ({ ...c, quantity: Math.max(1, Number(c.quantity) - 1) }))}>−</Step>
                          <input
                            value={config.quantity}
                            onChange={(e) => setConfig((c) => ({ ...c, quantity: Math.min(999, Math.max(1, Number(e.target.value.replace(/\D/g, "")) || 1)) }))}
                            className="w-12 bg-transparent py-2 text-center text-sm font-bold outline-none"
                            inputMode="numeric"
                            aria-label="Quantity"
                          />
                          <Step onClick={() => setConfig((c) => ({ ...c, quantity: Math.min(999, Number(c.quantity) + 1) }))}>+</Step>
                        </div>
                      </div>
                      <div className="space-y-2 text-right">
                        <Toggle
                          checked={config.support}
                          onChange={(support) => setConfig((c) => ({ ...c, support }))}
                          label={`Support material (+${money(FEES.supportPerPiece)})`}
                        />
                        <Toggle checked={config.rush} onChange={(rush) => setConfig((c) => ({ ...c, rush }))} label={`Rush order (${FEES.rushMultiplier}×)`} />
                      </div>
                    </div>

                    <label className="block">
                      <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-neutral-500">Special instructions</span>
                      <textarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        rows={3}
                        placeholder="Tolerances, assembly notes, surface finish requirements…"
                        className="mt-2 w-full rounded-xl border border-neutral-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand"
                      />
                    </label>
                  </>
                )}
              </div>
            )}
          </section>
        ))}

        <div className="rounded-xl border border-brand/25 bg-[linear-gradient(160deg,#f4faf7,#eef6f2)] p-5">
          {quote && stats ? (
            <>
              <div className="flex items-baseline gap-2">
                <span className="text-sm font-semibold text-neutral-500">Your Quote</span>
                <span className="font-display text-3xl font-bold text-brand">{money(quote.total)}</span>
              </div>
              <dl className="mt-4 space-y-1.5 text-sm">
                <Line label="Material" value={money(quote.materialCost)} note={`${round1(quote.grams)} g`} />
                <Line label="Machine Time" value={money(quote.machineCost)} note={`${quote.hours.toFixed(2)} h`} />
                <Line label="Setup" value={money(quote.setupCost)} />
                {quote.supportCost > 0 && <Line label="Support material" value={money(quote.supportCost)} />}
                {quote.finishingCost > 0 && <Line label={FINISHINGS.find((f) => f.id === config.finishing)?.label ?? "Finishing"} value={money(quote.finishingCost)} />}
                {quote.rushCost > 0 && <Line label="Rush" value={money(quote.rushCost)} />}
                <div className="flex items-baseline justify-between border-t border-brand/20 pt-2.5">
                  <dt className="text-sm font-bold">Total</dt>
                  <dd className="font-display text-lg font-bold text-brand">{money(quote.total)}</dd>
                </div>
              </dl>
              <p className="mt-3 text-xs font-semibold text-brand-dark">🚚 {quote.deliveryDate}</p>
              {quote.warnings.length > 0 && (
                <ul className="mt-3 space-y-1.5 border-t border-neutral-200 pt-3 text-xs leading-5 text-neutral-500">
                  {quote.warnings.map((w) => (
                    <li key={w}>• {w}</li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="text-sm leading-6 text-neutral-500">
              Add an STL or OBJ and the plate fit, plastic weight, machine time and price appear here as you change the settings.
            </p>
          )}
        </div>

        {mode === "job" && (
          <label className="block">
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-neutral-500">Job title</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Motor mount v3 — 4 copies"
              className="mt-2 w-full rounded-xl border border-neutral-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand"
            />
          </label>
        )}

        {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        {done ? (
          <Link
            href={`/dashboard/orders/${done}`}
            className="block rounded-xl bg-brand px-6 py-3.5 text-center text-sm font-semibold text-neutral-950 hover:bg-brand-dark"
          >
            Job #{done} submitted — see the print team
          </Link>
        ) : mode === "job" ? (
          <button
            type="button"
            onClick={submit}
            disabled={submitting || !file}
            className="w-full rounded-xl bg-brand px-6 py-3.5 text-sm font-semibold text-neutral-950 hover:bg-brand-dark disabled:opacity-50"
          >
            {submitting ? "Uploading…" : quote ? `Send this job · ${money(quote.total)}` : "Submit job"}
          </button>
        ) : (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                saveQuoteDraft(draftPayload());
              }}
              className="w-full rounded-xl bg-brand px-6 py-3.5 text-sm font-semibold text-neutral-950 hover:bg-brand-dark"
            >
              {quote ? `Keep this quote · ${money(quote.total)}` : "Keep these settings"}
            </button>
            <p className="text-center text-xs leading-5 text-neutral-500">
              Saved on this device.{" "}
              <Link href="/signup" className="font-semibold text-brand hover:underline">
                Create an account
              </Link>{" "}
              or{" "}
              <Link href="/login" className="font-semibold text-brand hover:underline">
                sign in
              </Link>{" "}
              and re-attach the file to send it to the workshop.
            </p>
          </div>
        )}

        {config && stats && (
          <p className="text-center font-mono text-[10px] uppercase leading-5 tracking-[0.14em] text-neutral-500">
            {describeConfig({ ...config, quantity: Number(config.quantity) || 1 })}
          </p>
        )}
      </div>
    </div>
  );
}

function OptionList({ options, value, onChange }: { options: { id: string; label: string; note: string }[]; value: string; onChange: (id: string) => void }) {
  return (
    <ul className="space-y-2">
      {options.map((option) => (
        <li key={option.id}>
          <button
            type="button"
            onClick={() => onChange(option.id)}
            aria-pressed={value === option.id}
            className={`w-full rounded-xl border px-4 py-3 text-left transition ${
              value === option.id ? "border-brand bg-brand/5" : "border-neutral-200 hover:border-ink-soft"
            }`}
          >
            <span className="block text-sm font-semibold">{option.label}</span>
            <span className="mt-0.5 block text-xs text-neutral-500">{option.note}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Field({
  label,
  value,
  onChange,
  suffix,
  onEnter,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  suffix: string;
  onEnter: () => void;
}) {
  return (
    <label className="flex items-center gap-1.5 text-xs font-semibold text-neutral-500">
      {label}
      <span className="relative">
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") onEnter();
          }}
          className="w-20 rounded-xl border border-neutral-200 bg-white py-2 pl-3 pr-7 text-right text-sm font-normal text-neutral-950 outline-none focus:border-brand"
          inputMode="decimal"
        />
        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-neutral-500">{suffix}</span>
      </span>
    </label>
  );
}

function Action({ children, onClick, disabled, hint }: { children: React.ReactNode; onClick: () => void; disabled?: boolean; hint?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={hint ? `Shortcut: ${hint.toUpperCase()}` : undefined}
      className="rounded-xl border border-neutral-200 bg-neutral-50/40 px-3 py-2 text-xs font-semibold text-neutral-950 transition hover:border-ink disabled:opacity-40"
    >
      {children}
      {hint && <span className="ml-1.5 font-mono text-[10px] text-neutral-500">{hint}</span>}
    </button>
  );
}

function Step({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="px-3 py-2 text-base font-bold text-neutral-500 hover:text-neutral-950" aria-label={children === "−" ? "Decrease" : "Increase"}>
      {children}
    </button>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex items-center justify-end gap-2 text-xs text-neutral-950">
      <span className={`relative h-5 w-9 rounded-xl transition ${checked ? "bg-brand" : "bg-line"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-xl bg-white transition-all ${checked ? "left-[18px]" : "left-0.5"}`} />
      </span>
      {label}
    </button>
  );
}

function Line({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-neutral-500">
        {label}
        {note && <span className="ml-2 font-mono text-[10px] text-neutral-500/70">{note}</span>}
      </dt>
      <dd className="text-neutral-500">{value}</dd>
    </div>
  );
}

function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const clamp = (v: number) => Math.max(0, Math.min(255, v));
  const r = clamp(((n >> 16) & 255) + amount);
  const g = clamp(((n >> 8) & 255) + amount);
  const b = clamp((n & 255) + amount);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}
