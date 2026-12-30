import { Euler, Quaternion, Vector3 } from "three";

export type MeshStats = {
  triangles: number;
  width: number;
  depth: number;
  height: number;
  volumeMm3: number;
  surfaceAreaMm2: number;
};

export type Mesh = { positions: Float32Array; stats: MeshStats };

/**
 * The customer's edit of the mesh. Rotations are degrees about the model's own axes,
 * composed in the same "XYZ" order the viewer uses for the part node, so the quoted
 * dimensions and what is drawn on the plate cannot drift apart.
 */
export type Transform = {
  scale: number;
  unit: "mm" | "inch";
  rotationX: number;
  rotationY: number;
  rotationZ: number;
};

/** Where the part node sits: x/z are millimetres across the bed, y is height above it. */
export type Placement = { x: number; y: number; z: number };

export const IDENTITY_TRANSFORM: Transform = { scale: 100, unit: "mm", rotationX: 0, rotationY: 0, rotationZ: 0 };
export const IDENTITY_PLACEMENT: Placement = { x: 0, y: 0, z: 0 };

export const EULER_ORDER = "XYZ";

export function rotationOf(t: Transform): Quaternion {
  return new Quaternion().setFromEuler(
    new Euler((t.rotationX * Math.PI) / 180, (t.rotationY * Math.PI) / 180, (t.rotationZ * Math.PI) / 180, EULER_ORDER)
  );
}

export function degreesOf(q: Quaternion): { rotationX: number; rotationY: number; rotationZ: number } {
  const e = new Euler().setFromQuaternion(q, EULER_ORDER);
  const round = (v: number) => Math.round((v * 180) / Math.PI * 10) / 10;
  return { rotationX: round(e.x), rotationY: round(e.y), rotationZ: round(e.z) };
}

const BED_UP = new Quaternion().setFromEuler(new Euler(-Math.PI / 2, 0, 0));
const BED_UP_INV = BED_UP.clone().invert();

/**
 * Spin the part about a plate axis — x is bed width, y is up off the plate, z is bed
 * depth — which is how a CAD user thinks, then re-express the result in the file's own
 * axes so the same numbers drive both the drawing and the measurement.
 */
export function rotateInWorld(t: Transform, axis: "x" | "y" | "z", deg: number): Transform {
  const world = new Quaternion().setFromAxisAngle(
    new Vector3(axis === "x" ? 1 : 0, axis === "y" ? 1 : 0, axis === "z" ? 1 : 0),
    (deg * Math.PI) / 180
  );
  const next = BED_UP_INV.clone().multiply(world).multiply(BED_UP).multiply(rotationOf(t));
  return { ...t, ...degreesOf(next) };
}

export const MAX_TRIANGLES = 400_000;

export const PREVIEW_EXTENSIONS = ["stl", "obj"];

export function supportsPreview(filename: string): boolean {
  return PREVIEW_EXTENSIONS.includes(filename.toLowerCase().split(".").pop() ?? "");
}

export function measure(positions: Float32Array): MeshStats {
  const triangles = Math.floor(positions.length / 9);
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let signedVolume = 0;
  let area = 0;

  for (let t = 0; t < triangles; t++) {
    const o = t * 9;
    const ax = positions[o], ay = positions[o + 1], az = positions[o + 2];
    const bx = positions[o + 3], by = positions[o + 4], bz = positions[o + 5];
    const cx = positions[o + 6], cy = positions[o + 7], cz = positions[o + 8];

    minX = Math.min(minX, ax, bx, cx);
    minY = Math.min(minY, ay, by, cy);
    minZ = Math.min(minZ, az, bz, cz);
    maxX = Math.max(maxX, ax, bx, cx);
    maxY = Math.max(maxY, ay, by, cy);
    maxZ = Math.max(maxZ, az, bz, cz);

    signedVolume += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;

    const abx = bx - ax, aby = by - ay, abz = bz - az;
    const acx = cx - ax, acy = cy - ay, acz = cz - az;
    area += 0.5 * Math.hypot(aby * acz - abz * acy, abz * acx - abx * acz, abx * acy - aby * acx);
  }

  if (!Number.isFinite(minX)) {
    return { triangles: 0, width: 0, depth: 0, height: 0, volumeMm3: 0, surfaceAreaMm2: 0 };
  }

  return {
    triangles,
    width: maxX - minX,
    depth: maxY - minY,
    height: maxZ - minZ,
    volumeMm3: Math.abs(signedVolume),
    surfaceAreaMm2: area,
  };
}

export function applyTransform(positions: Float32Array, t: Transform): Float32Array {
  const perUnit = t.unit === "inch" ? 25.4 : 1;
  const k = (t.scale / 100) * perUnit;
  const q = rotationOf(t);
  const rotating = t.rotationX !== 0 || t.rotationY !== 0 || t.rotationZ !== 0;
  const cx = rotating ? centreOf(positions, 0) : 0;
  const cy = rotating ? centreOf(positions, 1) : 0;
  const cz = rotating ? centreOf(positions, 2) : 0;

  const v = new Vector3();
  const out = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    v.set((positions[i] - cx) * k, (positions[i + 1] - cy) * k, (positions[i + 2] - cz) * k).applyQuaternion(q);
    out[i] = v.x;
    out[i + 1] = v.y;
    out[i + 2] = v.z;
  }
  return out;
}

