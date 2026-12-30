import * as THREE from "three";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import { PRINTER } from "./pricing";
import { degreesOf, rotationOf, type Placement, type Transform } from "./stl";

export type ViewerView = "iso" | "top" | "bottom" | "front" | "back" | "left" | "right";
export type GizmoMode = "translate" | "rotate" | "scale";
export type CameraKind = "perspective" | "orthographic";

export type ViewerState = {
  /** Raw mesh as parsed — the part node carries the customer's edit instead of the vertices. */
  positions: Float32Array | null;
  tint: string;
  wireframe: boolean;
  grid: boolean;
  box: boolean;
  view: ViewerView | null;
  camera: CameraKind;
  mode: GizmoMode | null;
  snapTranslate: number | null;
  snapRotate: number | null;
  transform: Transform;
  placement: Placement;
};

export type ViewerApi = {
  update: (state: ViewerState) => void;
  fit: () => void;
  dispose: () => void;
};

type Options = {
  editable: boolean;
  onChange?: (transform: Transform, placement: Placement) => void;
  onDragEnd?: () => void;
  onOrbit?: () => void;
};

const BED = PRINTER.bed;
const FOV = 38;

/** STL files are z-up, the viewer is y-up: the model group keeps this and the part node keeps the customer's edit. */
const BASE = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
const BASE_INV = BASE.clone().invert();

const VIEWS: Record<ViewerView, { theta: number; phi: number }> = {
  iso: { theta: Math.PI / 4, phi: 1.02 },
  top: { theta: 0, phi: 0.03 },
  bottom: { theta: Math.PI, phi: Math.PI - 0.03 },
  front: { theta: 0, phi: Math.PI / 2 },
  back: { theta: Math.PI, phi: Math.PI / 2 },
  left: { theta: -Math.PI / 2, phi: Math.PI / 2 },
  right: { theta: Math.PI / 2, phi: Math.PI / 2 },
};

const perUnitOf = (t: Transform) => (t.unit === "inch" ? 25.4 : 1);
const r1 = (v: number) => Math.round(v * 10) / 10;

function plateTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#2b3138";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2800; i++) {
    g.fillStyle = i % 3 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.28)";
    g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  g.strokeStyle = "rgba(255,255,255,0.16)";
  g.lineWidth = 1;
  for (let i = 0; i <= 8; i++) {
    const p = i * 64;
    g.beginPath();
    g.moveTo(p, 0);
    g.lineTo(p, 512);
    g.moveTo(0, p);
    g.lineTo(512, p);
    g.stroke();
  }
  return new THREE.CanvasTexture(canvas);
}

function labelMesh(text: string, width: number, height: number): THREE.Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 512;
  const g = canvas.getContext("2d")!;
  g.clearRect(0, 0, 64, 512);
  g.translate(32, 256);
  g.rotate(-Math.PI / 2);
  g.fillStyle = "rgba(255,255,255,0.75)";
  g.font = "600 26px ui-monospace, monospace";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })
  );
}

