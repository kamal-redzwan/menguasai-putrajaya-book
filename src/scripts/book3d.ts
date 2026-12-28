// The 3D book behind "Baca dulu". Loaded only when a reader opens the preview.
//
// Leaves lie on the right until turned, then on the left. `turned` counts how many are on the left, and every leaf
// eases towards its own side, so quick taps put several leaves in the air instead of queueing.
import {
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  FrontSide,
  Group,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from "three";

export interface BookOptions {
  cover?: string;
  /** the board colour behind the cover art */
  board: string;
  /** the colour inside the front cover */
  endpaper: string;
  pages: string[];
  /** page height divided by its width */
  ratio: number;
  /** two pages side by side */
  spread: boolean;
  /** sample page to open at, from 0; `pages.length` is the closing card */
  start: number;
  onChange: (state: { first: number; last: number; end: boolean }) => void;
  /** where the right-hand page sits in the stage, in pixels */
  onLayout: (rect: { left: number; top: number; width: number; height: number }) => void;
  onLoading: (loading: boolean) => void;
  onError: () => void;
}

const SEGMENTS = 28;
const TURN_MS = 700;
const GAP = 0.0016;
const PAPER = "#fdfdfb";
const TEXTURE_WIDTH = 1080;

interface Leaf {
  group: Group;
  geometry: BufferGeometry;
  front: MeshBasicMaterial;
  back: MeshBasicMaterial;
  p: number;
  from: number;
  to: number;
  startedAt: number;
}

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function openBook(stage: HTMLElement, options: BookOptions) {
  const { pages, ratio, spread } = options;
  const n = pages.length;

  // The faces in reading order: even ones lie on the right, odd ones on the left. Alone on a phone, each page gets a
  // blank reverse. The closing card always lands on the right.
  const faces: Array<string | null> = [options.cover ?? null, null];
  const pageFace = (i: number) => (spread ? 2 + i : 2 + 2 * i);
  pages.forEach((src, i) => (faces[pageFace(i)] = src));
  const endFace = spread ? 2 + n + (n % 2) : 2 + 2 * n;
  const lastTurn = endFace / 2;
  const turnFor = (page: number) => (page >= n ? lastTurn : Math.ceil(pageFace(page) / 2));

  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  stage.prepend(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera(26, 1, 0.1, 20);
  const book = new Group();
  scene.add(book);

  const board = new Color(options.board);
  const addBox = (w: number, h: number, d: number, x: number, z: number, color: Color) => {
    const mesh = new Mesh(new BoxGeometry(w, h, d), new MeshBasicMaterial({ color }));
    mesh.position.set(x, 0, z);
    book.add(mesh);
  };
  addBox(0.985, ratio * 0.985, 0.07, 0.4925, -0.037, new Color("#dcdce0"));
  addBox(1.02, ratio * 1.015, 0.014, 0.51, -0.081, board.clone().multiplyScalar(0.75));

  // A soft shadow on the page underneath, strongest halfway through a turn.
  const shadowArt = document.createElement("canvas");
  shadowArt.width = 64;
  shadowArt.height = 1;
  const shadowInk = shadowArt.getContext("2d")!;
  const falloff = shadowInk.createLinearGradient(0, 0, 64, 0);
  falloff.addColorStop(0, "rgb(8 10 30 / .55)");
  falloff.addColorStop(1, "rgb(8 10 30 / 0)");
  shadowInk.fillStyle = falloff;
  shadowInk.fillRect(0, 0, 64, 1);
  const shadow = new Mesh(
    new PlaneGeometry(1, ratio),
    new MeshBasicMaterial({ map: new CanvasTexture(shadowArt), transparent: true, depthWrite: false, opacity: 0, side: DoubleSide }),
  );
  shadow.position.set(0.5, 0, (lastTurn + 2) * GAP);
  book.add(shadow);

  // Pictures

  const art = new Map<number, CanvasTexture | "loading">();
  let closed = false;

  function paint(image: HTMLImageElement | null, face: number): CanvasTexture {
    const sheet = document.createElement("canvas");
    const width = image ? Math.min(TEXTURE_WIDTH, renderer.capabilities.maxTextureSize) : 64;
    const height = Math.round(width * ratio);
    sheet.width = width;
    sheet.height = height;
    const ink = sheet.getContext("2d")!;
    ink.fillStyle = face === 0 ? options.board : face === 1 ? options.endpaper : PAPER;
    ink.fillRect(0, 0, width, height);
    if (image) {
      const fit = face === 0 ? Math.max : Math.min;
      const scale = fit(width / image.naturalWidth, height / image.naturalHeight);
      const w = image.naturalWidth * scale;
      const h = image.naturalHeight * scale;
      ink.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
    }
    if (face > 0) {
      const right = face % 2 === 0;
      const gutter = ink.createLinearGradient(right ? 0 : width, 0, right ? width * 0.09 : width * 0.91, 0);
      gutter.addColorStop(0, "rgb(20 20 50 / .22)");
      gutter.addColorStop(1, "rgb(20 20 50 / 0)");
      ink.fillStyle = gutter;
      ink.fillRect(0, 0, width, height);
    }
    const texture = new CanvasTexture(sheet);
    texture.colorSpace = SRGBColorSpace;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return texture;
  }

  function show(face: number, texture: CanvasTexture) {
    const leaf = leaves.get(Math.floor(face / 2));
    if (!leaf) return;
    const material = face % 2 === 0 ? leaf.front : leaf.back;
    material.map = texture;
    material.needsUpdate = true;
    draw();
  }

  async function load(face: number) {
    const ready = art.get(face);
    if (ready === "loading") return;
    if (ready) return show(face, ready);
    const src = faces[face];
    if (!src) {
      const blank = paint(null, face);
      art.set(face, blank);
      return show(face, blank);
    }
    art.set(face, "loading");
    try {
      const image = new Image();
      image.src = src;
      await image.decode();
      // the reader may have closed the book or moved far on while this was on its way
      if (closed || art.get(face) !== "loading") return;
      const texture = paint(image, face);
      art.set(face, texture);
      show(face, texture);
      reportLoading();
      if (face === 0 && turned === 0) {
        clearTimeout(opening);
        opening = setTimeout(lift, 450);
      }
    } catch {
      if (closed) return;
      art.delete(face);
      // a missing cover is only decoration; a missing page is what the reader came for
      if (face > 1) options.onError();
      else show(face, paint(null, face));
    }
  }

  const visibleFaces = () => (spread ? [2 * turned - 1, 2 * turned] : [2 * turned]).filter((f) => faces[f]);
  const reportLoading = () => options.onLoading(visibleFaces().some((f) => !(art.get(f) instanceof CanvasTexture)));

  // Leaves

  const leaves = new Map<number, Leaf>();

  function addLeaf(k: number): Leaf {
    const count = (SEGMENTS + 1) * 2;
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute("color", new BufferAttribute(new Float32Array(count * 3), 3));
    const uv = new Float32Array(count * 2);
    const reverseUv = new Float32Array(count * 2);
    const index: number[] = [];
    for (let i = 0; i <= SEGMENTS; i++) {
      const u = i / SEGMENTS;
      uv.set([u, 0, u, 1], i * 4);
      reverseUv.set([1 - u, 0, 1 - u, 1], i * 4);
      if (i < SEGMENTS) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    geometry.setIndex(index);
    geometry.setAttribute("uv", new BufferAttribute(uv, 2));
    // the reverse shares the shape but has its own print, so its type isn't mirrored
    const reverse = new BufferGeometry();
    reverse.setIndex(geometry.getIndex());
    reverse.setAttribute("position", geometry.getAttribute("position"));
    reverse.setAttribute("color", geometry.getAttribute("color"));
    reverse.setAttribute("uv", new BufferAttribute(reverseUv, 2));

    const front = new MeshBasicMaterial({ color: k === 0 ? "#fff" : PAPER, vertexColors: true, side: FrontSide });
    const back = new MeshBasicMaterial({ color: "#fff", vertexColors: true, side: BackSide });
    const group = new Group();
    const meshes = [new Mesh(geometry, front), new Mesh(reverse, back)];
    for (const mesh of meshes) mesh.frustumCulled = false;
    group.add(...meshes);
    book.add(group);
    const p = k < turned ? 1 : 0;
    const leaf: Leaf = { group, geometry, front, back, p, from: p, to: p, startedAt: 0 };
    leaves.set(k, leaf);
    bend(k, leaf);
    void load(2 * k);
    void load(2 * k + 1);
    return leaf;
  }

  function removeLeaf(k: number, leaf: Leaf) {
    book.remove(leaf.group);
    leaf.geometry.dispose();
    leaf.front.dispose();
    leaf.back.dispose();
    leaves.delete(k);
    for (const face of [2 * k, 2 * k + 1]) {
      const texture = art.get(face);
      if (texture instanceof CanvasTexture) texture.dispose();
      art.delete(face);
    }
  }

  /** Shapes the leaf at its point in the turn: the gutter edge stays put, the free edge leads and curls. */
  function bend(k: number, { geometry, p }: Leaf) {
    const position = geometry.getAttribute("position") as BufferAttribute;
    const color = geometry.getAttribute("color") as BufferAttribute;
    const lift = Math.sin(Math.PI * p);
    const curl = k === 0 ? 0 : 0.8 * lift;
    const width = k === 0 ? 1.02 : 1;
    const half = (ratio / 2) * (k === 0 ? 1.015 : 1);
    const rest = (1 - p) * (lastTurn - k) * GAP + p * k * GAP;
    let x = 0;
    let z = rest;
    for (let i = 0; i <= SEGMENTS; i++) {
      const u = i / SEGMENTS;
      const angle = clamp(Math.PI * p + curl * (2 * u - 1), 0, Math.PI);
      if (i > 0) {
        x += (Math.cos(angle) * width) / SEGMENTS;
        z += (Math.sin(angle) * width) / SEGMENTS;
      }
      position.setXYZ(i * 2, x, -half, z);
      position.setXYZ(i * 2 + 1, x, half, z);
      // flat paper keeps the picture's exact colours; only a raised part darkens
      const shade = 1 - 0.34 * Math.sin(angle) * (k === 0 ? 0.7 : 1);
      color.setXYZ(i * 2, shade, shade, shade);
      color.setXYZ(i * 2 + 1, shade, shade, shade);
    }
    position.needsUpdate = true;
    color.needsUpdate = true;
  }

  // Turning

  let turned = 0;
  let frame = 0;
  /** 0 while the closed book lies at an angle, 1 once it faces the reader */
  let settled = 0;
  let settleFrom = 0;

  /** Keeps the leaves near the reader, and drops the rest with their pictures. */
  function keepNearby() {
    const low = Math.max(0, turned - 2);
    const high = Math.min(lastTurn, turned + 2);
    for (let k = low; k <= high; k++) if (!leaves.has(k)) addLeaf(k);
    for (const [k, leaf] of leaves) if ((k < low || k > high) && leaf.p === leaf.to) removeLeaf(k, leaf);
  }

  function aim(leaf: Leaf, to: number) {
    if (leaf.to === to && leaf.p === to) return;
    leaf.from = leaf.p;
    leaf.to = to;
    leaf.startedAt = performance.now();
  }

  function turnTo(target: number) {
    turned = clamp(target, 1, lastTurn);
    keepNearby();
    for (const [k, leaf] of leaves) aim(leaf, k < turned ? 1 : 0);
    const first = spread ? Math.max(0, 2 * turned - 3) : turned - 1;
    const last = spread ? 2 * turned - 2 : turned - 1;
    options.onChange({ first: Math.min(first, n - 1), last: Math.min(last, n - 1), end: turned === lastTurn });
    reportLoading();
    run();
  }

  function run() {
    if (!frame) frame = requestAnimationFrame(tick);
  }

  function tick(now: number) {
    frame = 0;
    let moving = false;
    for (const [k, leaf] of leaves) {
      if (leaf.p === leaf.to || drag?.leaf === leaf) continue;
      const t = clamp((now - leaf.startedAt) / (TURN_MS * (k === 0 ? 1.3 : 1)), 0, 1);
      leaf.p = t === 1 ? leaf.to : leaf.from + (leaf.to - leaf.from) * ease(t);
      bend(k, leaf);
      moving ||= t < 1;
    }
    if (settled < 1 && turned > 0) {
      settled = clamp((now - settleFrom) / 950, 0, 1);
      moving ||= settled < 1;
    }
    if (!moving) keepNearby();
    draw();
    if (moving) run();
  }

  function draw() {
    if (closed) return;
    let air = 0;
    let side = 1;
    for (const [k, leaf] of leaves) {
      if (k === 0 && !spread) continue;
      const lift = Math.sin(Math.PI * leaf.p);
      if (lift > air) {
        air = lift;
        side = leaf.p < 0.5 ? 1 : -1;
      }
    }
    shadow.scale.x = side;
    shadow.position.x = side * 0.5;
    (shadow.material as MeshBasicMaterial).opacity = air * 0.7;
    place();
    renderer.render(scene, camera);
  }

  // Framing

  let width = 0;
  let height = 0;

  function place() {
    const s = ease(settled);
    const shown = spread ? 1 + s : 1;
    const margin = width < 700 ? 1 : 1.05;
    const fov = Math.tan((camera.fov * Math.PI) / 360) * 2;
    const flat = Math.max((ratio * (spread ? 1.08 : 1.02)) / fov, (shown * margin) / (fov * camera.aspect));
    camera.position.set(spread ? 0.5 * (1 - s) : 0.5, 0, flat * (1 + 0.35 * (1 - s)));
    // the closed book is tilted about its spine, so it is nudged back to the middle
    book.position.x = 0.07 * (1 - s);
    book.rotation.set(-0.12 * (1 - s), -0.55 * (1 - s), 0.03 * (1 - s));
    return flat;
  }

  function resize() {
    width = stage.clientWidth;
    height = stage.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const flat = place();
    const unit = height / (Math.tan((camera.fov * Math.PI) / 360) * 2 * flat);
    const pageWidth = unit;
    const pageHeight = unit * ratio;
    options.onLayout({
      left: spread ? width / 2 : (width - pageWidth) / 2,
      top: (height - pageHeight) / 2,
      width: pageWidth,
      height: pageHeight,
    });
    draw();
  }

  // Swiping: the leaf follows the finger, and finishes or falls back when let go.

  let drag: { leaf?: Leaf; k: number; x: number; y: number; at: number; forward?: boolean } | null = null;

  const reach = () => Math.min(width * 0.8, 420);

  function down(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0 || settled < 1) return;
    drag = { k: -1, x: event.clientX, y: event.clientY, at: performance.now() };
    canvas.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent) {
    if (!drag) return;
    const dx = event.clientX - drag.x;
    if (!drag.leaf) {
      if (Math.abs(dx) < 8) return;
      drag.forward = dx < 0;
      const k = drag.forward ? turned : turned - 1;
      const leaf = leaves.get(k);
      if (!leaf || leaf.p !== leaf.to || (drag.forward ? turned >= lastTurn : turned <= 1)) return;
      drag.k = k;
      drag.leaf = leaf;
    }
    const amount = clamp((drag.forward ? -dx : dx) / reach(), 0, 1);
    drag.leaf.p = drag.forward ? amount : 1 - amount;
    bend(drag.k, drag.leaf);
    draw();
  }

  function up(event: PointerEvent) {
    if (!drag) return;
    const { leaf, forward, x, at } = drag;
    const dx = event.clientX - x;
    const quick = performance.now() - at < 300 && Math.abs(dx) > 24;
    drag = null;
    if (!leaf) {
      if (event.type === "pointerup" && Math.abs(dx) < 8) {
        const box = canvas.getBoundingClientRect();
        turnTo(turned + (event.clientX - box.left > box.width * (spread ? 0.5 : 0.35) ? 1 : -1));
      }
      return;
    }
    const travelled = forward ? leaf.p : 1 - leaf.p;
    const go = event.type === "pointerup" && (quick || travelled > 0.3);
    // from wherever the finger left it
    leaf.to = -1;
    turnTo(turned + (go ? (forward ? 1 : -1) : 0));
  }

  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  const lost = (event: Event) => {
    event.preventDefault();
    options.onError();
  };
  canvas.addEventListener("webglcontextlost", lost);

  const observer = new ResizeObserver(resize);
  observer.observe(stage);

  keepNearby();
  resize();
  // A beat with the book closed, so the reader sees the cover lift; a cover that is slow to arrive isn't waited for.
  let opening = setTimeout(lift, 1400);
  function lift() {
    clearTimeout(opening);
    if (closed || turned > 0) return;
    settleFrom = performance.now();
    turnTo(turnFor(options.start));
  }

  return {
    next: () => settled === 1 && turnTo(turned + 1),
    previous: () => settled === 1 && turnTo(turned - 1),
    close() {
      closed = true;
      clearTimeout(opening);
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      for (const [k, leaf] of leaves) removeLeaf(k, leaf);
      scene.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        object.geometry.dispose();
        (object.material as MeshBasicMaterial).map?.dispose();
        (object.material as MeshBasicMaterial).dispose();
      });
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}

export type OpenBook = ReturnType<typeof openBook>;
