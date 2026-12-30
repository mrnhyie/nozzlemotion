// Sanity checks for the configurator math. Run after editing rates in src/lib/pricing.ts:
//   node --env-file-if-exists=.env.local scripts/check-quote.mjs
import { applyTransform, IDENTITY_TRANSFORM, measure, orientedStats, parseModel, rotateInWorld } from "../src/lib/stl.ts";
import { DEFAULT_CONFIG, MATERIALS, PRINTER, priceQuote } from "../src/lib/pricing.ts";
import { parseQuoteDraft, parseStoredQuote } from "../src/lib/quote-draft.ts";

const W = 80, D = 50, H = 22;
const v = [
  [0, 0, 0], [W, 0, 0], [W, D, 0], [0, D, 0],
  [0, 0, H], [W, 0, H], [W, D, H], [0, D, H],
];
const faces = [
  [0, 2, 1], [0, 3, 2],
  [4, 5, 6], [4, 6, 7],
  [0, 1, 5], [0, 5, 4],
  [2, 3, 7], [2, 7, 6],
  [1, 2, 6], [1, 6, 5],
  [3, 0, 4], [3, 4, 7],
];

const buf = Buffer.alloc(84 + faces.length * 50);
buf.writeUInt32LE(faces.length, 80);
let o = 84;
for (const [a, b, c] of faces) {
  o += 12; // the 12-byte face normal, which readers ignore
  for (const i of [a, b, c]) {
    buf.writeFloatLE(v[i][0], o);
    buf.writeFloatLE(v[i][1], o + 4);
    buf.writeFloatLE(v[i][2], o + 8);
    o += 12;
  }
  buf.writeUInt16LE(0, o);
  o += 2;
}

