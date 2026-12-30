import type { MeshStats } from "./stl";

export const CURRENCY = "₵";

// ── Your rates. Everything below is the only place prices are defined. ──
export const MATERIALS = [
  { id: "PLA+", label: "PLA+", density: 1.24, pricePerKg: 270, blurb: "Toughest general-purpose PLA (GH₵270/kg spool)" },
  { id: "PETG", label: "PETG", density: 1.27, pricePerKg: 300, blurb: "Water-resistant, food-safe-ish" },
  { id: "ASA", label: "ASA", density: 1.07, pricePerKg: 350, blurb: "Outdoor UV stable" },
  { id: "TPU", label: "TPU 95A", density: 1.21, pricePerKg: 420, blurb: "Flexible, impact absorbing" },
  { id: "CF-PLA", label: "Carbon-PLA", density: 1.3, pricePerKg: 500, blurb: "Stiff, matte, abrasive" },
];

export const QUALITIES = [
  { id: "draft", label: "Draft", layerHeight: 0.28, speed: 300, blurb: "Visible layers, fastest" },
  { id: "standard", label: "Standard", layerHeight: 0.2, speed: 200, blurb: "What we print by default" },
  { id: "detail", label: "High detail", layerHeight: 0.12, speed: 120, blurb: "Smooth skin, fine text" },
];

export const INFILLS = [
  { id: "15", label: "15%", percent: 15, blurb: "Display, weight saving" },
  { id: "30", label: "30%", percent: 30, blurb: "Light clips and covers" },
  { id: "50", label: "50%", percent: 50, blurb: "Functional parts" },
  { id: "80", label: "80%", percent: 80, blurb: "Load bearing" },
  { id: "100", label: "Solid", percent: 100, blurb: "Sealing, machining" },
];

export const COLORS = [
  { id: "white", label: "White", hex: "#f1f0ea" },
  { id: "black", label: "Black", hex: "#23262a" },
  { id: "red", label: "Red", hex: "#c0392b" },
  { id: "blue", label: "Blue", hex: "#2f6fd0" },
  { id: "green", label: "Green", hex: "#2f9e5f" },
  { id: "gold", label: "Silk gold", hex: "#c8a24a" },
  { id: "orange", label: "Orange", hex: "#e2762b" },
  { id: "grey", label: "Matte grey", hex: "#8b8f93" },
  { id: "purple", label: "Purple", hex: "#7b4bc4" },
  { id: "custom", label: "Custom (contact us)", hex: null },
];

export const FINISHINGS = [
  { id: "none", label: "No finishing", pricePerPiece: 0 },
  { id: "smoothed", label: "Vapour smoothing", pricePerPiece: 14 },
  { id: "sanded", label: "Sanded + painted", pricePerPiece: 45 },
];

export const PRINTER = {
  id: "h2d",
  label: "Bambu Lab H2D",
  bed: { width: 325, depth: 320, height: 320 },
  nozzle: 0.4,
  nozzleStrip: 0.11,
};

export const FEES = {
  setupPerJob: 5,
  supportPerPiece: 5,
  rushMultiplier: 1.5,
  machineHour: 10,
  wallThickness: 0.84,
  travelFactor: 1.18,
  layerChangeSeconds: 1.5,
  baseLeadDays: 2,
  rushLeadDays: 1,
  printerHoursPerExtraDay: 8,
};
// ── End rates ──

export type QuoteInput = {
  material: string;
  quality: string;
  infill: string;
  color: string;
  finishing: string;
  quantity: number;
  support: boolean;
  rush: boolean;
  stats: MeshStats;
  placement?: { x: number; y: number; z: number };
};

export type Quote = {
  materialCost: number;
  machineCost: number;
  setupCost: number;
  supportCost: number;
  finishingCost: number;
  rushCost: number;
  total: number;
  grams: number;
  plasticMm3: number;
  hours: number;
  fits: boolean;
  piecesFit: number;
  deliveryDate: string;
  warnings: string[];
};

const find = <T extends { id: string }>(list: T[], id: string, fallback: T): T => list.find((x) => x.id === id) ?? fallback;

export function money(value: number): string {
  return `${CURRENCY}${value.toFixed(2)}`;
}

function addBusinessDays(from: Date, days: number): Date {
  const date = new Date(from.getTime());
  let left = days;
  while (left > 0) {
    date.setDate(date.getDate() + 1);
    if (date.getDay() !== 0 && date.getDay() !== 6) left--;
  }
  return date;
}

