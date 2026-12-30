import type { Quote } from "./pricing";
import type { MeshStats, Placement, Transform } from "./stl";

export type QuoteConfig = {
  material: string;
  quality: string;
  infill: string;
  color: string;
  finishing: string;
  quantity: number;
  support: boolean;
  rush: boolean;
};

export type QuoteDraft = {
  config: QuoteConfig;
  transform: Transform;
  placement: Placement;
  title: string;
  notes: string;
  stats: MeshStats | null;
  savedAt: number;
};

export type ParsedQuoteDraft = Omit<QuoteDraft, "stats"> & { stats: MeshStats };

const KEY = "nm.quote-draft";
const MAX_AGE_MS = 1000 * 60 * 60 * 24 * 7;
const MAX_DIMENSION_MM = 2000;
const MAX_PLACEMENT_MM = 5000;
const MAX_DEGREES = 1080;

const finite = (v: unknown, max: number): number | null => {
  const n = Number(v);
  return Number.isFinite(n) && Math.abs(n) <= max ? n : null;
};

const nonNegative = (v: unknown, max: number): number | null => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= max ? n : null;
};

export function parseQuoteDraft(raw: unknown): ParsedQuoteDraft | null {
  if (typeof raw !== "string" || raw.length > 4000) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const value = parsed as Partial<QuoteDraft>;
  const config = value.config;
  if (!config || typeof config !== "object") return null;

  const stats = value.stats;
  if (!stats || typeof stats !== "object") return null;
  const width = nonNegative((stats as MeshStats).width, MAX_DIMENSION_MM);
  const depth = nonNegative((stats as MeshStats).depth, MAX_DIMENSION_MM);
  const height = nonNegative((stats as MeshStats).height, MAX_DIMENSION_MM);
  const volumeMm3 = nonNegative((stats as MeshStats).volumeMm3, 1e12);
  const surfaceAreaMm2 = nonNegative((stats as MeshStats).surfaceAreaMm2, 1e10);
  const triangles = nonNegative((stats as MeshStats).triangles, 400_000);
  if (width === null || depth === null || height === null || volumeMm3 === null || surfaceAreaMm2 === null || !triangles) return null;

  const quantity = nonNegative((config as QuoteConfig).quantity, 999);
  if (!quantity || quantity < 1) return null;

  const transform = value.transform;
  if (!transform || typeof transform !== "object") return null;
  const scale = nonNegative((transform as Transform).scale, 1000);
  const rotationX = finite((transform as Transform).rotationX, MAX_DEGREES);
  const rotationY = finite((transform as Transform).rotationY, MAX_DEGREES);
  const rotationZ = finite((transform as Transform).rotationZ, MAX_DEGREES);
  if (scale === null || rotationX === null || rotationY === null || rotationZ === null) return null;

  const placement = value.placement;
  if (placement !== undefined && placement !== null && typeof placement !== "object") return null;
  // An absent placement means "drop it in the middle"; a present-but-bogus one means the
  // payload did not come from this configurator, so the whole draft is refused.
  const px = placement ? finite((placement as Placement).x, MAX_PLACEMENT_MM) : 0;
  const py = placement ? finite((placement as Placement).y, MAX_PLACEMENT_MM) : 0;
  const pz = placement ? finite((placement as Placement).z, MAX_PLACEMENT_MM) : 0;
  if (px === null || py === null || pz === null) return null;

  return {
    config: {
      material: String((config as QuoteConfig).material ?? "").slice(0, 24),
      quality: String((config as QuoteConfig).quality ?? "").slice(0, 24),
      infill: String((config as QuoteConfig).infill ?? "").slice(0, 24),
      color: String((config as QuoteConfig).color ?? "").slice(0, 24),
      finishing: String((config as QuoteConfig).finishing ?? "").slice(0, 24),
      quantity: Math.round(quantity),
      support: Boolean((config as QuoteConfig).support),
      rush: Boolean((config as QuoteConfig).rush),
    },
    transform: {
      scale,
      unit: (transform as Transform).unit === "inch" ? "inch" : "mm",
      rotationX,
      rotationY,
      rotationZ,
    },
    placement: { x: px, y: py, z: pz },
    title: String(value.title ?? "").slice(0, 200),
    notes: String(value.notes ?? "").slice(0, 4000),
    stats: { triangles: Math.round(triangles), width, depth, height, volumeMm3, surfaceAreaMm2 },
    savedAt: Number(value.savedAt) || Date.now(),
  };
}

export type StoredQuote = ParsedQuoteDraft & { estimate: Quote };

export function parseStoredQuote(raw: string | null | undefined): StoredQuote | null {
  if (!raw) return null;
  const draft = parseQuoteDraft(raw);
  if (!draft) return null;
  let estimate: unknown;
  try {
    estimate = (JSON.parse(raw) as { estimate?: unknown }).estimate;
  } catch {
    return null;
  }
  if (!estimate || typeof estimate !== "object") return null;
  const value = estimate as Partial<Quote>;
  const numbers = [value.total, value.materialCost, value.machineCost, value.setupCost, value.grams, value.hours];
  if (numbers.some((n) => !Number.isFinite(Number(n)))) return null;
  return { ...draft, estimate: estimate as Quote };
}

export function saveQuoteDraft(draft: QuoteDraft): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // private mode or full storage: the configurator still works, it just will not carry over
  }
}

export function loadQuoteDraft(): ParsedQuoteDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const draft = parseQuoteDraft(window.localStorage.getItem(KEY));
    if (!draft) return null;
    if (Date.now() - draft.savedAt > MAX_AGE_MS) {
      window.localStorage.removeItem(KEY);
      return null;
    }
    return draft;
  } catch {
    return null;
  }
}

export function clearQuoteDraft(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // nothing to clean up
  }
}
