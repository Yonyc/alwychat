<script lang="ts">
  // Edit a photo before sending it (optional: the Edit button on a waiting photo): crop, rotate,
  // draw, text, and a blur brush (pixelates faces, plates, numbers). Every tool works on one
  // canvas at the photo's resolution (at most MAX_SIDE), with undo; Done gives a JPEG. Texts stay
  // on their own above it until Done, to be moved and changed. Pinch or wheel to zoom.
  import { tr } from "$lib/i18n/index.svelte";
  import { onBack } from "$lib/back.svelte";
  import { focusTrap } from "$lib/focusTrap";
  import { calm } from "$lib/motion";
  import { confirm } from "$lib/stores/confirm.svelte";
  import { onMount, tick, untrack } from "svelte";
  import { fade } from "svelte/transition";
  import X from "@lucide/svelte/icons/x";
  import Check from "@lucide/svelte/icons/check";
  import Undo2 from "@lucide/svelte/icons/undo-2";
  import Crop from "@lucide/svelte/icons/crop";
  import RotateCw from "@lucide/svelte/icons/rotate-cw";
  import Brush from "@lucide/svelte/icons/brush";
  import Type from "@lucide/svelte/icons/type";
  import ScanFace from "@lucide/svelte/icons/scan-face";
  import Trash2 from "@lucide/svelte/icons/trash-2";

  let { src, onDone, onCancel }: { src: string; onDone: (jpeg: Blob) => void; onCancel: () => void } = $props();

  const MAX_SIDE = 4096;
  const HISTORY = 15;
  const COLORS: [string, string][] = [
    ["#ffffff", tr("White")],
    ["#111111", tr("Black")],
    ["#ff3b30", tr("Red")],
    ["#ffcc00", tr("Yellow")],
    ["#34c759", tr("Green")],
    ["#0a84ff", tr("Blue")],
    ["#af52de", tr("Purple")],
  ];

  type Tool = "crop" | "draw" | "text" | "blur";
  let tool = $state<Tool | null>(null);
  let color = $state("#ff3b30");
  /** Brush / text size, in screen pixels (scaled to the photo). */
  let size = $state(8);
  let ready = $state(false);
  let error = $state<string | null>(null);
  let busy = $state(false);

  let canvas = $state<HTMLCanvasElement>();
  let stage = $state<HTMLDivElement>();
  /** Where the canvas is drawn inside the stage, zoom included (CSS pixels), for overlays and pointers. */
  let view = $state({ left: 0, top: 0, width: 0, height: 0 });
  /** The photo's size (its pixels), as state for what's worked out from it. */
  let photo = $state({ w: 0, h: 0 });

  /** A text on the photo: its letters as a picture, whose top left corner is at x, y (photo pixels). */
  interface Placed {
    id: number;
    x: number;
    y: number;
    value: string;
    color: string;
    /** Size asked for (photo pixels); smaller in the picture if it didn't fit. */
    px: number;
    picture: HTMLCanvasElement;
  }
  /** Never changed in place: the history keeps the lists as they were. */
  let texts = $state.raw<Placed[]>([]);
  let nextId = 1;

  /** Before each change: the texts, and the photo when it's the photo that changes. */
  let history: { texts: Placed[]; photo: HTMLCanvasElement | null }[] = [];
  let canUndo = $state(false);

  /** ✕ and back: asks first when there's something to lose. */
  async function cancel() {
    if (
      (canUndo || textChanged() || (crop && cropTouched)) &&
      (await confirm.ask({
        title: tr("Discard your changes?"),
        text: tr("The photo goes back to how it was before editing."),
        action: tr("Discard"),
        danger: true,
      })) !== true
    )
      return;
    onCancel();
  }
  $effect(() => onBack(() => void cancel()));

  onMount(() => {
    const img = new Image();
    // media:// answers with CORS headers: the canvas stays readable (toBlob).
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      canvas!.width = Math.round(img.naturalWidth * k);
      canvas!.height = Math.round(img.naturalHeight * k);
      canvas!.getContext("2d")!.drawImage(img, 0, 0, canvas!.width, canvas!.height);
      photo = { w: canvas!.width, h: canvas!.height };
      ready = true;
      requestAnimationFrame(measure);
    };
    img.onerror = () => (error = tr("Couldn't open this photo"));
    img.src = src;
    const observer = new ResizeObserver(measure);
    observer.observe(stage!);
    return () => observer.disconnect();
  });

  // Zoom: 1 = the whole photo in the stage. `pan` moves it from there (screen pixels).
  const MAX_ZOOM = 10;
  let zoom = $state(1);
  let pan = { x: 0, y: 0 };
  /** The stage without a keyboard over it: letter sizes on the slider don't depend on it. */
  let room = $state({ w: 0, h: 0 });

  /** Fit the photo in the stage (contain, centred), zoomed, and remember where it is drawn. */
  function measure() {
    if (!canvas || !stage || !canvas.width) return;
    // Cropping: room around the photo for the corner handles (a finger at the very edge of a
    // phone's screen is the back gesture).
    const pad = tool === "crop" ? 28 : 8;
    const { clientWidth: W, clientHeight: H } = stage;
    if (W !== room.w) room = { w: W, h: H };
    else if (H > room.h) room.h = H;
    const k = Math.min((W - pad * 2) / canvas.width, (H - pad * 2) / canvas.height) * zoom;
    const width = canvas.width * k;
    const height = canvas.height * k;
    // Zoomed: its edges stop at the stage's (less the room for the handles).
    const limit = (size: number, space: number) => Math.max(0, (size - space) / 2 + pad);
    const farX = width > W - pad * 2 ? limit(width, W) : 0;
    const farY = height > H - pad * 2 ? limit(height, H) : 0;
    pan = { x: Math.max(-farX, Math.min(farX, pan.x)), y: Math.max(-farY, Math.min(farY, pan.y)) };
    view = { left: (W - width) / 2 + pan.x, top: (H - height) / 2 + pan.y, width, height };
    canvas.style.left = `${view.left}px`;
    canvas.style.top = `${view.top}px`;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
  }

  /** Zoom to `next`; the point of the photo that was at `from` on screen comes to `to`. */
  function zoomTo(next: number, from: { x: number; y: number }, to = from) {
    if (!stage) return;
    next = Math.max(1, Math.min(MAX_ZOOM, next));
    const r = stage.getBoundingClientRect();
    const middle = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    const k = next / zoom;
    pan = {
      x: to.x - middle.x - (from.x - middle.x - pan.x) * k,
      y: to.y - middle.y - (from.y - middle.y - pan.y) * k,
    };
    zoom = next;
    measure();
  }
  function wholePhoto() {
    zoom = 1;
    pan = { x: 0, y: 0 };
  }
  // Svelte's wheel listeners are passive (can't stop the page scrolling): add our own.
  $effect(() => {
    const el = stage;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (ready && !stroking && !press && !drag && !pinching) zoomTo(zoom * Math.exp(-e.deltaY * 0.0015), { x: e.clientX, y: e.clientY });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  });

  const ctx = () => canvas!.getContext("2d")!;
  /** Photo pixels per screen pixel. */
  const scale = () => canvas!.width / Math.max(1, view.width);

  function copyOf(source: HTMLCanvasElement) {
    const c = document.createElement("canvas");
    c.width = source.width;
    c.height = source.height;
    c.getContext("2d")!.drawImage(source, 0, 0);
    return c;
  }

  /** Keep things as they are now for Undo; `drawing`: the photo itself is about to change. */
  function remember(drawing: boolean) {
    history.push({ texts, photo: drawing ? copyOf(canvas!) : null });
    // Copies of the photo take memory: the oldest goes, with what came before it.
    if (history.filter((h) => h.photo).length > HISTORY) history.splice(0, history.findIndex((h) => h.photo) + 1);
    canUndo = true;
  }

  function undo() {
    // The text being typed is the last thing done.
    const typed = textChanged();
    text = null;
    if (typed || !restore()) return;
    if (tool === "crop") startCrop();
    requestAnimationFrame(measure);
  }

  /** Put things back as they were before the last change. */
  function restore() {
    const last = history.pop();
    if (!last) return false;
    texts = last.texts;
    if (last.photo) {
      if (last.photo.width !== canvas!.width || last.photo.height !== canvas!.height) wholePhoto();
      draw(last.photo);
    }
    canUndo = history.length > 0;
    return true;
  }

  function draw(next: HTMLCanvasElement) {
    canvas!.width = next.width;
    canvas!.height = next.height;
    ctx().drawImage(next, 0, 0);
    photo = { w: next.width, h: next.height };
  }

  /** Replace the photo with `next` (rotation, crop). `move`: where the middle of a text goes, or
   * null when it went away with that part of the photo. */
  function replace(next: HTMLCanvasElement, move: (t: Placed, x: number, y: number) => { x: number; y: number } | null) {
    remember(true);
    draw(next);
    texts = texts.flatMap((t) => {
      const at = move(t, t.x + t.picture.width / 2, t.y + t.picture.height / 2);
      return at ? place(t.id, t.value, t.color, t.px, at.x, at.y) : [];
    });
    wholePhoto();
    requestAnimationFrame(measure);
  }

  function rotate() {
    commitText();
    const src = canvas!;
    const next = document.createElement("canvas");
    next.width = src.height;
    next.height = src.width;
    const g = next.getContext("2d")!;
    g.translate(next.width, 0);
    g.rotate(Math.PI / 2);
    g.drawImage(src, 0, 0);
    // Texts stay upright, at the same place of the photo.
    const height = src.height;
    replace(next, (_, x, y) => ({ x: height - y, y: x }));
    if (tool === "crop") startCrop();
  }

  function choose(next: Tool) {
    commitText();
    crop = null;
    // Cropping starts from the whole photo.
    if (next === "crop") wholePhoto();
    tool = tool === next ? null : next;
    if (tool === "crop") startCrop();
    measure();
  }

  /** Pointer position in photo pixels. */
  function at(e: { clientX: number; clientY: number }) {
    const r = canvas!.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) * canvas!.width) / r.width,
      y: ((e.clientY - r.top) * canvas!.height) / r.height,
    };
  }

  // ── Fingers and the mouse on the photo ──
  // One draws, moves a text or the crop frame, or (no tool) moves a zoomed photo. A second finger
  // stops that and takes back what the pinch began to do; both then zoom and move the photo,
  // until all are lifted.
  const fingers = new Map<number, { x: number; y: number }>();
  let pinching = false;
  let stroking = false;
  let last = { x: 0, y: 0 };
  /** When the stroke started: a second finger right after it means a pinch, not a drawing. */
  let strokeAt = 0;
  /** The photo pixelated (blur brush): painted through a round brush. */
  let mosaic: HTMLCanvasElement | null = null;
  /** Pressed with the text tool or none: a tap (writes, or changes a text), or moving something. */
  let press: { x: number; y: number; on: Placed | null; moved: boolean; panFrom: { x: number; y: number } } | null = null;

  const spread = () => {
    const [a, b] = [...fingers.values()];
    return { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  const onField = (e: Event) => !!(e.target as Element).closest?.(".text-entry");

  // On the stage in the capture phase: the crop frame and its handles are covered too.
  function fingerDown(e: PointerEvent) {
    if (!ready || busy) return;
    if (e.isPrimary) {
      fingers.clear();
      pinching = false;
    }
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size < 2) return;
    e.preventDefault();
    e.stopPropagation();
    if (pinching) return;
    pinching = true;
    if (stroking && e.timeStamp - strokeAt < 300) restore();
    strokeEnd();
    if (press?.on && press.moved) restore();
    press = null;
    if (drag) {
      crop = drag.from;
      ({ touched: cropTouched, moved: cropMoved } = drag);
      drag = null;
    }
  }
  function fingerMove(e: PointerEvent) {
    if (!fingers.has(e.pointerId)) return;
    if (!pinching) return void fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.stopPropagation();
    if (fingers.size !== 2) return;
    const from = spread();
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const to = spread();
    zoomTo((zoom * to.dist) / from.dist, from, to);
  }
  function fingerUp(e: PointerEvent) {
    fingers.delete(e.pointerId);
    if (!pinching) return;
    e.stopPropagation();
    if (!fingers.size) pinching = false;
  }

  function pointerDown(e: PointerEvent) {
    if (pinching || !e.isPrimary || onField(e) || !ready || busy) return;
    // The middle button moves the photo whatever the tool.
    const grab = e.button === 1;
    if (e.button > 1 || (tool === "crop" && !grab)) return;
    // Nor does the browser take the focus from the text field.
    e.preventDefault();
    if (!grab && (tool === "draw" || tool === "blur")) return void (e.target === canvas && strokeStart(e));
    stage!.setPointerCapture(e.pointerId);
    press = { x: e.clientX, y: e.clientY, on: grab || text ? null : textAt(e), moved: false, panFrom: pan };
    if (grab) press.moved = true;
  }
  function pointerMove(e: PointerEvent) {
    if (drag) return cropMove(e);
    if (stroking) return strokeTo(e);
    if (!press || !e.isPrimary) {
      over = e.pointerType === "mouse" && (!tool || tool === "text") && !text ? (textAt(e)?.id ?? null) : null;
      return;
    }
    const dx = e.clientX - press.x;
    const dy = e.clientY - press.y;
    if (!press.moved) {
      if (Math.hypot(dx, dy) < 8) return;
      press.moved = true;
      if (press.on) remember(false);
    }
    const on = press.on;
    if (!on) {
      pan = { x: press.panFrom.x + dx, y: press.panFrom.y + dy };
      return measure();
    }
    const k = scale();
    const to = inside(on.picture, on.x + dx * k, on.y + dy * k);
    texts = texts.map((t) => (t.id === on.id ? { ...t, ...to } : t));
  }
  function pointerUp(e: PointerEvent) {
    drag = null;
    if (stroking) return strokeEnd();
    const p = press;
    press = null;
    if (!p || p.moved || e.type === "pointercancel") return;
    // A tap: elsewhere, it finishes the text; on a text, it changes it; else it starts one.
    if (text) return commitText();
    if (p.on) return void write(p.on);
    if (tool === "text" && onPhoto(e)) void write(null, at(e));
  }

  function onPhoto(e: PointerEvent) {
    const p = at(e);
    return p.x >= 0 && p.y >= 0 && p.x <= canvas!.width && p.y <= canvas!.height;
  }
  /** The text under a finger (the top one), with a little room around small ones. */
  function textAt(e: PointerEvent) {
    const p = at(e);
    const k = scale();
    return (
      texts.findLast((t) => {
        const w = t.picture.width;
        const h = t.picture.height;
        const mx = Math.max(6, 22 - w / k / 2) * k;
        const my = Math.max(6, 22 - h / k / 2) * k;
        return p.x > t.x - mx && p.x < t.x + w + mx && p.y > t.y - my && p.y < t.y + h + my;
      }) ?? null
    );
  }
  /** The text under the mouse (it can be taken). */
  let over = $state<number | null>(null);

  // ── Draw and blur: strokes on the photo ──
  function strokeStart(e: PointerEvent) {
    stage!.setPointerCapture(e.pointerId);
    remember(true);
    stroking = true;
    strokeAt = e.timeStamp;
    last = at(e);
    if (tool === "blur") {
      // Blocks of ~1/40 of the photo: faces and text become unreadable.
      const block = Math.max(8, Math.round(Math.max(canvas!.width, canvas!.height) / 40));
      const small = document.createElement("canvas");
      small.width = Math.max(1, Math.round(canvas!.width / block));
      small.height = Math.max(1, Math.round(canvas!.height / block));
      small.getContext("2d")!.drawImage(canvas!, 0, 0, small.width, small.height);
      mosaic = document.createElement("canvas");
      mosaic.width = canvas!.width;
      mosaic.height = canvas!.height;
      const m = mosaic.getContext("2d")!;
      m.imageSmoothingEnabled = false;
      m.drawImage(small, 0, 0, mosaic.width, mosaic.height);
    }
    strokeTo(e);
  }

  function strokeTo(e: PointerEvent) {
    if (!e.isPrimary) return;
    const p = at(e);
    const g = ctx();
    if (tool === "draw") {
      g.strokeStyle = color;
      g.lineWidth = size * scale();
      g.lineCap = "round";
      g.lineJoin = "round";
      g.beginPath();
      g.moveTo(last.x, last.y);
      g.lineTo(p.x + 0.01, p.y);
      g.stroke();
    } else if (tool === "blur" && mosaic) {
      // A brush ~4× the pen, so a face takes a stroke or two.
      const r = size * 4 * scale();
      const steps = Math.max(1, Math.ceil(Math.hypot(p.x - last.x, p.y - last.y) / (r / 2)));
      for (let i = 1; i <= steps; i++) {
        const x = last.x + ((p.x - last.x) * i) / steps;
        const y = last.y + ((p.y - last.y) * i) / steps;
        g.save();
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.clip();
        g.drawImage(mosaic, 0, 0);
        g.restore();
      }
    }
    last = p;
  }

  function strokeEnd() {
    stroking = false;
    mosaic = null;
  }

  // ── Text: tap where it goes, type; Enter, a tap elsewhere, another tool or Done puts it there ──
  // Placed, it can be dragged, or tapped to change its words, colour and size, or delete it.
  // Its place is kept in photo pixels: when the phone's keyboard opens, the photo gets smaller
  // and the field follows it.
  /** Being typed: `x`, `y` its middle, `px` the size of the letters, in photo pixels. `was`: the
   * placed text it changes (hidden meanwhile). */
  let text = $state<{ x: number; y: number; value: string; color: string; px: number; was: Placed | null } | null>(null);
  let textInput = $state<HTMLInputElement>();
  const FONT = "Inter, system-ui, sans-serif";
  /** Letters of one step of the size slider, in photo pixels: 3.5 px on screen with the whole photo in view. */
  const step = $derived(photo.w && room.w ? 3.5 * Math.max(photo.w / Math.max(1, room.w - 16), photo.h / Math.max(1, room.h - 16)) : 1);

  // Back (or Escape) while typing: the text is kept, the next one closes the editor.
  const typing = $derived(!!text);
  $effect(() => {
    if (typing) return onBack(commitText);
  });

  /** Something typed or changed, not placed yet. */
  function textChanged() {
    if (!text) return false;
    const { was } = text;
    return was ? text.value.trim() !== was.value || text.color !== was.color || text.px !== was.px : !!text.value.trim();
  }

  /** Open the field: on a placed text, or for a new one. */
  function write(was: Placed | null, at = { x: 0, y: 0 }) {
    tool = "text";
    over = null;
    text = was
      ? { x: was.x + was.picture.width / 2, y: was.y + was.picture.height / 2, value: was.value, color: was.color, px: was.px, was }
      : { ...at, value: "", color, px: size * step, was: null };
    // preventScroll: the browser would push the photo aside to show the field.
    void tick().then(() => textInput?.focus({ preventScroll: true }));
  }
  function pickColor(c: string) {
    color = c;
    if (text) text.color = c;
  }
  function pickSize(n: number) {
    size = n;
    if (text) text.px = n * step;
  }
  function deleteText() {
    const was = text?.was;
    text = null;
    if (!was) return;
    remember(false);
    texts = texts.filter((t) => t.id !== was.id);
  }

  /** The field over the photo: as wide as its text, kept inside the stage. */
  const field = $derived.by(() => {
    if (!text || !stage || !view.width) return null;
    const k = view.width / photo.w;
    const g = untrack(ctx);
    // The size it will have; zoomed far in, not larger than the stage can show.
    const font = Math.min(text.px * k, stage.clientHeight * 0.4);
    g.font = `700 ${font}px ${FONT}`;
    const stageW = stage.clientWidth;
    const width = Math.min(stageW - 16, Math.max(150, g.measureText(text.value).width + 28));
    const height = font * 1.3 + 14;
    const inside = (at: number, half: number, room: number) => Math.max(half + 4, Math.min(room - half - 4, at));
    return {
      left: inside(view.left + text.x * k, width / 2, stageW),
      top: inside(view.top + text.y * k, height / 2, stage.clientHeight),
      width,
      font,
    };
  });

  /** The text on lines that fit in the photo, with letters made smaller if they still don't. */
  function layOut(g: CanvasRenderingContext2D, value: string, wanted: number) {
    const room = { w: canvas!.width * 0.94, h: canvas!.height * 0.94 };
    for (let px = wanted; ; px *= 0.9) {
      g.font = `700 ${px}px ${FONT}`;
      const lines: string[] = [];
      for (const word of value.split(/\s+/)) {
        const longer = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
        if (lines.length && g.measureText(longer).width <= room.w) lines[lines.length - 1] = longer;
        else lines.push(word);
      }
      const w = Math.max(...lines.map((l) => g.measureText(l).width)) + px / 7;
      const h = lines.length * px * 1.2;
      if ((w <= room.w && h <= room.h) || px < 8) return { px, lines, w, h };
    }
  }

  /** Whole, even when put near an edge; on whole pixels, so it's saved exactly as shown. */
  function inside(picture: HTMLCanvasElement, x: number, y: number) {
    const keep = (at: number, size: number, room: number) => Math.round(Math.max(0, Math.min(room - size, at)));
    return { x: keep(x, picture.width, canvas!.width), y: keep(y, picture.height, canvas!.height) };
  }

  /** A text as a picture, with its middle at (cx, cy) or as near as fits. */
  function place(id: number, value: string, color: string, wanted: number, cx: number, cy: number): Placed {
    const { px, lines, w, h } = layOut(ctx(), value, wanted);
    const picture = document.createElement("canvas");
    // A little room around the letters for accents, tails and the outline.
    picture.width = Math.min(canvas!.width, Math.ceil(w + px / 2));
    picture.height = Math.min(canvas!.height, Math.ceil(h + px / 5));
    const g = picture.getContext("2d")!;
    g.font = `700 ${px}px ${FONT}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    // An outline in the opposite tone keeps it readable on any photo.
    g.strokeStyle = color === "#111111" ? "#ffffff" : "#000000";
    g.lineWidth = px / 7;
    g.fillStyle = color;
    lines.forEach((line, i) => {
      const y = picture.height / 2 + (i - (lines.length - 1) / 2) * px * 1.2;
      g.strokeText(line, picture.width / 2, y);
      g.fillText(line, picture.width / 2, y);
    });
    return { id, value, color, px: wanted, picture, ...inside(picture, cx - picture.width / 2, cy - picture.height / 2) };
  }

  function commitText() {
    const t = text;
    if (t && textChanged()) {
      const value = t.value.trim();
      if (!value) return deleteText();
      remember(false);
      const next = place(t.was?.id ?? nextId++, value, t.color, t.px, t.x, t.y);
      texts = t.was ? texts.map((x) => (x.id === next.id ? next : x)) : [...texts, next];
    }
    text = null;
  }

  /** Draws a text's picture in its element (the same pixels Done copies onto the photo). */
  function show(node: HTMLElement, picture: HTMLCanvasElement) {
    node.replaceChildren(picture);
    return { update: (next: HTMLCanvasElement) => void (next !== node.firstChild && node.replaceChildren(next)) };
  }

  // ── Crop: a frame with corner handles, applied with "Crop" ──
  let crop = $state<{ x: number; y: number; w: number; h: number } | null>(null);
  /** Moved, or given a shape: only then does Done cut (looking at the tool changes nothing). */
  let cropTouched = $state(false);
  let cropMoved = false;
  /** Width / height, or null for free. */
  let aspect = $state<number | null>(null);
  const ASPECTS: [string, number | null][] = [
    ["Free", null],
    ["1:1", 1],
    ["4:3", 4 / 3],
    ["3:4", 3 / 4],
    ["16:9", 16 / 9],
  ];

  function startCrop() {
    crop = { x: 0, y: 0, w: canvas!.width, h: canvas!.height };
    aspect = null;
    cropTouched = cropMoved = false;
  }

  function setAspect(a: number | null) {
    aspect = a;
    if (!crop) return;
    if (a) {
      fitAspect();
      cropTouched = true;
    } else if (!cropMoved) startCrop();
  }

  /** The largest frame of the chosen shape in the photo, around the middle of the current one. */
  function fitAspect() {
    if (!crop || !aspect) return;
    const W = canvas!.width;
    const H = canvas!.height;
    const w = Math.min(W, H * aspect);
    const h = w / aspect;
    crop = {
      x: Math.max(0, Math.min(W - w, crop.x + (crop.w - w) / 2)),
      y: Math.max(0, Math.min(H - h, crop.y + (crop.h - h) / 2)),
      w,
      h,
    };
  }

  let drag: { kind: "move" | "nw" | "ne" | "sw" | "se"; start: { x: number; y: number }; from: { x: number; y: number; w: number; h: number }; touched: boolean; moved: boolean } | null = null;

  function cropStart(e: PointerEvent, kind: "move" | "nw" | "ne" | "sw" | "se") {
    if (!crop || e.button) return;
    e.preventDefault();
    e.stopPropagation();
    stage!.setPointerCapture(e.pointerId);
    drag = { kind, start: at(e), from: { ...crop }, touched: cropTouched, moved: cropMoved };
  }

  function cropMove(e: PointerEvent) {
    if (!drag || !crop || !e.isPrimary) return;
    const p = at(e);
    const dx = p.x - drag.start.x;
    const dy = p.y - drag.start.y;
    const W = canvas!.width;
    const H = canvas!.height;
    const f = drag.from;
    if (Math.hypot(dx, dy) * (view.width / W) > 2) cropTouched = cropMoved = true;
    const min = Math.max(W, H) * 0.05;
    if (drag.kind === "move") {
      crop = {
        ...f,
        x: Math.min(Math.max(0, f.x + dx), W - f.w),
        y: Math.min(Math.max(0, f.y + dy), H - f.h),
      };
      return;
    }
    // The corner opposite the dragged one stays put.
    const west = drag.kind === "nw" || drag.kind === "sw";
    const north = drag.kind === "nw" || drag.kind === "ne";
    const ax = west ? f.x + f.w : f.x;
    const ay = north ? f.y + f.h : f.y;
    let w = Math.max(min, west ? f.w - dx : f.w + dx);
    let h = Math.max(min, north ? f.h - dy : f.h + dy);
    w = Math.min(w, west ? ax : W - ax);
    h = Math.min(h, north ? ay : H - ay);
    if (aspect) {
      if (w / h > aspect) w = h * aspect;
      else h = w / aspect;
    }
    crop = { x: west ? ax - w : ax, y: north ? ay - h : ay, w, h };
  }

  function applyCrop() {
    if (!crop) return;
    const next = document.createElement("canvas");
    next.width = Math.max(1, Math.round(crop.w));
    next.height = Math.max(1, Math.round(crop.h));
    next.getContext("2d")!.drawImage(canvas!, crop.x, crop.y, crop.w, crop.h, 0, 0, next.width, next.height);
    const whole = next.width === canvas!.width && next.height === canvas!.height;
    const kept = $state.snapshot(crop);
    crop = null;
    tool = null;
    if (whole) return void (wholePhoto(), measure());
    replace(next, (t, x, y) => {
      const gone = t.x >= kept.x + kept.w || t.y >= kept.y + kept.h || t.x + t.picture.width <= kept.x || t.y + t.picture.height <= kept.y;
      return gone ? null : { x: x - kept.x, y: y - kept.y };
    });
  }

  /** The crop frame on screen (CSS pixels within the stage). */
  const frame = $derived.by(() => {
    if (!crop || !canvas || !view.width) return null;
    const k = view.width / canvas.width;
    return { left: view.left + crop.x * k, top: view.top + crop.y * k, width: crop.w * k, height: crop.h * k };
  });

  function done() {
    commitText();
    if (crop && cropTouched) applyCrop();
    busy = true;
    let whole = canvas!;
    if (texts.length) {
      whole = copyOf(whole);
      const g = whole.getContext("2d")!;
      for (const t of texts) g.drawImage(t.picture, t.x, t.y);
    }
    whole.toBlob(
      (blob) => {
        busy = false;
        if (blob) onDone(blob);
        else error = tr("Couldn't save the edited photo");
      },
      "image/jpeg",
      0.92,
    );
  }
</script>

<div class="editor" role="dialog" aria-modal="true" aria-label={tr("Edit photo")} use:focusTrap transition:fade={{ duration: calm(150) }}>
  <header>
    <button class="icon" onclick={() => void cancel()} aria-label={tr("Cancel")} title={tr("Cancel")}><X size={24} /></button>
    <strong>{tr("Edit photo")}</strong>
    <button class="icon" onclick={undo} disabled={!canUndo && !textChanged()} aria-label={tr("Undo")} title={tr("Undo")}><Undo2 size={22} /></button>
    <button class="done" onclick={done} disabled={!ready || busy}><Check size={18} />{tr("Done")}</button>
  </header>

  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="stage"
    class:movable={over !== null}
    data-keeps-edge
    bind:this={stage}
    onpointerdowncapture={fingerDown}
    onpointermovecapture={fingerMove}
    onpointerupcapture={fingerUp}
    onpointercancelcapture={fingerUp}
    onpointerdown={pointerDown}
    onpointermove={pointerMove}
    onpointerup={pointerUp}
    onpointercancel={pointerUp}
    onmousedown={(e) => !onField(e) && e.preventDefault()}
  >
    <canvas
      bind:this={canvas}
      class:hidden={!ready}
      class:paint={tool === "draw" || tool === "blur" || tool === "text"}
    ></canvas>
    {#each texts as t (t.id)}
      {@const k = view.width / photo.w}
      <span
        class="placed"
        class:outlined={tool === "text"}
        class:editing={text?.was?.id === t.id}
        role="img"
        aria-label={t.value}
        style:left="{view.left + t.x * k}px"
        style:top="{view.top + t.y * k}px"
        style:width="{t.picture.width * k}px"
        style:height="{t.picture.height * k}px"
        use:show={t.picture}
      ></span>
    {/each}
    {#if !ready && !error}<span class="loading">{tr("Loading…")}</span>{/if}
    {#if error}<p class="error">{error}</p>{/if}

    {#if frame}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="frame" style:left="{frame.left}px" style:top="{frame.top}px" style:width="{frame.width}px" style:height="{frame.height}px" onpointerdown={(e) => cropStart(e, "move")}>
        {#each ["nw", "ne", "sw", "se"] as const as corner (corner)}
          <span class="handle {corner}" onpointerdown={(e) => cropStart(e, corner)}></span>
        {/each}
      </div>
    {/if}

    {#if text && field}
      <input
        class="text-entry"
        bind:this={textInput}
        bind:value={text.value}
        style:left="{field.left}px"
        style:top="{field.top}px"
        style:width="{field.width}px"
        style:font-size="{field.font}px"
        style:color={text.color}
        placeholder={tr("Type something")}
        enterkeyhint="done"
        onkeydown={(e) => e.key === "Enter" && !e.isComposing && (e.preventDefault(), commitText())}
      />
    {/if}
  </div>

  <footer>
    {#if tool === "crop"}
      <div class="options">
        {#each ASPECTS as [label, a] (label)}
          <button class="chip" class:on={aspect === a} onclick={() => setAspect(a)}>{label === "Free" ? tr("Free") : label}</button>
        {/each}
        <button class="chip apply" onclick={applyCrop}><Crop size={16} />{tr("Crop")}</button>
      </div>
    {:else if tool === "draw" || tool === "text" || tool === "blur"}
      <div class="options">
        {#if tool !== "blur"}
          <div class="swatches">
            {#each COLORS as [c, name] (c)}
              <!-- Without taking the focus: the keyboard stays open while writing. -->
              <button class="swatch" class:on={(text?.color ?? color) === c} onpointerdown={(e) => e.preventDefault()} onmousedown={(e) => e.preventDefault()} onclick={() => pickColor(c)} aria-label={name} title={name} aria-pressed={(text?.color ?? color) === c}><span style:background={c}></span></button>
            {/each}
          </div>
        {/if}
        <input class="size" type="range" min="3" max="24" value={text ? text.px / step : size} oninput={(e) => pickSize(e.currentTarget.valueAsNumber)} aria-label={tr("Size")} />
        {#if text?.was}
          <button class="icon" onpointerdown={(e) => e.preventDefault()} onmousedown={(e) => e.preventDefault()} onclick={deleteText} aria-label={tr("Delete this text")} title={tr("Delete this text")}><Trash2 size={20} /></button>
        {/if}
      </div>
      <!-- (Not while typing: a phone's keyboard leaves little room.) -->
      {#if !text}
        <p class="hint">
          {tool === "draw" ? tr("Draw with your finger or the mouse") : tool === "text" ? (texts.length ? tr("Drag a text to move it, tap it to change it") : tr("Tap where the text goes")) : tr("Paint over what to hide")}
        </p>
      {/if}
    {/if}
    <div class="tools">
      <button class:on={tool === "crop"} onclick={() => choose("crop")}><Crop size={22} /><small>{tr("Crop")}</small></button>
      <button onclick={rotate} disabled={!ready}><RotateCw size={22} /><small>{tr("Rotate")}</small></button>
      <button class:on={tool === "draw"} onclick={() => choose("draw")}><Brush size={22} /><small>{tr("Draw")}</small></button>
      <button class:on={tool === "text"} onclick={() => choose("text")}><Type size={22} /><small>{tr("Text")}</small></button>
      <button class:on={tool === "blur"} onclick={() => choose("blur")}><ScanFace size={22} /><small>{tr("Blur")}</small></button>
    </div>
  </footer>
</div>

<style>
  .editor {
    position: fixed;
    inset: 0;
    z-index: 80;
    display: flex;
    flex-direction: column;
    background: #000;
    color: #fff;
  }
  /* Black under the phone's bars too. */
  :global(html.edges) .editor {
    box-shadow:
      0 calc(-1 * var(--edge-top)) #000,
      0 var(--edge-bottom) #000;
  }
  header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px calc(12px + var(--window-controls)) 10px 12px;
  }
  header strong {
    flex: 1;
  }
  .icon {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border: 0;
    border-radius: 50%;
    background: rgb(255 255 255 / 0.1);
    color: #fff;
    cursor: pointer;
  }
  .icon:disabled {
    opacity: 0.35;
  }
  .done {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 9px 16px;
    border: 0;
    border-radius: 20px;
    background: var(--accent);
    color: #fff;
    font-weight: 600;
    cursor: pointer;
  }
  .done:disabled {
    opacity: 0.5;
  }
  .stage {
    position: relative;
    flex: 1;
    min-height: 0;
    padding: 8px;
    /* clip: focusing the text field can't scroll it (hidden can). */
    overflow: hidden;
    overflow: clip;
    touch-action: none;
  }
  /* Sized by the script to fit the stage (CSS max sizes don't shrink a canvas reliably). */
  canvas {
    position: absolute;
    touch-action: none;
  }
  canvas.hidden {
    visibility: hidden;
  }
  canvas.paint {
    cursor: crosshair;
  }
  .movable canvas {
    cursor: move;
  }
  /* The stage follows the finger, whatever it's on. */
  .placed {
    position: absolute;
    pointer-events: none;
  }
  .placed :global(canvas) {
    display: block;
    width: 100%;
    height: 100%;
  }
  .placed.outlined {
    outline: 1px dashed rgb(255 255 255 / 0.6);
    outline-offset: 2px;
    border-radius: 4px;
  }
  .placed.editing {
    visibility: hidden;
  }
  .loading,
  .error {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    margin: 0;
    color: rgb(255 255 255 / 0.7);
  }
  .frame {
    position: absolute;
    box-shadow: 0 0 0 9999px rgb(0 0 0 / 0.55);
    border: 2px solid #fff;
    cursor: move;
    touch-action: none;
  }
  .handle {
    position: absolute;
    width: 26px;
    height: 26px;
    border: 4px solid #fff;
    touch-action: none;
  }
  .handle.nw {
    left: -6px;
    top: -6px;
    border-right: 0;
    border-bottom: 0;
    cursor: nwse-resize;
  }
  .handle.ne {
    right: -6px;
    top: -6px;
    border-left: 0;
    border-bottom: 0;
    cursor: nesw-resize;
  }
  .handle.sw {
    left: -6px;
    bottom: -6px;
    border-right: 0;
    border-top: 0;
    cursor: nesw-resize;
  }
  .handle.se {
    right: -6px;
    bottom: -6px;
    border-left: 0;
    border-top: 0;
    cursor: nwse-resize;
  }
  .text-entry {
    position: absolute;
    transform: translate(-50%, -50%);
    padding: 6px 10px;
    border: 1px dashed rgb(255 255 255 / 0.7);
    border-radius: 8px;
    background: rgb(0 0 0 / 0.45);
    font-family: Inter, system-ui, sans-serif;
    font-weight: 700;
    line-height: 1.3;
    text-align: center;
    outline: none;
  }
  footer {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 8px 12px 14px;
  }
  .options {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 8px;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    border: 1px solid rgb(255 255 255 / 0.25);
    border-radius: 16px;
    background: transparent;
    color: #fff;
    cursor: pointer;
  }
  .chip.on {
    background: #fff;
    color: #000;
  }
  .chip.apply {
    background: var(--accent);
    border-color: transparent;
    font-weight: 600;
  }
  .swatches {
    display: flex;
  }
  /* 26 px dots in finger-sized buttons. */
  .swatch {
    display: grid;
    width: 40px;
    height: 40px;
    place-items: center;
    padding: 0;
    border: none;
    background: none;
    cursor: pointer;
  }
  .swatch span {
    width: 26px;
    height: 26px;
    border-radius: 50%;
    border: 2px solid rgb(255 255 255 / 0.4);
  }
  .swatch.on span {
    border-color: #fff;
    box-shadow: 0 0 0 2px var(--accent-a);
  }
  .size {
    width: 120px;
    height: 40px;
  }
  .hint {
    margin: 0;
    text-align: center;
    font-size: 0.8rem;
    color: rgb(255 255 255 / 0.6);
  }
  .tools {
    display: flex;
    justify-content: space-around;
  }
  .tools button {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    min-width: 56px;
    padding: 6px;
    border: 0;
    border-radius: 12px;
    background: transparent;
    color: rgb(255 255 255 / 0.85);
    cursor: pointer;
  }
  .tools button.on {
    background: rgb(255 255 255 / 0.12);
    color: #fff;
  }
  .tools button:disabled {
    opacity: 0.4;
  }
  .tools small {
    font-size: 0.72rem;
  }
</style>