export function formatDelivery(date: Date): string {
  return date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

export function priceQuote(input: QuoteInput, now = new Date()): Quote {
  const material = find(MATERIALS, input.material, MATERIALS[0]);
  const quality = find(QUALITIES, input.quality, QUALITIES[1]);
  const infill = find(INFILLS, input.infill, INFILLS[2]);
  const finishing = find(FINISHINGS, input.finishing, FINISHINGS[0]);
  const quantity = Math.max(1, Math.min(999, Math.round(input.quantity || 1)));
  const { volumeMm3, surfaceAreaMm2, width, depth, height } = input.stats;

  const walls = Math.min(surfaceAreaMm2 * FEES.wallThickness, volumeMm3);
  const interior = Math.max(volumeMm3 - walls, 0);
  const plasticMm3 = walls + (interior * infill.percent) / 100;

  const grams = (plasticMm3 / 1000) * material.density;
  const materialCost = (grams / 1000) * material.pricePerKg;

  const flow = PRINTER.nozzle * quality.layerHeight * quality.speed; // mm³/s of extrusion
  const hours =
    (plasticMm3 / flow) * FEES.travelFactor / 3600 +
    (height / quality.layerHeight) * FEES.layerChangeSeconds / 3600;
  const machineCost = hours * FEES.machineHour;

  const setupCost = FEES.setupPerJob;
  const supportCost = input.support ? FEES.supportPerPiece * quantity : 0;
  const finishingCost = finishing.pricePerPiece * quantity;

  const beforeRush = (materialCost + machineCost) * quantity + supportCost + finishingCost + setupCost;
  const total = input.rush ? beforeRush * FEES.rushMultiplier : beforeRush;

  const x = input.placement?.x ?? 0;
  const y = input.placement?.y ?? 0;
  const z = input.placement?.z ?? 0;
  const offEdge = Math.max(Math.abs(x) + width / 2 - PRINTER.bed.width / 2, Math.abs(z) + depth / 2 - PRINTER.bed.depth / 2);
  const footprintOk = offEdge <= 0;
  const heightOk = y + height <= PRINTER.bed.height;
  const bedArea = PRINTER.bed.width * PRINTER.bed.depth;
  const piecesFit = footprintOk ? Math.max(1, Math.floor(bedArea / Math.max(width * depth, 1))) : 0;

  const leadDays = input.rush
    ? FEES.rushLeadDays
    : FEES.baseLeadDays + Math.ceil(hours / FEES.printerHoursPerExtraDay);

  const warnings: string[] = [];
  const tooBigForPlate = width > PRINTER.bed.width || depth > PRINTER.bed.depth;
  if (!footprintOk) {
    warnings.push(
      tooBigForPlate
        ? `Footprint ${width.toFixed(0)} × ${depth.toFixed(0)} mm is larger than the ${PRINTER.bed.width} × ${PRINTER.bed.depth} mm plate — scale it down or split the part.`
        : `The part overhangs the plate edge by ${mm(offEdge)} mm — press Centre to drop it back inside.`
    );
  }
  if (!heightOk) warnings.push(`Top of the part reaches ${(y + height).toFixed(0)} mm, above the ${PRINTER.bed.height} mm build volume.`);
  const lane = PRINTER.bed.width * PRINTER.nozzleStrip;
  const half = PRINTER.bed.width / 2;
  const leftEdge = x - width / 2;
  const rightEdge = x + width / 2;
  const inLeftLane = footprintOk && leftEdge < -half + lane && leftEdge >= -half;
  const inRightLane = footprintOk && rightEdge > half - lane && rightEdge <= half;
  if (inLeftLane || inRightLane) {
    warnings.push(
      `The part sits in the ${inLeftLane ? "left" : "right"} nozzle-only lane — that position prints single-nozzle, so we add the extra time when we review the quote.`
    );
  }
  if (y > 0.5) warnings.push(`The part floats ${mm(y)} mm above the bed — it will print on a support structure or raft, which we confirm before starting.`);
  if (volumeMm3 < 1) warnings.push("This mesh reports no volume — it is probably an open model, so the material figure is a guess.");
  if (input.color === "custom") warnings.push("Custom colour needs a spool order — we confirm availability in chat before printing.");
  if (quantity > piecesFit && piecesFit > 0) warnings.push(`${quantity} pieces need more than one plate load; we may split the build.`);

  return {
    materialCost: round(materialCost * quantity),
    machineCost: round(machineCost * quantity),
    setupCost: round(setupCost),
    supportCost: round(supportCost),
    finishingCost: round(finishingCost),
    rushCost: round(total - beforeRush),
    total: round(total),
    grams: round(grams * quantity),
    plasticMm3: round(plasticMm3 * quantity),
    hours: round(hours * quantity),
    fits: footprintOk && heightOk,
    piecesFit,
    deliveryDate: formatDelivery(addBusinessDays(now, leadDays)),
    warnings,
  };
}

const round = (v: number) => Math.round(v * 100) / 100;
const mm = (v: number) => Math.round(v * 10) / 10;

export function describeConfig(input: Omit<QuoteInput, "stats">): string {
  const material = find(MATERIALS, input.material, MATERIALS[0]);
  const quality = find(QUALITIES, input.quality, QUALITIES[1]);
  const infill = find(INFILLS, input.infill, INFILLS[2]);
  const color = find(COLORS, input.color, COLORS[0]);
  const finishing = find(FINISHINGS, input.finishing, FINISHINGS[0]);
  return [
    `${material.label} · ${color.label}`,
    `${quality.label} (${quality.layerHeight} mm layers)`,
    `${infill.label} infill`,
    `×${input.quantity}`,
    input.support ? "with supports" : null,
    input.rush ? "RUSH" : null,
    finishing.id === "none" ? null : finishing.label,
  ]
    .filter(Boolean)
    .join(" · ");
}

export const DEFAULT_CONFIG = {
  material: "PLA+",
  quality: "standard",
  infill: "50",
  color: "red",
  finishing: "none",
  quantity: 1,
  support: false,
  rush: false,
};