function centreOf(positions: Float32Array, axis: number): number {
  let min = Infinity, max = -Infinity;
  for (let i = axis; i < positions.length; i += 3) {
    if (positions[i] < min) min = positions[i];
    if (positions[i] > max) max = positions[i];
  }
  return Number.isFinite(min) ? (min + max) / 2 : 0;
}

/**
 * Same numbers as `measure(applyTransform(...))` — the bounding box is walked from the
 * rotated vertices — but without building a second vertex array, because the configurator
 * needs it on every gizmo frame. Plastic mass and surface scale with the cube and square
 * of the scale factor, so those carry over from the untouched mesh.
 */
export function orientedStats(positions: Float32Array, raw: MeshStats, t: Transform): MeshStats {
  const perUnit = t.unit === "inch" ? 25.4 : 1;
  const k = (t.scale / 100) * perUnit;
  const q = rotationOf(t);
  const cx = centreOf(positions, 0), cy = centreOf(positions, 1), cz = centreOf(positions, 2);

  const v = new Vector3();
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    v.set((positions[i] - cx) * k, (positions[i + 1] - cy) * k, (positions[i + 2] - cz) * k).applyQuaternion(q);
    minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x);
    minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
    minZ = Math.min(minZ, v.z); maxZ = Math.max(maxZ, v.z);
  }
  if (!Number.isFinite(minX)) return { ...raw, volumeMm3: 0, surfaceAreaMm2: 0 };

  return {
    triangles: raw.triangles,
    width: maxX - minX,
    depth: maxY - minY,
    height: maxZ - minZ,
    volumeMm3: raw.volumeMm3 * k * k * k,
    surfaceAreaMm2: raw.surfaceAreaMm2 * k * k,
  };
}

function parseBinaryStl(view: DataView): Float32Array {
  const count = view.getUint32(80, true);
  if (count > MAX_TRIANGLES) throw new Error("Model has too many triangles to preview (over 400k).");
  const out = new Float32Array(count * 9);
  let o = 0;
  for (let i = 0; i < count; i++) {
    const base = 84 + i * 50 + 12;
    for (let v = 0; v < 3; v++) {
      for (let c = 0; c < 3; c++) out[o++] = view.getFloat32(base + v * 12 + c * 4, true);
    }
  }
  return out;
}

function parseAsciiStl(text: string): Float32Array {
  const verts = text.match(/^\s*vertex\s+(\S+)\s+(\S+)\s+(\S+)\s*$/gm) ?? [];
  const out = new Float32Array(verts.length * 3);
  verts.forEach((line, i) => {
    const nums = line.trim().split(/\s+/).slice(1, 4).map(Number);
    for (let c = 0; c < 3; c++) out[i * 3 + c] = nums[c];
  });
  return out;
}

function parseObj(text: string): Float32Array {
  const vertices: number[] = [];
  const faces: number[][] = [];
  for (const line of text.split("\n")) {
    const parts = line.trim().split(/\s+/);
    if (parts[0] === "v" && parts.length >= 4) {
      vertices.push(Number(parts[1]), Number(parts[2]), Number(parts[3]));
    } else if (parts[0] === "f" && parts.length >= 4) {
      faces.push(parts.slice(1).map((ref) => Number(ref.split("/")[0])));
    }
  }
  const out: number[] = [];
  const vertexCount = vertices.length / 3;
  for (const face of faces) {
    for (let i = 2; i < face.length; i++) {
      for (const ref of [face[0], face[i - 1], face[i]]) {
        const n = ref > 0 ? ref - 1 : vertexCount + ref;
        out.push(vertices[n * 3] ?? 0, vertices[n * 3 + 1] ?? 0, vertices[n * 3 + 2] ?? 0);
      }
    }
  }
  return Float32Array.from(out);
}

export async function parseModel(filename: string, buffer: ArrayBuffer): Promise<Mesh> {
  const ext = filename.toLowerCase().split(".").pop() ?? "";
  let positions: Float32Array;

  if (ext === "obj") {
    positions = parseObj(new TextDecoder().decode(buffer));
  } else if (ext === "stl") {
    const view = new DataView(buffer);
    const declared = view.byteLength >= 84 ? view.getUint32(80, true) : 0;
    const isBinary = view.byteLength === 84 + declared * 50;
    positions = isBinary ? parseBinaryStl(view) : parseAsciiStl(new TextDecoder().decode(buffer));
  } else {
    throw new Error(`No preview for .${ext} files.`);
  }

  if (positions.length < 9) throw new Error("No triangles found in this file.");
  return { positions, stats: measure(positions) };
}