let pass = 0;
let fail = 0;
const check = (name, actual, expect, tol = 0.01) => {
  const ok = typeof actual === "number" ? Math.abs(actual - expect) <= tol : actual === expect;
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(actual)}${ok ? "" : ` (expected ${JSON.stringify(expect)})`}`);
};

const mesh = await parseModel("box.stl", buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
check("triangles", mesh.stats.triangles, 12);
check("width", mesh.stats.width, W);
check("depth", mesh.stats.depth, D);
check("height", mesh.stats.height, H);
check("volume", mesh.stats.volumeMm3, W * D * H, 1);
check("surface area", mesh.stats.surfaceAreaMm2, 2 * (W * D + W * H + D * H), 1);

const pose = (over) => ({ ...IDENTITY_TRANSFORM, ...over });
const rot = (rotationX, rotationY, scale = 100, unit = "mm") =>
  measure(applyTransform(mesh.positions, pose({ rotationX, rotationY, scale, unit })));

check("rot 90 X swaps depth and height", rot(90, 0).depth, H, 0.5);
check("rot 90 X gains height", rot(90, 0).height, D, 0.5);
check("rot 90 Y swaps width and height", rot(0, 90).width, H, 0.5);
check("inch unit", rot(0, 0, 100, "inch").width, W * 25.4, 0.5);
check("scale 50%", rot(0, 0, 50).width, W / 2, 0.1);

// The CAD pose: one fast pass over the vertices must land on the same numbers as the
// full transform + measure pair, otherwise the drawing and the quote disagree.
const dims = (s) => [s.width, s.depth, s.height, s.volumeMm3, s.surfaceAreaMm2];
for (const t of [
  pose({ rotationX: 90 }),
  pose({ rotationY: 33, rotationZ: -17 }),
  pose({ scale: 180, unit: "inch", rotationX: 20, rotationY: 40, rotationZ: 60 }),
]) {
  const fast = dims(orientedStats(mesh.positions, mesh.stats, t));
  const slow = dims(measure(applyTransform(mesh.positions, t)));
  check(
    `oriented stats track the full transform (rx${t.rotationX} ry${t.rotationY} rz${t.rotationZ} ${t.scale}% ${t.unit})`,
    fast.every((n, i) => Math.abs(n - slow[i]) <= Math.max(0.5, Math.abs(n) * 0.001)),
    true
  );
}
check("volume scales with the cube", orientedStats(mesh.positions, mesh.stats, pose({ scale: 200 })).volumeMm3, mesh.stats.volumeMm3 * 8, 1);
check("surface scales with the square", orientedStats(mesh.positions, mesh.stats, pose({ scale: 200 })).surfaceAreaMm2, mesh.stats.surfaceAreaMm2 * 4, 1);

// Gizmo axes are plate axes: x is width, y is up off the plate, z is depth.
const checkDims = (name, s, expect) =>
  check(name, dims(s).slice(0, 3).map((n) => Math.round(n)).join("x"), expect.join("x"));
const flipped = measure(applyTransform(mesh.positions, rotateInWorld(IDENTITY_TRANSFORM, "x", 180)));
checkDims("flip about the plate X keeps the box the same size", flipped, [W, D, H]);
const spunY = measure(applyTransform(mesh.positions, rotateInWorld(IDENTITY_TRANSFORM, "y", 90)));
checkDims("rotate about the plate Y swaps width and depth", spunY, [D, W, H]);
const spunZ = measure(applyTransform(mesh.positions, rotateInWorld(IDENTITY_TRANSFORM, "z", 90)));
checkDims("rotate about the plate Z stands the box up", spunZ, [H, D, W]);
const roundTurn = rotateInWorld(rotateInWorld(IDENTITY_TRANSFORM, "y", 90), "y", 90);
checkDims("two plate-Y quarter turns come back home", measure(applyTransform(mesh.positions, roundTurn)), [W, D, H]);

const quote = priceQuote({ ...DEFAULT_CONFIG, quantity: 4, stats: mesh.stats });
check("quote priced", quote.total > 0 && Number.isFinite(quote.total), true);
check("plastic stays under solid volume", quote.grams < (W * D * H * 4 * MATERIALS[0].density) / 1000, true);
check("machine time scales with quantity", quote.hours, priceQuote({ ...DEFAULT_CONFIG, quantity: 1, stats: mesh.stats }).hours * 4, 0.05);
console.log("quote", JSON.stringify(quote));

const oversized = priceQuote({ ...DEFAULT_CONFIG, quantity: 1, stats: rot(0, 0, 500) });
check("oversized flagged as not fitting", oversized.fits, false);
check("oversized warns about the plate", oversized.warnings.length, 1);

const flat = priceQuote({ ...DEFAULT_CONFIG, quantity: 1, stats: mesh.stats });
const rushed = priceQuote({ ...DEFAULT_CONFIG, quantity: 1, support: true, rush: true, stats: mesh.stats });
const beforeRush = rushed.materialCost + rushed.machineCost + rushed.setupCost + rushed.supportCost + rushed.finishingCost;
check("rush adds its multiplier", rushed.rushCost, beforeRush * 0.5, 1);
check("support billed per piece", rushed.supportCost, 5, 0.01);
check("rush shortens the lead time", rushed.deliveryDate !== flat.deliveryDate, true);

// Where the customer dropped the part on the plate.
const at = (placement) => priceQuote({ ...DEFAULT_CONFIG, quantity: 1, stats: mesh.stats, placement });
check("parked in the middle warns nothing", at({ x: 0, y: 0, z: 0 }).warnings.length, 0);
const edge = at({ x: 150, y: 0, z: 0 });
check("hanging off the plate edge is warned", edge.warnings.some((w) => w.includes("overhangs the plate edge")), true);
check("hanging off the edge does not fit", edge.fits, false);
const lane = at({ x: -110, y: 0, z: 0 });
check("a nozzle-only lane costs single-nozzle time", lane.warnings.some((w) => w.includes("left nozzle-only lane")), true);
check("a lane part still fits the plate", lane.fits, true);
check("floating above the bed is warned", at({ x: 0, y: 40, z: 0 }).warnings.some((w) => w.includes("floats 40 mm")), true);
check("above the build volume is warned", at({ x: 0, y: 305, z: 0 }).warnings.some((w) => w.includes("build volume")), true);
check("standing up on plate Z still fits", priceQuote({ ...DEFAULT_CONFIG, quantity: 1, stats: spunZ, placement: { x: 0, y: 0, z: 0 } }).fits, true);

const draft = {
  config: { ...DEFAULT_CONFIG, quantity: 4 },
  transform: pose({ scale: 120, rotationZ: 90 }),
  placement: { x: -110, y: 5, z: 12 },
  title: "Box",
  notes: "",
  stats: mesh.stats,
  savedAt: Date.now(),
};
const payload = JSON.stringify({ ...draft, estimate: quote });
const stored = parseStoredQuote(payload);
check("stored quote round trips", stored?.estimate.total, quote.total);
check("dims survive the round trip", stored?.stats.width, W);
check("the pose survives the round trip", `${stored?.transform.rotationZ}/${stored?.placement.x}/${stored?.placement.y}`, "90/-110/5");
check("a missing placement defaults to the plate centre", parseQuoteDraft(JSON.stringify({ ...draft, placement: undefined }))?.placement.x, 0);

const absurd = JSON.parse(JSON.stringify(draft));
absurd.stats.width = Number.MAX_SAFE_INTEGER;
check("rejects absurd dimensions", parseQuoteDraft(JSON.stringify(absurd)), null);
const negative = JSON.parse(JSON.stringify(draft));
negative.config.quantity = -3;
check("rejects a negative quantity", parseQuoteDraft(JSON.stringify(negative)), null);
const wayOut = JSON.parse(JSON.stringify(draft));
wayOut.placement.x = 9e15;
check("rejects a placement off the world", parseQuoteDraft(JSON.stringify(wayOut)), null);
const legacy = JSON.parse(JSON.stringify(draft));
delete legacy.transform.rotationZ;
check("rejects the pre-CAD flat shape", parseQuoteDraft(JSON.stringify(legacy)), null);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