export function createScene(host: HTMLElement, options: Options): ViewerApi {
  const { editable } = options;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  let vw = host.clientWidth || 640;
  let vh = host.clientHeight || 420;
  renderer.setSize(vw, vh);
  host.appendChild(renderer.domElement);
  renderer.domElement.style.display = "block";
  renderer.domElement.style.touchAction = "none";

  const scene = new THREE.Scene();
  const persp = new THREE.PerspectiveCamera(FOV, vw / vh, 1, 8000);
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 8000);
  let camera: THREE.PerspectiveCamera | THREE.OrthographicCamera = persp;

  scene.add(new THREE.HemisphereLight(0xffffff, 0x30363d, 1.15));
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(220, 420, 260);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xbfd4ff, 0.6);
  rim.position.set(-260, 180, -220);
  scene.add(rim);

  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(BED.width, 14, BED.depth),
    [
      new THREE.MeshStandardMaterial({ color: 0x1b1f24, roughness: 0.85 }),
      new THREE.MeshStandardMaterial({ color: 0x1b1f24, roughness: 0.85 }),
      new THREE.MeshStandardMaterial({ map: plateTexture(), roughness: 0.7 }),
      new THREE.MeshStandardMaterial({ color: 0x11151a, roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ color: 0x1b1f24, roughness: 0.85 }),
      new THREE.MeshStandardMaterial({ color: 0x1b1f24, roughness: 0.85 }),
    ]
  );
  plate.position.y = -7;
  scene.add(plate);

  const stripGeometry = new THREE.BoxGeometry(BED.width * PRINTER.nozzleStrip, 0.6, BED.depth * 0.86);
  const stripMaterial = new THREE.MeshBasicMaterial({ color: 0x8f9aa4, transparent: true, opacity: 0.35 });
  for (const sign of [-1, 1]) {
    const strip = new THREE.Mesh(stripGeometry, stripMaterial);
    strip.position.set(sign * (BED.width / 2 - (BED.width * PRINTER.nozzleStrip) / 2), 0.35, 0);
    scene.add(strip);
    const label = labelMesh(
      sign < 0 ? "LEFT NOZZLE ONLY AREA" : "RIGHT NOZZLE ONLY AREA",
      BED.width * PRINTER.nozzleStrip,
      BED.depth * 0.86
    );
    label.rotation.x = -Math.PI / 2;
    label.position.set(strip.position.x, 0.7, 0);
    scene.add(label);
  }

  const grid = new THREE.GridHelper(BED.width, 13, 0x9fb3c8, 0xd7e2ea);
  grid.position.y = 0.05;
  grid.visible = false;
  scene.add(grid);

  const part = new THREE.Group();
  const modelGroup = new THREE.Group();
  modelGroup.rotation.x = -Math.PI / 2;
  part.add(modelGroup);
  scene.add(part);

  const boxHelper = new THREE.Box3Helper(new THREE.Box3(), 0x2f6fd0);
  boxHelper.visible = false;
  scene.add(boxHelper);

  const material = new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.5, metalness: 0.05 });
  let mesh: THREE.Mesh | null = null;

  const orbit = { theta: VIEWS.iso.theta, phi: VIEWS.iso.phi, radius: 620, target: new THREE.Vector3(0, 40, 0) };
  const _size = new THREE.Vector3();
  const _center = new THREE.Vector3();
  const _userQ = new THREE.Quaternion();
  const _right = new THREE.Vector3();
  const _up = new THREE.Vector3();
  let orbitLocked = false;

  const render = () => renderer.render(scene, camera);

  function updateFrustum() {
    const half = Math.tan(((FOV / 2) * Math.PI) / 180) * orbit.radius;
    ortho.left = -half * (vw / vh);
    ortho.right = half * (vw / vh);
    ortho.top = half;
    ortho.bottom = -half;
    ortho.updateProjectionMatrix();
  }

  function placeCamera() {
    const { theta, phi, radius, target } = orbit;
    camera.position.set(
      target.x + radius * Math.sin(phi) * Math.sin(theta),
      target.y + radius * Math.cos(phi),
      target.z + radius * Math.sin(phi) * Math.cos(theta)
    );
    camera.lookAt(target);
    if (camera === ortho) updateFrustum();
  }

  /** World-space bounds of the drawn model, or null before a mesh is loaded. */
  function partBox(): THREE.Box3 | null {
    if (!mesh) return null;
    part.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(mesh);
    return Number.isFinite(box.min.y) ? box : null;
  }

  /** Keep the lowest point of the model `lift` mm above the plate, whatever the orientation is. */
  function seat(lift: number) {
    const box = partBox();
    if (box) part.position.y += lift - box.min.y;
  }

  function fit() {
    const box = partBox();
    const span = Math.max(BED.width, box ? box.getSize(_size).length() : 0, 40);
    orbit.radius = Math.min(4000, Math.max(90, span * 1.35));
    if (box) box.getCenter(_center);
    orbit.target.set(box ? _center.x : 0, box ? Math.max(20, _center.y) : 40, box ? _center.z : 0);
    placeCamera();
    render();
  }

  function report() {
    if (!editable || !options.onChange) return;
    _userQ.copy(BASE_INV).multiply(part.quaternion).multiply(BASE);
    const perUnit = perUnitOf(state.transform);
    const box = partBox();
    options.onChange(
      { ...state.transform, scale: r1((part.scale.x / perUnit) * 100), ...degreesOf(_userQ) },
      { x: r1(part.position.x), y: r1(box ? box.min.y : part.position.y), z: r1(part.position.z) }
    );
  }

  function applyPose(t: Transform, p: Placement) {
    part.scale.setScalar((t.scale / 100) * perUnitOf(t));
    part.quaternion.copy(BASE).multiply(rotationOf(t)).multiply(BASE_INV);
    part.position.set(p.x, part.position.y, p.z);
    seat(p.y);
  }

  const same = (a: Transform, b: Transform, p: Placement, q: Placement) =>
    a.unit === b.unit &&
    [a.scale, b.scale].every((v) => Number.isFinite(v)) &&
    Math.abs(a.scale - b.scale) < 1e-4 &&
    Math.abs(a.rotationX - b.rotationX) < 1e-4 &&
    Math.abs(a.rotationY - b.rotationY) < 1e-4 &&
    Math.abs(a.rotationZ - b.rotationZ) < 1e-4 &&
    Math.abs(p.x - q.x) < 1e-4 &&
    Math.abs(p.y - q.y) < 1e-4 &&
    Math.abs(p.z - q.z) < 1e-4;

  let state: ViewerState = {
    positions: null,
    tint: "#c0392b",
    wireframe: false,
    grid: true,
    box: false,
    view: "iso",
    camera: "perspective",
    mode: null,
    snapTranslate: null,
    snapRotate: null,
    transform: { scale: 100, unit: "mm", rotationX: 0, rotationY: 0, rotationZ: 0 },
    placement: { x: 0, y: 0, z: 0 },
  };
  let prev: ViewerState | null = null;
  let posed: { transform: Transform; placement: Placement } | null = null;

  const controls = editable ? new TransformControls(camera, renderer.domElement) : null;
  if (controls) {
    controls.setSpace("world");
    controls.setSize(0.85);
    controls.addEventListener("dragging-changed", (event) => {
      const dragging = Boolean((event as unknown as { value: boolean }).value);
      orbitLocked = dragging;
      if (!dragging) options.onDragEnd?.();
    });
    controls.addEventListener("objectChange", () => {
      if (controls.mode === "scale") {
        const uniform = Math.cbrt(Math.abs(part.scale.x * part.scale.y * part.scale.z)) || 1;
        part.scale.setScalar(uniform);
      }
      seat(state.placement.y);
      render();
      report();
    });
    scene.add(controls.getHelper());
  }

  // --- camera navigation ---------------------------------------------------
  let gesture: { kind: "orbit" | "pan"; x: number; y: number; id: number } | null = null;

  function panBy(dx: number, dy: number) {
    const perPixel =
      camera === ortho ? (ortho.top - ortho.bottom) / vh : (2 * Math.tan(((FOV / 2) * Math.PI) / 180) * orbit.radius) / vh;
    _right.setFromMatrixColumn(camera.matrixWorld, 0);
    _up.setFromMatrixColumn(camera.matrixWorld, 1);
    orbit.target.addScaledVector(_right, -dx * perPixel).addScaledVector(_up, dy * perPixel);
  }

  const onPointerDown = (e: PointerEvent) => {
    if (orbitLocked || (controls && controls.axis !== null)) return;
    gesture = {
      kind: e.button === 1 || e.button === 2 || e.shiftKey ? "pan" : "orbit",
      x: e.clientX,
      y: e.clientY,
      id: e.pointerId,
    };
    renderer.domElement.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!gesture || gesture.id !== e.pointerId) return;
    const dx = e.clientX - gesture.x;
    const dy = e.clientY - gesture.y;
    const { kind } = gesture;
    gesture = { ...gesture, x: e.clientX, y: e.clientY };
    if (kind === "pan") {
      panBy(dx, dy);
    } else {
      orbit.theta -= dx * 0.008;
      orbit.phi = Math.min(Math.PI - 0.03, Math.max(0.03, orbit.phi - dy * 0.008));
      options.onOrbit?.();
    }
    placeCamera();
    render();
  };

  const endGesture = (e: PointerEvent) => {
    gesture = null;
    if (renderer.domElement.hasPointerCapture(e.pointerId)) renderer.domElement.releasePointerCapture(e.pointerId);
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    orbit.radius = Math.min(4500, Math.max(40, orbit.radius * (1 + Math.sign(e.deltaY) * 0.1)));
    placeCamera();
    render();
  };

  const onContextMenu = (e: Event) => e.preventDefault();

  renderer.domElement.addEventListener("pointerdown", onPointerDown);
  renderer.domElement.addEventListener("pointermove", onPointerMove);
  renderer.domElement.addEventListener("pointerup", endGesture);
  renderer.domElement.addEventListener("pointercancel", endGesture);
  renderer.domElement.addEventListener("wheel", onWheel, { passive: false });
  renderer.domElement.addEventListener("contextmenu", onContextMenu);

  const resize = () => {
    vw = host.clientWidth || 640;
    vh = host.clientHeight || 420;
    renderer.setSize(vw, vh);
    persp.aspect = vw / vh;
    persp.updateProjectionMatrix();
    placeCamera();
    updateFrustum();
    render();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);

  let raf = 0;
  const tick = () => {
    raf = requestAnimationFrame(tick);
    render();
  };
  placeCamera();
  updateFrustum();
  tick();

  function buildMesh(positions: Float32Array | null) {
    if (mesh) {
      modelGroup.remove(mesh);
      mesh.geometry.dispose();
      mesh = null;
    }
    if (!positions) {
      boxHelper.visible = false;
      return;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions.slice(), 3));
    geometry.computeVertexNormals();
    const raw = new THREE.Box3().setFromBufferAttribute(geometry.getAttribute("position") as THREE.BufferAttribute);
    if (raw.isEmpty()) return;
    const centre = raw.getCenter(new THREE.Vector3());
    geometry.translate(-centre.x, -centre.y, -centre.z);

    material.color.set(state.tint);
    material.wireframe = state.wireframe;
    mesh = new THREE.Mesh(geometry, material);
    modelGroup.add(mesh);
  }

  return {
    update(next) {
      const before = prev;
      prev = state;
      state = next;

      const fresh = !before || next.positions !== before.positions;
      if (fresh) {
        buildMesh(next.positions);
        posed = null;
      } else {
        if (next.tint !== before.tint) material.color.set(next.tint);
        if (next.wireframe !== before.wireframe) material.wireframe = next.wireframe;
      }
      if (!posed || !same(posed.transform, next.transform, posed.placement, next.placement)) {
        applyPose(next.transform, next.placement);
        posed = { transform: next.transform, placement: next.placement };
      }
      if (fresh) fit();

      grid.visible = next.grid;
      boxHelper.visible = next.box && !!mesh;
      if (boxHelper.visible) {
        const box = partBox();
        if (box) {
          boxHelper.box.copy(box);
          boxHelper.updateMatrixWorld(true);
        }
      }

      if (next.camera !== before?.camera) {
        camera = next.camera === "orthographic" ? ortho : persp;
        if (camera === persp) {
          persp.aspect = vw / vh;
          persp.updateProjectionMatrix();
        }
        if (controls) controls.camera = camera;
        placeCamera();
      }

      if (next.view && next.view !== before?.view) {
        orbit.theta = VIEWS[next.view].theta;
        orbit.phi = VIEWS[next.view].phi;
        placeCamera();
      }

      if (controls) {
        if (next.mode !== before?.mode) {
          if (next.mode) {
            controls.setMode(next.mode);
            controls.attach(part);
          } else {
            controls.detach();
          }
        }
        if (next.snapTranslate !== before?.snapTranslate) controls.setTranslationSnap(next.snapTranslate);
        if (next.snapRotate !== before?.snapRotate) {
          controls.setRotationSnap(next.snapRotate === null ? null : (next.snapRotate * Math.PI) / 180);
        }
      }

      render();
    },
    fit,
    dispose() {
      cancelAnimationFrame(raf);
      observer.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", endGesture);
      renderer.domElement.removeEventListener("pointercancel", endGesture);
      renderer.domElement.removeEventListener("wheel", onWheel);
      renderer.domElement.removeEventListener("contextmenu", onContextMenu);
      controls?.detach();
      controls?.dispose();
      scene.traverse((object) => {
        const withGeometry = object as THREE.Mesh;
        if (withGeometry.geometry) withGeometry.geometry.dispose();
      });
      material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
