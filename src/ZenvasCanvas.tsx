import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent, ReactNode, WheelEvent as ReactWheelEvent } from "react";

type Point = { x: number; y: number; pressure?: number; tiltX?: number; tiltY?: number };
type Tool = "select" | "rectangle" | "diamond" | "ellipse" | "arrow" | "line" | "draw" | "text" | "erase" | "pan";
type ShapeKind = "rectangle" | "diamond" | "ellipse" | "line" | "arrow";
type PenStyle = "pen" | "marker" | "fountain" | "highlighter";
type ElementBase = { id: string; stroke: string; strokeWidth: number; fill?: string; roughness?: number; penStyle?: PenStyle; rotation?: number; groupId?: string };
type PathElement = ElementBase & { type: "freehand"; points: Point[] };
type ShapeElement = ElementBase & { type: ShapeKind; x: number; y: number; width: number; height: number; curve?: Point; label?: string; labelFontSize?: number; labelFontFamily?: string };
type TextElement = ElementBase & { type: "text"; x: number; y: number; text: string; fontSize: number; fontFamily?: string };
type StickyElement = ElementBase & { type: "sticky"; x: number; y: number; width: number; height: number; text: string };
type ImageElement = ElementBase & { type: "image"; x: number; y: number; width: number; height: number; src: string; name: string };
type MediaElement = ElementBase & { type: "media"; x: number; y: number; width: number; height: number; src: string; name: string; mediaKind: "audio" | "video" };
type TableElement = ElementBase & { type: "table"; x: number; y: number; width: number; height: number; cells: string[][] };
type FormElement = ElementBase & { type: "form"; x: number; y: number; width: number; height: number; label: string; checked: boolean };
type EmbedElement = ElementBase & { type: "embed"; x: number; y: number; width: number; height: number; url: string; title: string };
type CanvasElement = PathElement | ShapeElement | TextElement | StickyElement | ImageElement | MediaElement | TableElement | FormElement | EmbedElement;
type LibraryItem = { id: string; name: string; elements: CanvasElement[] };
type PdfExportBridge = { exportPagePdf: (html: string, suggestedName: string, landscape: boolean) => Promise<boolean> };
type Camera = { x: number; y: number; zoom: number; rotation?: number };
type BoardPage = { id: string; name: string; elements: CanvasElement[]; camera: Camera };
type BoardDocument = { id: string; name: string; pages: BoardPage[]; activePageId: string; libraries: LibraryItem[] };
type TextDraft = { point: Point; screenX: number; screenY: number; editingId?: string; editingShapeId?: string; fontFamily: string };
type ResizeHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
type Gesture = {
  kind: "draw" | "shape" | "move" | "pan" | "resize" | "erase" | "marquee" | "lasso" | "rotate" | "curve";
  pointerId: number;
  start: Point;
  startScreen: Point;
  before?: CanvasElement[];
  ids?: string[];
  originalBounds?: ReturnType<typeof bounds>;
  handle?: ResizeHandle;
  pivot?: Point;
  startAngle?: number;
  additive?: boolean;
};
const RESIZE_HANDLES: { id: ResizeHandle; x: number; y: number; cursor: string }[] = [
  { id: "nw", x: 0, y: 0, cursor: "nwse-resize" },
  { id: "n", x: 0.5, y: 0, cursor: "ns-resize" },
  { id: "ne", x: 1, y: 0, cursor: "nesw-resize" },
  { id: "e", x: 1, y: 0.5, cursor: "ew-resize" },
  { id: "se", x: 1, y: 1, cursor: "nwse-resize" },
  { id: "s", x: 0.5, y: 1, cursor: "ns-resize" },
  { id: "sw", x: 0, y: 1, cursor: "nesw-resize" },
  { id: "w", x: 0, y: 0.5, cursor: "ew-resize" },
];

const DATABASE = "teachit-native-canvas";
const STORE = "documents";
const DOCUMENT_KEY = "main";
const COLORS = [
  { color: "#252525", label: "Charcoal" },
  { color: "#6f59d9", label: "Violet" },
  { color: "#2387a5", label: "Teal" },
  { color: "#d65050", label: "Red" },
  { color: "#2b9666", label: "Green" },
  { color: "#ff7a00", label: "Bright orange" },
  { color: "#ffd60a", label: "Bright yellow" },
  { color: "#ff3d9a", label: "Bright pink" },
  { color: "#00d9ff", label: "Electric cyan" },
  { color: "#b7ff00", label: "Lime" },
];
const FILLS = ["transparent", "#fff1b8", "#d8f5e7", "#e7e0ff", "#ffe0e0"];
const STROKE_WIDTHS = [2, 3.5, 5.5];
const HANDWRITTEN_FONT = '"Chalkboard SE", "Comic Sans MS", cursive';
const CLEAN_FONT = "Chalkboard SE, Comic Sans MS, cursive";
const PEN_STYLES: { id: PenStyle; label: string }[] = [
  { id: "pen", label: "Pen" },
  { id: "marker", label: "Marker" },
  { id: "fountain", label: "Fountain" },
  { id: "highlighter", label: "Highlighter" },
];
const TOOLS: { id: Tool; label: string; shortcut: string }[] = [
  { id: "select", label: "Select", shortcut: "V" },
  { id: "rectangle", label: "Rectangle", shortcut: "R" },
  { id: "diamond", label: "Diamond", shortcut: "D" },
  { id: "ellipse", label: "Ellipse", shortcut: "O" },
  { id: "arrow", label: "Arrow", shortcut: "A" },
  { id: "line", label: "Line", shortcut: "L" },
  { id: "draw", label: "Draw", shortcut: "P" },
  { id: "text", label: "Text", shortcut: "T" },
  { id: "erase", label: "Eraser", shortcut: "E" },
  { id: "pan", label: "Hand", shortcut: "H" },
];

let databasePromise: Promise<IDBDatabase> | undefined;

function openDatabase() {
  if (databasePromise) return databasePromise;
  const opening = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 2);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => {
        request.result.close();
        if (databasePromise === opening) databasePromise = undefined;
      };
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  });
  databasePromise = opening;
  void opening.catch(() => {
    // Let a later save retry after a transient IndexedDB startup failure.
    if (databasePromise === opening) databasePromise = undefined;
  });
  return opening;
}

async function loadDocument(): Promise<BoardDocument | ( { elements: CanvasElement[]; camera: Camera; libraries?: LibraryItem[] } ) | undefined> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).get(DOCUMENT_KEY);
    request.onsuccess = () => resolve(request.result as { elements: CanvasElement[]; camera: Camera } | undefined);
    request.onerror = () => reject(request.error);
  });
}

async function saveDocument(value: BoardDocument) {
  const db = await openDatabase();
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE, "readwrite");
    transaction.objectStore(STORE).put(value, DOCUMENT_KEY);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
}

function randomId() {
  return globalThis.crypto?.randomUUID?.() ?? `item-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function randomFor(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function seedFromId(id: string) {
  let seed = 2166136261;
  for (let index = 0; index < id.length; index += 1) {
    seed = Math.imul(seed ^ id.charCodeAt(index), 16777619);
  }
  return seed >>> 0;
}

function curveThrough(points: Point[], close = false) {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y} l 0.1 0`;
  if (points.length === 2) {
    return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}${close ? " Z" : ""}`;
  }
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let index = 1; index < points.length - 1; index += 1) {
    const current = points[index];
    const next = points[index + 1];
    const middle = { x: (current.x + next.x) / 2, y: (current.y + next.y) / 2 };
    path += ` Q ${current.x} ${current.y} ${middle.x} ${middle.y}`;
  }
  const last = points[points.length - 1];
  path += ` T ${last.x} ${last.y}${close ? " Z" : ""}`;
  return path;
}

function roughSegment(start: Point, end: Point, seed: number, amplitude = 0.9) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const distance = Math.hypot(dx, dy);
  const steps = Math.max(2, Math.ceil(distance / 10));
  const normal = distance ? { x: -dy / distance, y: dx / distance } : { x: 0, y: 1 };
  const random = randomFor(seed);
  const points = [start];
  for (let index = 1; index < steps; index += 1) {
    const amount = index / steps;
    const fade = Math.sin(Math.PI * amount);
    const offset = (random() * 2 - 1) * amplitude * fade;
    points.push({
      x: start.x + dx * amount + normal.x * offset,
      y: start.y + dy * amount + normal.y * offset,
    });
  }
  points.push(end);
  return points;
}

function roughPolyline(points: Point[], seed: number, close = false, amplitude = 0.9) {
  if (points.length < 2) return curveThrough(points, close);
  const result: Point[] = [];
  for (let index = 0; index < points.length - 1; index += 1) {
    const segment = roughSegment(points[index], points[index + 1], seed + index * 991, amplitude);
    result.push(...(index === 0 ? segment : segment.slice(1)));
  }
  if (close) {
    const segment = roughSegment(points[points.length - 1], points[0], seed + 8761, amplitude);
    result.push(...segment.slice(1, -1));
  }
  return curveThrough(result, close);
}

function elementPath(element: PathElement | ShapeElement, secondary = false) {
  const seed = seedFromId(element.id);
  const offset = secondary ? 1.25 : 0;
  const roughness = element.roughness ?? 1;
  if (element.type === "freehand") {
    const points = element.points.map((point, index) => ({
      x: point.x + offset * Math.sin(seed + index * 1.71),
      y: point.y + offset * Math.cos(seed + index * 1.37),
    }));
    return curveThrough(points);
  }
  if (element.type === "rectangle" || element.type === "diamond") {
    const { x, y, width, height } = element;
    const points = element.type === "diamond"
      ? [
        { x: x + width / 2, y },
        { x: x + width, y: y + height / 2 },
        { x: x + width / 2, y: y + height },
        { x, y: y + height / 2 },
      ]
      : [
        { x, y },
        { x: x + width, y },
        { x: x + width, y: y + height },
        { x, y: y + height },
      ];
    return roughPolyline(points, seed + (secondary ? 53 : 0), true, (secondary ? 1.45 : 0.75) * roughness);
  }
  if (element.type === "ellipse") {
    const { x, y, width, height } = element;
    const random = randomFor(seed + (secondary ? 93 : 0));
    const points = Array.from({ length: 56 }, (_, index) => {
      const angle = (index / 56) * Math.PI * 2;
      const jitter = (random() - 0.5) * (secondary ? 2.8 : 1.6) * roughness;
      return {
        x: x + width / 2 + Math.cos(angle) * (width / 2 + jitter),
        y: y + height / 2 + Math.sin(angle) * (height / 2 + jitter),
      };
    });
    return curveThrough(points, true);
  }
  const { x, y, width, height } = element;
  const start = { x, y };
  const end = { x: x + width, y: y + height };
  const points = element.type === "arrow" && element.curve
    ? Array.from({ length: 25 }, (_, index) => {
      const t = index / 24;
      const oneMinus = 1 - t;
      return {
        x: oneMinus * oneMinus * start.x + 2 * oneMinus * t * element.curve!.x + t * t * end.x,
        y: oneMinus * oneMinus * start.y + 2 * oneMinus * t * element.curve!.y + t * t * end.y,
      };
    })
    : [start, end];
  const main = roughPolyline(points, seed + (secondary ? 53 : 0), false, (secondary ? 1.45 : 0.65) * roughness);
  if (element.type !== "arrow") return main;
  const angle = Math.atan2(end.y - (element.curve?.y ?? start.y), end.x - (element.curve?.x ?? start.x));
  const size = Math.min(17, Math.max(8, Math.hypot(width, height) * 0.22));
  const left = { x: end.x - size * Math.cos(angle - Math.PI / 6), y: end.y - size * Math.sin(angle - Math.PI / 6) };
  const right = { x: end.x - size * Math.cos(angle + Math.PI / 6), y: end.y - size * Math.sin(angle + Math.PI / 6) };
  return `${main} ${roughPolyline([left, end, right], seed + 7821 + (secondary ? 59 : 0), false, (secondary ? 1.45 : 0.65) * roughness)}`;
}

function bounds(element: CanvasElement) {
  if (element.type === "text") {
    const lines = element.text.split("\n");
    return {
      x: element.x,
      y: element.y,
      width: Math.max(24, ...lines.map((line) => line.length * element.fontSize * 0.61)),
      height: Math.max(1, lines.length) * element.fontSize * 1.2,
    };
  }
  if (element.type === "freehand") {
    const xs = element.points.map((point) => point.x);
    const ys = element.points.map((point) => point.y);
    return {
      x: Math.min(...xs),
      y: Math.min(...ys),
      width: Math.max(1, Math.max(...xs) - Math.min(...xs)),
      height: Math.max(1, Math.max(...ys) - Math.min(...ys)),
    };
  }
  if (element.type === "sticky" || element.type === "image" || element.type === "media" || element.type === "table" || element.type === "form" || element.type === "embed") {
    return { x: element.x, y: element.y, width: Math.max(1, element.width), height: Math.max(1, element.height) };
  }
  const raw = {
    x: Math.min(element.x, element.x + element.width),
    y: Math.min(element.y, element.y + element.height),
    width: Math.max(1, Math.abs(element.width)),
    height: Math.max(1, Math.abs(element.height)),
  };
  if (element.type === "arrow" && element.curve) {
    const left = Math.min(raw.x, element.curve.x);
    const top = Math.min(raw.y, element.curve.y);
    const right = Math.max(raw.x + raw.width, element.curve.x);
    const bottom = Math.max(raw.y + raw.height, element.curve.y);
    raw.x = left; raw.y = top; raw.width = right - left; raw.height = bottom - top;
  }
  return raw;
}

function combinedBounds(elements: CanvasElement[]) {
  if (elements.length === 0) return null;
  const boxes = elements.map((element) => {
    const box = bounds(element);
    if (!element.rotation) return box;
    const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const corners = [
      { x: box.x, y: box.y }, { x: box.x + box.width, y: box.y },
      { x: box.x + box.width, y: box.y + box.height }, { x: box.x, y: box.y + box.height },
    ].map((point) => rotatePoint(point, center, element.rotation! * Math.PI / 180));
    const xs = corners.map((point) => point.x); const ys = corners.map((point) => point.y);
    return { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
  });
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function getPdfBridge() {
  return (window as Window & { teachItDesktop?: PdfExportBridge }).teachItDesktop;
}

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\"/g, "&quot;").replace(/'/g, "&#39;");
}

function translate(element: CanvasElement, dx: number, dy: number): CanvasElement {
  if (element.type === "freehand") {
    return { ...element, points: element.points.map((point) => ({ x: point.x + dx, y: point.y + dy })) };
  }
  if (element.type === "arrow" && element.curve) return { ...element, x: element.x + dx, y: element.y + dy, curve: { x: element.curve.x + dx, y: element.curve.y + dy } };
  return { ...element, x: element.x + dx, y: element.y + dy };
}

function rotatePoint(point: Point, pivot: Point, angle: number): Point {
  const dx = point.x - pivot.x; const dy = point.y - pivot.y;
  return { x: pivot.x + dx * Math.cos(angle) - dy * Math.sin(angle), y: pivot.y + dx * Math.sin(angle) + dy * Math.cos(angle) };
}

function rotateElementAround(element: CanvasElement, pivot: Point, angle: number): CanvasElement {
  if (element.type === "freehand") return { ...element, points: element.points.map((point) => rotatePoint(point, pivot, angle)) };
  if (element.type === "text") return { ...element, ...rotatePoint({ x: element.x, y: element.y }, pivot, angle), rotation: (element.rotation ?? 0) + angle * 180 / Math.PI };
  const center = { x: element.x + element.width / 2, y: element.y + element.height / 2 };
  const rotatedCenter = rotatePoint(center, pivot, angle);
  return {
    ...element,
    x: rotatedCenter.x - element.width / 2,
    y: rotatedCenter.y - element.height / 2,
    rotation: (element.rotation ?? 0) + angle * 180 / Math.PI,
    ...(element.type === "arrow" && element.curve ? { curve: rotatePoint(element.curve, pivot, angle) } : {}),
  };
}

function resizeElement(element: CanvasElement, original: ReturnType<typeof bounds>, next: ReturnType<typeof bounds>) {
  const sx = next.width / Math.max(1, original.width);
  const sy = next.height / Math.max(1, original.height);
  const mapPoint = (point: Point) => ({
    x: next.x + (point.x - original.x) * sx,
    y: next.y + (point.y - original.y) * sy,
  });
  if (element.type === "freehand") return { ...element, points: element.points.map(mapPoint) };
  if (element.type === "text") {
    return {
      ...element,
      ...mapPoint({ x: element.x, y: element.y }),
      fontSize: Math.max(10, element.fontSize * Math.sqrt(Math.abs(sx * sy))),
    };
  }
  if (element.type === "sticky" || element.type === "image" || element.type === "media" || element.type === "table" || element.type === "form" || element.type === "embed") {
    const start = mapPoint({ x: element.x, y: element.y });
    return { ...element, x: start.x, y: start.y, width: Math.max(20, element.width * Math.abs(sx)), height: Math.max(20, element.height * Math.abs(sy)) };
  }
  const start = mapPoint({ x: element.x, y: element.y });
  const end = mapPoint({ x: element.x + element.width, y: element.y + element.height });
  return { ...element, x: start.x, y: start.y, width: end.x - start.x, height: end.y - start.y, ...(element.curve ? { curve: mapPoint(element.curve) } : {}) };
}

function boxesOverlap(a: ReturnType<typeof bounds>, b: ReturnType<typeof bounds>, padding = 0) {
  return a.x - padding <= b.x + b.width && a.x + a.width + padding >= b.x &&
    a.y - padding <= b.y + b.height && a.y + a.height + padding >= b.y;
}

function pointInPolygon(point: Point, polygon: Point[]) {
  let inside = false;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index, index += 1) {
    const currentPoint = polygon[index];
    const previousPoint = polygon[previous];
    const crosses = (currentPoint.y > point.y) !== (previousPoint.y > point.y) &&
      point.x < ((previousPoint.x - currentPoint.x) * (point.y - currentPoint.y)) / (previousPoint.y - currentPoint.y) + currentPoint.x;
    if (crosses) inside = !inside;
  }
  return inside;
}

function distanceToSegment(point: Point, start: Point, end: Point) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(point.x - start.x, point.y - start.y);
  const amount = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared));
  return Math.hypot(point.x - (start.x + amount * dx), point.y - (start.y + amount * dy));
}

function hitTest(element: CanvasElement, point: Point, radius: number) {
  if (element.rotation) {
    const box = bounds(element);
    const pivot = element.type === "text"
      ? { x: box.x + box.width / 2, y: box.y + box.height / 2 }
      : element.type === "freehand"
        ? { x: box.x + box.width / 2, y: box.y + box.height / 2 }
        : { x: element.x + element.width / 2, y: element.y + element.height / 2 };
    const local = rotatePoint(point, pivot, -(element.rotation * Math.PI / 180));
    return hitTest({ ...element, rotation: 0 }, local, radius);
  }
  const threshold = radius + element.strokeWidth / 2;
  if (element.type === "text") {
    const box = bounds(element);
    return point.x >= box.x - radius && point.x <= box.x + box.width + radius &&
      point.y >= box.y - radius && point.y <= box.y + box.height + radius;
  }
  if (element.type === "freehand") {
    return element.points.some((current, index) => index > 0 && distanceToSegment(point, element.points[index - 1], current) <= threshold);
  }
  if (element.type === "sticky" || element.type === "image" || element.type === "media" || element.type === "table" || element.type === "form" || element.type === "embed") {
    const box = bounds(element);
    return point.x >= box.x - radius && point.x <= box.x + box.width + radius && point.y >= box.y - radius && point.y <= box.y + box.height + radius;
  }
  if (element.type === "line" || element.type === "arrow") {
    const start = { x: element.x, y: element.y };
    const end = { x: element.x + element.width, y: element.y + element.height };
    const points = element.type === "arrow" && element.curve
      ? Array.from({ length: 25 }, (_, index) => {
        const t = index / 24; const oneMinus = 1 - t;
        return { x: oneMinus * oneMinus * start.x + 2 * oneMinus * t * element.curve!.x + t * t * end.x, y: oneMinus * oneMinus * start.y + 2 * oneMinus * t * element.curve!.y + t * t * end.y };
      }) : [start, end];
    if (points.some((current, index) => index > 0 && distanceToSegment(point, points[index - 1], current) <= threshold)) return true;
    if (element.type === "arrow") {
      const angle = Math.atan2(end.y - (element.curve?.y ?? start.y), end.x - (element.curve?.x ?? start.x));
      const size = Math.min(17, Math.max(8, Math.hypot(element.width, element.height) * 0.22));
      const left = { x: end.x - size * Math.cos(angle - Math.PI / 6), y: end.y - size * Math.sin(angle - Math.PI / 6) };
      const right = { x: end.x - size * Math.cos(angle + Math.PI / 6), y: end.y - size * Math.sin(angle + Math.PI / 6) };
      return distanceToSegment(point, left, end) <= threshold || distanceToSegment(point, end, right) <= threshold;
    }
    return false;
  }
  const box = bounds(element);
  if (element.fill && element.fill !== "transparent" &&
    point.x >= box.x && point.x <= box.x + box.width && point.y >= box.y && point.y <= box.y + box.height) return true;
  if (element.type === "rectangle" || element.type === "diamond") {
    const corners = [
      { x: box.x, y: box.y }, { x: box.x + box.width, y: box.y },
      { x: box.x + box.width, y: box.y + box.height }, { x: box.x, y: box.y + box.height },
    ];
    return corners.some((corner, index) => distanceToSegment(point, corner, corners[(index + 1) % corners.length]) <= threshold);
  }
  const rx = Math.max(1, box.width / 2);
  const ry = Math.max(1, box.height / 2);
  const normalized = Math.sqrt(((point.x - (box.x + rx)) / rx) ** 2 + ((point.y - (box.y + ry)) / ry) ** 2);
  return Math.abs(normalized - 1) * Math.min(rx, ry) <= threshold;
}

function resizedBounds(original: ReturnType<typeof bounds>, handle: ResizeHandle, point: Point) {
  let left = original.x;
  let right = original.x + original.width;
  let top = original.y;
  let bottom = original.y + original.height;
  if (handle.includes("w")) left = Math.min(point.x, right - 8);
  if (handle.includes("e")) right = Math.max(point.x, left + 8);
  if (handle.includes("n")) top = Math.min(point.y, bottom - 8);
  if (handle.includes("s")) bottom = Math.max(point.y, top + 8);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function ElementView({ element, erasing = false, darkMode = false, onToggleForm, onEditCell, onEditSticky }: {
  element: CanvasElement;
  erasing?: boolean;
  darkMode?: boolean;
  onToggleForm?: (id: string) => void;
  onEditCell?: (id: string, row: number, column: number, value: string) => void;
  onEditSticky?: (id: string, value: string) => void;
}) {
  const renderedStroke = darkMode && element.stroke.toLowerCase() === "#252525" ? "#f2f0eb" : element.stroke;
  const hitProps = {
    "data-canvas-id": element.id,
  };
  const hitStyle = { cursor: "move", pointerEvents: "all" as const };
  const penStyle = element.type === "freehand" ? element.penStyle ?? "pen" : "pen";
  const penOptions: Record<PenStyle, { width: number; opacity: number; linecap: "round" | "square" }> = {
    pen: { width: 1, opacity: 1, linecap: "round" },
    marker: { width: 2.4, opacity: 0.68, linecap: "round" },
    fountain: { width: 1.25, opacity: 1, linecap: "square" },
    highlighter: { width: 3.5, opacity: 0.27, linecap: "square" },
  };
  const pen = penOptions[penStyle];
  const stylusPoints = element.type === "freehand" ? element.points.filter((point) => point.pressure !== undefined) : [];
  const averagePressure = stylusPoints.length ? stylusPoints.reduce((sum, point) => sum + (point.pressure ?? 0.5), 0) / stylusPoints.length : 0.5;
  const averageTilt = stylusPoints.length ? stylusPoints.reduce((sum, point) => sum + Math.hypot(point.tiltX ?? 0, point.tiltY ?? 0), 0) / stylusPoints.length : 0;
  const stylusWidth = stylusPoints.length ? (0.45 + averagePressure * 1.1) * (1 + averageTilt / 180) : 1;
  const box = bounds(element);
  const centerX = "width" in element ? element.x + element.width / 2 : box.x + box.width / 2;
  const centerY = "height" in element ? element.y + element.height / 2 : box.y + box.height / 2;
  return (
    <g data-canvas-id={element.id} className={erasing ? "native-element-erasing" : undefined} opacity={erasing ? 0.5 : 1} transform={element.rotation ? `rotate(${element.rotation} ${centerX} ${centerY})` : undefined}>
      {element.type === "text" ? (
        <text
          {...hitProps}
          x={element.x}
          y={element.y + element.fontSize}
          fill={renderedStroke}
          fontSize={element.fontSize}
          fontFamily={element.fontFamily ?? CLEAN_FONT}
          style={hitStyle}
        >
          {element.text.split("\n").map((line, index) => (
            <tspan key={`${element.id}-${index}`} x={element.x} dy={index === 0 ? 0 : element.fontSize * 1.2}>{line || " "}</tspan>
          ))}
        </text>
      ) : element.type === "image" ? (
        <>
          <rect x={element.x} y={element.y} width={element.width} height={element.height} fill="transparent" stroke={renderedStroke} strokeWidth={1.5} style={hitStyle} />
          <image {...hitProps} href={element.src} x={element.x} y={element.y} width={element.width} height={element.height} preserveAspectRatio="xMidYMid meet" style={hitStyle} />
        </>
      ) : element.type === "media" ? (
        <foreignObject x={element.x} y={element.y} width={element.width} height={element.height}>
          {element.mediaKind === "video" ? <video className="canvas-media-video" src={element.src} controls preload="metadata" aria-label={element.name} onPointerDown={(event) => event.stopPropagation()} /> : <audio className="canvas-media-audio" src={element.src} controls preload="metadata" aria-label={element.name} onPointerDown={(event) => event.stopPropagation()} />}
        </foreignObject>
      ) : element.type === "sticky" ? (
        <foreignObject x={element.x} y={element.y} width={element.width} height={element.height}>
          <textarea className="canvas-sticky-note" aria-label="Sticky note" defaultValue={element.text} onPointerDown={(event) => event.stopPropagation()} onBlur={(event) => onEditSticky?.(element.id, event.currentTarget.value)} />
        </foreignObject>
      ) : element.type === "table" ? (
        <foreignObject x={element.x} y={element.y} width={element.width} height={element.height} style={{ pointerEvents: "auto" }}>
          <table className="canvas-table" onPointerDown={(event) => event.stopPropagation()}>
            <tbody>{element.cells.map((row, rowIndex) => <tr key={`${element.id}-row-${rowIndex}`}>
              {row.map((cell, columnIndex) => <td key={`${element.id}-${rowIndex}-${columnIndex}`}><input aria-label={`Table cell ${rowIndex + 1}, ${columnIndex + 1}`} defaultValue={cell} onBlur={(event) => onEditCell?.(element.id, rowIndex, columnIndex, event.currentTarget.value)} /></td>)}
            </tr>)}</tbody>
          </table>
        </foreignObject>
      ) : element.type === "form" ? (
        <foreignObject x={element.x} y={element.y} width={element.width} height={element.height}>
          <div className="canvas-form-item" onPointerDown={(event) => event.stopPropagation()}>
            <input type="checkbox" aria-label={element.label} checked={element.checked} onChange={() => onToggleForm?.(element.id)} />
            <span>{element.label}</span>
          </div>
        </foreignObject>
      ) : element.type === "embed" ? (
        <foreignObject x={element.x} y={element.y} width={element.width} height={element.height}>
          <div className="canvas-embed-card" onPointerDown={(event) => event.stopPropagation()}>
            <strong>{element.title}</strong>
            <iframe title={element.title} src={element.url} sandbox="allow-scripts allow-forms allow-same-origin" referrerPolicy="no-referrer" />
          </div>
        </foreignObject>
      ) : (
        <>
          <path
            d={elementPath(element, true)}
            fill="none"
            stroke={renderedStroke}
            strokeWidth={element.strokeWidth * pen.width * stylusWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.24 * pen.opacity}
            pointerEvents="none"
          />
          <path
            d={elementPath(element)}
            fill={element.type === "rectangle" || element.type === "diamond" || element.type === "ellipse" ? (element.fill ?? "transparent") : "none"}
            stroke={renderedStroke}
            strokeWidth={element.strokeWidth * pen.width * stylusWidth}
            strokeLinecap={pen.linecap}
            strokeLinejoin="round"
            opacity={pen.opacity}
            style={hitStyle}
          />
        </>
      )}
      {(element.type === "rectangle" || element.type === "diamond" || element.type === "ellipse" || element.type === "line" || element.type === "arrow") && element.label && (
        <text
          {...hitProps}
          x={centerX}
          y={centerY - ((element.label.match(/\n/g)?.length ?? 0) * (element.labelFontSize ?? 18) * 0.6)}
          fill={renderedStroke}
          fontSize={element.labelFontSize ?? 18}
          fontFamily={element.labelFontFamily ?? CLEAN_FONT}
          textAnchor="middle"
          dominantBaseline="middle"
          style={{ cursor: "move", pointerEvents: "all" }}
        >
          {element.label.split("\n").map((line, index) => (
            <tspan key={`${element.id}-label-${index}`} x={centerX} dy={index === 0 ? 0 : (element.labelFontSize ?? 18) * 1.2}>{line || " "}</tspan>
          ))}
        </text>
      )}
    </g>
  );
}

function ToolbarButton({ active, disabled, label, shortcut, onClick, children }: {
  active?: boolean;
  disabled?: boolean;
  label: string;
  shortcut?: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={`native-tool${active ? " is-active" : ""}`}
      disabled={disabled}
      aria-label={`${label}${shortcut ? ` (${shortcut})` : ""}`}
      aria-pressed={active ?? false}
      title={`${label}${shortcut ? ` · ${shortcut}` : ""}`}
      onClick={onClick}
    >
      {children}
      {shortcut && <kbd aria-hidden="true">{shortcut}</kbd>}
    </button>
  );
}

export function ZenvasCanvas({ actions, darkMode = false, pointerMode, onPointerModeChange }: { actions: React.ReactNode; darkMode?: boolean; pointerMode: boolean; onPointerModeChange: (enabled: boolean) => void }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const elementsRef = useRef<CanvasElement[]>([]);
  const undoRef = useRef<CanvasElement[][]>([]);
  const redoRef = useRef<CanvasElement[][]>([]);
  const gestureRef = useRef<Gesture | null>(null);
  const lastCanvasClickRef = useRef<{ hitId: string | null; point: Point; time: number } | null>(null);
  const lastPointerMoveAtRef = useRef(0);
  const [elements, setElements] = useState<CanvasElement[]>([]);
  const [libraries, setLibraries] = useState<LibraryItem[]>([]);
  const [boardId, setBoardId] = useState<string>(() => randomId());
  const [boardName, setBoardName] = useState("My board");
  const [pages, setPages] = useState<BoardPage[]>([]);
  const pagesRef = useRef<BoardPage[]>([]);
  const [activePageId, setActivePageId] = useState("");
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [minimapOpen, setMinimapOpen] = useState(true);
  const [tool, setTool] = useState<Tool>("select");
  const [keepToolActive, setKeepToolActive] = useState(false);
  const [stroke, setStroke] = useState(COLORS[0].color);
  const [strokeWidth, setStrokeWidth] = useState(STROKE_WIDTHS[0]);
  const [fill, setFill] = useState(FILLS[0]);
  const [penStyle, setPenStyle] = useState<PenStyle>("pen");
  const [shapeStyle, setShapeStyle] = useState<"straight" | "sketch">("sketch");
  const [textFontFamily, setTextFontFamily] = useState(HANDWRITTEN_FONT);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [draft, setDraft] = useState<CanvasElement | null>(null);
  const draftRef = useRef<CanvasElement | null>(null);
  const [erasePreviewIds, setErasePreviewIds] = useState<string[]>([]);
  const [marquee, setMarquee] = useState<ReturnType<typeof bounds> | null>(null);
  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, zoom: 1 });
  const [loaded, setLoaded] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [textDraft, setTextDraft] = useState<TextDraft | null>(null);
  const [textValue, setTextValue] = useState("");
  const textDraftRef = useRef<TextDraft | null>(null);
  const textValueRef = useRef("");
  const [spaceDown, setSpaceDown] = useState(false);
  const [saveNotice, setSaveNotice] = useState("");
  const [exportingPdf, setExportingPdf] = useState(false);
  const [propertiesOpen, setPropertiesOpen] = useState(false);
  const [rulerVisible, setRulerVisible] = useState(false);
  const [smartConnector, setSmartConnector] = useState(false);
  const [lassoMode, setLassoMode] = useState(false);
  const [lassoPoints, setLassoPoints] = useState<Point[]>([]);
  const imageInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    void loadDocument().then((document) => {
      if (!active) return;
      const legacy = document && "elements" in document ? document : undefined;
      const board = document && "pages" in document ? document as BoardDocument : undefined;
      const restoredElements = board?.pages?.find((page) => page.id === board.activePageId)?.elements ?? legacy?.elements ?? [];
      const firstPage: BoardPage = { id: randomId(), name: "Page 1", elements: restoredElements, camera: board?.pages?.find((page) => page.id === board.activePageId)?.camera ?? legacy?.camera ?? { x: 0, y: 0, zoom: 1 } };
      const restoredPages = board?.pages?.length ? board.pages : [firstPage];
      const restoredActivePage = board?.pages?.some((page) => page.id === board.activePageId) ? board.activePageId : restoredPages[0].id;
      const activePage = restoredPages.find((page) => page.id === restoredActivePage) ?? restoredPages[0];
      pagesRef.current = restoredPages;
      setPages(restoredPages);
      setBoardId(board?.id ?? randomId());
      setBoardName(board?.name ?? "My board");
      setActivePageId(activePage.id);
      const restored = activePage.elements;
      elementsRef.current = restored;
      setElements(restored);
      setLibraries(board?.libraries ?? legacy?.libraries ?? []);
      setCamera(activePage.camera);
      setLoaded(true);
    }).catch((error) => {
      console.error("Could not load the Zenvas canvas.", error);
      if (active) setLoaded(true);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    const pageSnapshots = pages.map((page) => page.id === activePageId ? { ...page, elements, camera } : page);
    pagesRef.current = pageSnapshots;
    const timer = window.setTimeout(() => {
      void saveDocument({ id: boardId, name: boardName, pages: pageSnapshots, activePageId, libraries }).then(() => {
        setSaveNotice("Saved on this Mac");
        window.setTimeout(() => setSaveNotice(""), 1800);
      }).catch((error) => {
        console.error("Could not save the Zenvas canvas.", error);
        setSaveNotice("Couldn't save canvas");
      });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [elements, camera, libraries, loaded, pages, activePageId, boardId, boardName]);

  const jumpToObject = (element: CanvasElement) => {
    const box = bounds(element);
    const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const radians = (camera.rotation ?? 0) * Math.PI / 180;
    setCamera((current) => ({
      ...current,
      x: rect.width / 2 - (center.x * Math.cos(radians) - center.y * Math.sin(radians)) * current.zoom,
      y: rect.height / 2 - (center.x * Math.sin(radians) + center.y * Math.cos(radians)) * current.zoom,
    }));
    setSelectedIds([element.id]);
  };

  const setCurrentElements = useCallback((next: CanvasElement[]) => {
    elementsRef.current = next;
    setElements(next);
  }, []);

  const setCurrentDraft = useCallback((next: CanvasElement | null | ((current: CanvasElement | null) => CanvasElement | null)) => {
    setDraft((current) => {
      const resolved = typeof next === "function" ? next(current) : next;
      draftRef.current = resolved;
      return resolved;
    });
  }, []);

  const commit = useCallback((next: CanvasElement[], previous = elementsRef.current) => {
    undoRef.current = [...undoRef.current, previous].slice(-100);
    redoRef.current = [];
    setCanUndo(undoRef.current.length > 0);
    setCanRedo(false);
    setCurrentElements(next);
  }, [setCurrentElements]);

  const updateSelectedElements = useCallback((update: (element: CanvasElement) => CanvasElement) => {
    if (selectedIds.length === 0) return;
    const selected = new Set(selectedIds);
    const next = elementsRef.current.map((element) => selected.has(element.id) ? update(element) : element);
    commit(next);
  }, [commit, selectedIds]);

  const duplicateSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    const selected = new Set(selectedIds);
    const copies = elementsRef.current.filter((element) => selected.has(element.id)).map((element) => ({
      ...translate(element, 18, 18),
      id: randomId(),
    }));
    commit([...elementsRef.current, ...copies]);
    setSelectedIds(copies.map((element) => element.id));
  }, [commit, selectedIds]);

  const deleteSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    const selected = new Set(selectedIds);
    commit(elementsRef.current.filter((element) => !selected.has(element.id)));
    setSelectedIds([]);
  }, [commit, selectedIds]);

  const addCanvasObject = (create: (point: Point) => CanvasElement) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const point = toWorld({ clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 });
    const element = create(point);
    commit([...elementsRef.current, element]);
    setSelectedIds([element.id]);
    setTool("select");
    onPointerModeChange(false);
  };

  const addSticky = () => addCanvasObject((point): StickyElement => ({
    id: randomId(), type: "sticky", x: point.x, y: point.y, width: 220, height: 150,
    text: "New note\nDouble-click to edit", stroke: "#d8ad48", strokeWidth: 1.5, fill: "#fff1b8",
  }));

  const addTable = () => addCanvasObject((point): TableElement => ({
    id: randomId(), type: "table", x: point.x, y: point.y, width: 360, height: 150,
    cells: [["Heading", "Heading", "Heading"], ["Cell", "Cell", "Cell"], ["Cell", "Cell", "Cell"]],
    stroke, strokeWidth: 1,
  }));

  const addForm = () => addCanvasObject((point): FormElement => ({
    id: randomId(), type: "form", x: point.x, y: point.y, width: 250, height: 52,
    label: "New checklist item", checked: false, stroke, strokeWidth: 1,
  }));

  const addEmbed = () => {
    const entered = window.prompt("Paste a web address to embed");
    if (!entered?.trim()) return;
    let url: URL;
    try { url = new URL(entered.trim().includes("://") ? entered.trim() : `https://${entered.trim()}`); }
    catch { setSaveNotice("Enter a valid web address"); return; }
    if (!(["http:", "https:"].includes(url.protocol))) { setSaveNotice("Only web addresses can be embedded"); return; }
    addCanvasObject((point): EmbedElement => ({
      id: randomId(), type: "embed", x: point.x, y: point.y, width: 360, height: 240,
      url: url.href, title: url.hostname, stroke, strokeWidth: 1,
    }));
  };

  const addMediaFile = (file?: File) => {
    if (!file || !["image/", "audio/", "video/"].some((type) => file.type.startsWith(type))) return;
    if (file.size > 12 * 1024 * 1024) { setSaveNotice("Media must be smaller than 12 MB"); return; }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      if (file.type.startsWith("audio/") || file.type.startsWith("video/")) {
        const mediaKind = file.type.startsWith("audio/") ? "audio" : "video";
        addCanvasObject((point): MediaElement => ({
          id: randomId(), type: "media", x: point.x, y: point.y, width: mediaKind === "audio" ? 340 : 400, height: mediaKind === "audio" ? 76 : 240,
          src: reader.result as string, name: file.name, mediaKind, stroke, strokeWidth: 1,
        }));
        return;
      }
      const image = new Image();
      image.onload = () => {
        const scale = Math.min(1, 420 / image.width, 320 / image.height);
        addCanvasObject((point): ImageElement => ({
          id: randomId(), type: "image", x: point.x, y: point.y, width: Math.max(80, image.width * scale), height: Math.max(60, image.height * scale),
          src: reader.result as string, name: file.name, stroke, strokeWidth: 1,
        }));
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const arrangeCanvas = () => {
    const source = selectedIds.length ? elementsRef.current.filter((element) => selectedIds.includes(element.id)) : elementsRef.current;
    if (source.length < 2) { setSaveNotice("Select two or more objects to arrange"); return; }
    const ordered = [...source].sort((a, b) => bounds(a).y - bounds(b).y || bounds(a).x - bounds(b).x);
    const area = combinedBounds(ordered)!;
    const gap = 32;
    let y = area.y;
    const positions = new Map<string, Point>();
    for (const element of ordered) {
      const box = bounds(element);
      positions.set(element.id, { x: area.x + (area.width - box.width) / 2, y });
      y += box.height + gap;
    }
    const ids = new Set(positions.keys());
    const next = elementsRef.current.map((element) => {
      if (!ids.has(element.id)) return element;
      const position = positions.get(element.id)!;
      return translate(element, position.x - bounds(element).x, position.y - bounds(element).y);
    });
    commit(next);
    setSaveNotice(`Arranged ${ordered.length} objects`);
  };

  const validateDiagram = () => {
    const items = elementsRef.current.filter((element) => element.type !== "freehand" && element.type !== "text");
    let overlaps = 0;
    for (let index = 0; index < items.length; index += 1) {
      for (let next = index + 1; next < items.length; next += 1) {
        if (boxesOverlap(bounds(items[index]), bounds(items[next]), -8)) overlaps += 1;
      }
    }
    const arrows = items.filter((element) => element.type === "arrow");
    const message = overlaps ? `${overlaps} overlapping object pair${overlaps === 1 ? "" : "s"} found` : arrows.length ? `Diagram looks clear · ${arrows.length} connector${arrows.length === 1 ? "" : "s"}` : "Diagram looks clear · no overlaps found";
    setSaveNotice(message);
    window.setTimeout(() => setSaveNotice((current) => current === message ? "" : current), 3500);
  };

  const toggleForm = (id: string) => {
    const previous = elementsRef.current;
    commit(previous.map((element) => element.id === id && element.type === "form" ? { ...element, checked: !element.checked } : element), previous);
  };

  const editTableCell = (id: string, row: number, column: number, value: string) => {
    const previous = elementsRef.current;
    const next = previous.map((element) => {
      if (element.id !== id || element.type !== "table" || element.cells[row]?.[column] === value) return element;
      const cells = element.cells.map((cellsRow, rowIndex) => rowIndex === row ? cellsRow.map((cell, columnIndex) => columnIndex === column ? value : cell) : cellsRow);
      return { ...element, cells };
    });
    if (next.some((element, index) => element !== previous[index])) commit(next, previous);
  };

  const editSticky = (id: string, text: string) => {
    const previous = elementsRef.current;
    const next = previous.map((element) => element.id === id && element.type === "sticky" ? { ...element, text } : element);
    if (next.some((element, index) => element !== previous[index])) commit(next, previous);
  };

  const groupSelected = useCallback(() => {
    if (selectedIds.length < 2) return;
    const groupId = randomId();
    const selected = new Set(selectedIds);
    commit(elementsRef.current.map((element) => selected.has(element.id) ? { ...element, groupId } : element));
  }, [commit, selectedIds]);

  const ungroupSelected = useCallback(() => {
    const selected = new Set(selectedIds);
    const groups = new Set(elementsRef.current.filter((element) => selected.has(element.id)).flatMap((element) => element.groupId ? [element.groupId] : []));
    if (!groups.size) return;
    commit(elementsRef.current.map((element) => groups.has(element.groupId ?? "") ? { ...element, groupId: undefined } : element));
  }, [commit, selectedIds]);

  const chooseStroke = (color: string) => {
    setStroke(color);
    updateSelectedElements((element) => ({ ...element, stroke: color }));
  };

  const chooseStrokeWidth = (width: number) => {
    setStrokeWidth(width);
    updateSelectedElements((element) => ({ ...element, strokeWidth: width }));
  };

  const chooseFill = (color: string) => {
    setFill(color);
    if (!selectedIds.some((id) => elementsRef.current.some((element) => element.id === id && (element.type === "rectangle" || element.type === "diamond" || element.type === "ellipse")))) return;
    updateSelectedElements((element) => element.type === "rectangle" || element.type === "diamond" || element.type === "ellipse" ? { ...element, fill: color } : element);
  };

  const undo = useCallback(() => {
    const previous = undoRef.current.pop();
    if (!previous) return;
    redoRef.current.push(elementsRef.current);
    setCanUndo(undoRef.current.length > 0);
    setCanRedo(true);
    setCurrentElements(previous);
    setSelectedIds([]);
  }, [setCurrentElements]);

  const redo = useCallback(() => {
    const next = redoRef.current.pop();
    if (!next) return;
    undoRef.current.push(elementsRef.current);
    setCanUndo(true);
    setCanRedo(redoRef.current.length > 0);
    setCurrentElements(next);
    setSelectedIds([]);
  }, [setCurrentElements]);

  const toWorld = useCallback((event: { clientX: number; clientY: number }) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    const point = {
      x: 0,
      y: 0,
    };
    const radians = -(camera.rotation ?? 0) * Math.PI / 180;
    const dx = event.clientX - rect.left - camera.x;
    const dy = event.clientY - rect.top - camera.y;
    point.x = (dx * Math.cos(radians) - dy * Math.sin(radians)) / camera.zoom;
    point.y = (dx * Math.sin(radians) + dy * Math.cos(radians)) / camera.zoom;
    return point;
  }, [camera]);

  const snapToObjectEdge = (point: Point) => {
    let nearest = point;
    let nearestDistance = 24 / camera.zoom;
    for (const element of elementsRef.current) {
      if (element.type === "freehand" || element.type === "text" || element.type === "arrow" || element.type === "line") continue;
      const box = bounds(element);
      const candidates = [
        { x: Math.max(box.x, Math.min(box.x + box.width, point.x)), y: box.y },
        { x: Math.max(box.x, Math.min(box.x + box.width, point.x)), y: box.y + box.height },
        { x: box.x, y: Math.max(box.y, Math.min(box.y + box.height, point.y)) },
        { x: box.x + box.width, y: Math.max(box.y, Math.min(box.y + box.height, point.y)) },
      ];
      const candidate = candidates.reduce((best, current) => Math.hypot(point.x - current.x, point.y - current.y) < Math.hypot(point.x - best.x, point.y - best.y) ? current : best);
      const distance = Math.hypot(point.x - candidate.x, point.y - candidate.y);
      if (distance < nearestDistance) { nearest = candidate; nearestDistance = distance; }
    }
    return nearest;
  };

  const startText = (event: ReactPointerEvent<SVGSVGElement>, point: Point, editing?: TextElement, editingShape?: ShapeElement) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const value = editing?.text ?? editingShape?.label ?? "";
    textValueRef.current = value;
    setTextValue(value);
    const radians = (camera.rotation ?? 0) * Math.PI / 180;
    const screenX = editing || editingShape
      ? (point.x * Math.cos(radians) - point.y * Math.sin(radians)) * camera.zoom + camera.x
      : event.clientX - rect.left;
    const screenY = editing || editingShape
      ? (point.x * Math.sin(radians) + point.y * Math.cos(radians)) * camera.zoom + camera.y
      : event.clientY - rect.top;
    const nextDraft = { point, screenX, screenY, editingId: editing?.id, editingShapeId: editingShape?.id, fontFamily: editing?.fontFamily ?? editingShape?.labelFontFamily ?? textFontFamily };
    textDraftRef.current = nextDraft;
    setTextDraft(nextDraft);
  };

  const commitText = () => {
    const activeDraft = textDraftRef.current;
    const value = textValueRef.current;
    if (!activeDraft) return;
    textDraftRef.current = null;
    if (!value.trim()) {
      if (activeDraft.editingId) {
        commit(elementsRef.current.filter((element) => element.id !== activeDraft.editingId));
        setSelectedIds([]);
      } else if (activeDraft.editingShapeId) {
        const next = elementsRef.current.map((element) => element.id === activeDraft.editingShapeId && (element.type === "rectangle" || element.type === "diamond" || element.type === "ellipse" || element.type === "line" || element.type === "arrow")
          ? { ...element, label: undefined }
          : element);
        commit(next);
      }
      setTextDraft(null);
      return;
    }
    if (activeDraft.editingId) {
      const next = elementsRef.current.map((element) => element.id === activeDraft.editingId && element.type === "text"
        ? { ...element, text: value.trim() }
        : element);
      commit(next);
      setSelectedIds([activeDraft.editingId]);
      setTextDraft(null);
      return;
    }
    if (activeDraft.editingShapeId) {
      const next = elementsRef.current.map((element) => element.id === activeDraft.editingShapeId && (element.type === "rectangle" || element.type === "diamond" || element.type === "ellipse" || element.type === "line" || element.type === "arrow")
        ? { ...element, label: value.trim(), labelFontSize: 18, labelFontFamily: activeDraft.fontFamily }
        : element);
      commit(next);
      setSelectedIds([activeDraft.editingShapeId]);
      setTextDraft(null);
      return;
    }
    const next: TextElement = {
      id: randomId(), type: "text", x: activeDraft.point.x, y: activeDraft.point.y,
      text: value.trim(), stroke, strokeWidth, fontSize: 24, fontFamily: activeDraft.fontFamily,
    };
    commit([...elementsRef.current, next]);
    setSelectedIds([next.id]);
    setTextDraft(null);
  };

  const onCanvasPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button !== 0 && event.button !== 1) return;
    const rawWorld = toWorld(event);
    const world = !pointerMode && smartConnector && tool === "arrow" ? snapToObjectEdge(rawWorld) : rawWorld;
    const screen = { x: event.clientX, y: event.clientY };
    const target = event.target as Element;
    const hitId = target.closest("[data-canvas-id]")?.getAttribute("data-canvas-id") ?? null;
    const resizeHandle = target.closest("[data-resize-handle]")?.getAttribute("data-resize-handle") as ResizeHandle | null;
    const rotateHandle = target.closest("[data-rotate-handle]");
    const curveHandle = target.closest("[data-curve-handle]")?.getAttribute("data-curve-handle");
    const moving = event.button === 1 || tool === "pan" || spaceDown;
    // Track the target before pointer capture; Electron can retarget the later dblclick to the SVG.
    const now = Date.now();
    const previousClick = lastCanvasClickRef.current;
    const isDoubleClick = Boolean(previousClick && previousClick.hitId === hitId && now - previousClick.time < 550 &&
      Math.hypot(world.x - previousClick.point.x, world.y - previousClick.point.y) < 18 / camera.zoom);
    if (tool === "select" && !moving && event.button === 0 && (event.detail >= 2 || isDoubleClick)) {
      lastCanvasClickRef.current = null;
      const initial = hitId ? elementsRef.current.find((element) => element.id === hitId) : undefined;
      if (initial?.type === "text") {
        setSelectedIds([initial.id]);
        startText(event, { x: initial.x, y: initial.y }, initial);
      } else if (initial && (initial.type === "rectangle" || initial.type === "diamond" || initial.type === "ellipse" || initial.type === "line" || initial.type === "arrow")) {
        setSelectedIds(initial.groupId ? elementsRef.current.filter((element) => element.groupId === initial.groupId).map((element) => element.id) : [initial.id]);
        const box = bounds(initial);
        startText(event, { x: box.x + box.width / 2, y: box.y + box.height / 2 }, undefined, initial);
      } else if (!initial) {
        startText(event, world);
      }
      event.preventDefault();
      gestureRef.current = null;
      return;
    }
    lastCanvasClickRef.current = { hitId, point: world, time: now };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Continue handling synthesized pointer events even when capture is unavailable.
    }

    if (lassoMode && !moving) {
      gestureRef.current = { kind: "lasso", pointerId: event.pointerId, start: world, startScreen: screen, ids: event.shiftKey ? selectedIds : [], additive: event.shiftKey };
      setLassoPoints([world]);
      return;
    }

    if (moving) {
      gestureRef.current = { kind: "pan", pointerId: event.pointerId, start: world, startScreen: screen };
      return;
    }
    if (tool === "select") {
      if (rotateHandle && selectedIds.length > 0) {
        const chosen = elementsRef.current.filter((element) => selectedIds.includes(element.id));
        const pivot = combinedBounds(chosen);
        if (pivot) {
          const center = { x: pivot.x + pivot.width / 2, y: pivot.y + pivot.height / 2 };
          gestureRef.current = { kind: "rotate", pointerId: event.pointerId, start: world, startScreen: screen, before: elementsRef.current, ids: selectedIds, pivot: center, startAngle: Math.atan2(world.y - center.y, world.x - center.x) };
        }
        return;
      }
      if (curveHandle) {
        const arrow = elementsRef.current.find((element) => element.id === curveHandle && element.type === "arrow");
        if (arrow?.type === "arrow") {
          gestureRef.current = { kind: "curve", pointerId: event.pointerId, start: world, startScreen: screen, before: elementsRef.current, ids: [arrow.id] };
        }
        return;
      }
      if (resizeHandle && selectedIds.length > 0) {
        const chosen = elementsRef.current.filter((element) => selectedIds.includes(element.id));
        const originalBounds = combinedBounds(chosen);
        if (originalBounds) {
          gestureRef.current = {
            kind: "resize", pointerId: event.pointerId, start: world, startScreen: screen,
            before: elementsRef.current, ids: selectedIds, originalBounds, handle: resizeHandle,
          };
        }
        return;
      }
      if (hitId) {
        const initial = elementsRef.current.find((element) => element.id === hitId);
        if (event.shiftKey && selectedIds.includes(hitId)) {
          setSelectedIds(selectedIds.filter((id) => id !== hitId));
          return;
        }
        const groupIds = initial?.groupId ? elementsRef.current.filter((element) => element.groupId === initial.groupId).map((element) => element.id) : [hitId];
        const ids = event.shiftKey ? [...new Set([...selectedIds, ...groupIds])] : selectedIds.includes(hitId) ? selectedIds : groupIds;
        setSelectedIds(ids);
        if (initial) {
          gestureRef.current = {
            kind: "move", pointerId: event.pointerId, start: world, startScreen: screen,
            ids, before: elementsRef.current,
          };
        }
      } else {
        if (!event.shiftKey) setSelectedIds([]);
        gestureRef.current = {
          kind: "marquee", pointerId: event.pointerId, start: world, startScreen: screen,
          ids: selectedIds, additive: event.shiftKey,
        };
        setMarquee({ x: world.x, y: world.y, width: 0, height: 0 });
      }
      return;
    }
    if (tool === "text") {
      event.preventDefault();
      startText(event, world);
      return;
    }
    if (tool === "erase") {
      const gesture: Gesture = { kind: "erase", pointerId: event.pointerId, start: world, startScreen: screen, before: elementsRef.current, ids: [] };
      gestureRef.current = gesture;
      const radius = 16 / camera.zoom;
      const erased = (gesture.before ?? []).filter((element) => hitTest(element, world, radius));
      gesture.ids = erased.map((element) => element.id);
      setErasePreviewIds(gesture.ids);
      return;
    }
    const id = randomId();
    if (tool === "draw") {
      const stylusStart = event.pointerType === "pen" ? { ...world, pressure: event.pressure, tiltX: event.tiltX, tiltY: event.tiltY } : world;
      const next: PathElement = { id, type: "freehand", points: [stylusStart], stroke, strokeWidth, penStyle };
      gestureRef.current = { kind: "draw", pointerId: event.pointerId, start: world, startScreen: screen };
      setCurrentDraft(next);
      return;
    }
    if (["rectangle", "diamond", "ellipse", "line", "arrow"].includes(tool)) {
      const next: ShapeElement = {
        id, type: tool as ShapeKind, x: world.x, y: world.y, width: 0, height: 0,
        stroke, strokeWidth, fill, roughness: shapeStyle === "sketch" ? 2.25 : 0,
      };
      gestureRef.current = { kind: "shape", pointerId: event.pointerId, start: world, startScreen: screen };
      setCurrentDraft(next);
    }
  };

  const onCanvasPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    if (gesture.kind === "pan") {
      const dx = event.clientX - gesture.startScreen.x;
      const dy = event.clientY - gesture.startScreen.y;
      setCamera((current) => ({
        ...current,
        x: current.x + dx,
        y: current.y + dy,
      }));
      gesture.startScreen = { x: event.clientX, y: event.clientY };
      return;
    }
    const rawWorld = toWorld(event);
    const world = smartConnector && draftRef.current?.type === "arrow" ? snapToObjectEdge(rawWorld) : rawWorld;
    if (gesture.kind === "lasso") {
      setLassoPoints((points) => points.length && Math.hypot(world.x - points[points.length - 1].x, world.y - points[points.length - 1].y) < 4 / camera.zoom ? points : [...points, world]);
      return;
    }
    if (gesture.kind === "move" && gesture.before && gesture.ids) {
      const dx = world.x - gesture.start.x;
      const dy = world.y - gesture.start.y;
      const ids = new Set(gesture.ids);
      const next = gesture.before.map((element) => ids.has(element.id) ? translate(element, dx, dy) : element);
      setCurrentElements(next);
      return;
    }
    if (gesture.kind === "resize" && gesture.before && gesture.ids && gesture.originalBounds && gesture.handle) {
      const nextBounds = resizedBounds(gesture.originalBounds, gesture.handle, world);
      const ids = new Set(gesture.ids);
      setCurrentElements(gesture.before.map((element) => ids.has(element.id)
        ? resizeElement(element, gesture.originalBounds!, nextBounds)
        : element));
      return;
    }
    if (gesture.kind === "rotate" && gesture.before && gesture.ids && gesture.pivot && gesture.startAngle !== undefined) {
      const angle = Math.atan2(world.y - gesture.pivot.y, world.x - gesture.pivot.x) - gesture.startAngle;
      const ids = new Set(gesture.ids);
      setCurrentElements(gesture.before.map((element) => ids.has(element.id) ? rotateElementAround(element, gesture.pivot!, angle) : element));
      return;
    }
    if (gesture.kind === "curve" && gesture.before && gesture.ids) {
      setCurrentElements(gesture.before.map((element) => element.id === gesture.ids![0] && element.type === "arrow" ? { ...element, curve: world } : element));
      return;
    }
    if (gesture.kind === "erase" && gesture.before && gesture.ids) {
      const radius = 16 / camera.zoom;
      const touched = gesture.before.filter((element) => hitTest(element, world, radius)).map((element) => element.id);
      gesture.ids = [...new Set([...gesture.ids, ...touched])];
      setErasePreviewIds(gesture.ids);
      return;
    }
    if (gesture.kind === "marquee") {
      const left = Math.min(gesture.start.x, world.x);
      const top = Math.min(gesture.start.y, world.y);
      setMarquee({ x: left, y: top, width: Math.abs(world.x - gesture.start.x), height: Math.abs(world.y - gesture.start.y) });
      return;
    }
    setCurrentDraft((current) => {
      if (!current) return current;
      if (current.type === "freehand") {
        const last = current.points[current.points.length - 1];
        if (Math.hypot(world.x - last.x, world.y - last.y) < 1.5 / camera.zoom) return current;
        const nextPoint = event.pointerType === "pen" ? { ...world, pressure: event.pressure, tiltX: event.tiltX, tiltY: event.tiltY } : world;
        return { ...current, points: [...current.points, nextPoint] };
      }
      if (current.type === "text") return current;
      return { ...current, width: world.x - gesture.start.x, height: world.y - gesture.start.y };
    });
  };

  const onCanvasPointerUp = (event: ReactPointerEvent<SVGSVGElement>) => {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const rawEnd = toWorld(event);
    const end = smartConnector && draftRef.current?.type === "arrow" ? snapToObjectEdge(rawEnd) : rawEnd;
    if (gesture.kind === "lasso") {
      const polygon = [...lassoPoints, end];
      const found = elementsRef.current.filter((element) => {
        const box = bounds(element);
        return pointInPolygon({ x: box.x + box.width / 2, y: box.y + box.height / 2 }, polygon);
      }).map((element) => element.id);
      setSelectedIds(gesture.additive ? [...new Set([...(gesture.ids ?? []), ...found])] : found);
      setLassoPoints([]);
    } else if (gesture.kind === "move" || gesture.kind === "resize" || gesture.kind === "erase" || gesture.kind === "rotate" || gesture.kind === "curve") {
      const moved = Math.hypot(event.clientX - gesture.startScreen.x, event.clientY - gesture.startScreen.y) > 2;
      const changed = gesture.kind === "erase" ? (gesture.ids?.length ?? 0) > 0 : moved;
      if (changed && gesture.before) {
        if (gesture.kind === "erase" && gesture.ids) {
          const erased = new Set(gesture.ids);
          setCurrentElements(gesture.before.filter((element) => !erased.has(element.id)));
          setSelectedIds((current) => current.filter((id) => !erased.has(id)));
        } else if (gesture.kind === "move" && gesture.ids) {
          const dx = end.x - gesture.start.x;
          const dy = end.y - gesture.start.y;
          const ids = new Set(gesture.ids);
          setCurrentElements(gesture.before.map((element) => ids.has(element.id) ? translate(element, dx, dy) : element));
        } else if (gesture.kind === "resize" && gesture.ids && gesture.originalBounds && gesture.handle) {
          const nextBounds = resizedBounds(gesture.originalBounds, gesture.handle, end);
          const ids = new Set(gesture.ids);
          setCurrentElements(gesture.before.map((element) => ids.has(element.id)
            ? resizeElement(element, gesture.originalBounds!, nextBounds)
            : element));
        } else if (gesture.kind === "rotate" && gesture.ids && gesture.pivot && gesture.startAngle !== undefined) {
          const angle = Math.atan2(end.y - gesture.pivot.y, end.x - gesture.pivot.x) - gesture.startAngle;
          const ids = new Set(gesture.ids);
          setCurrentElements(gesture.before.map((element) => ids.has(element.id) ? rotateElementAround(element, gesture.pivot!, angle) : element));
        } else if (gesture.kind === "curve" && gesture.ids) {
          setCurrentElements(gesture.before.map((element) => element.id === gesture.ids![0] && element.type === "arrow" ? { ...element, curve: end } : element));
        }
        undoRef.current = [...undoRef.current, gesture.before].slice(-100);
        redoRef.current = [];
        setCanUndo(true);
        setCanRedo(false);
      }
      if (gesture.kind === "erase") setErasePreviewIds([]);
    } else if (gesture.kind === "marquee") {
      const end = toWorld(event);
      const selectionBox = {
        x: Math.min(gesture.start.x, end.x), y: Math.min(gesture.start.y, end.y),
        width: Math.abs(end.x - gesture.start.x), height: Math.abs(end.y - gesture.start.y),
      };
      const found = elementsRef.current.filter((element) => boxesOverlap(bounds(element), selectionBox)).map((element) => element.id);
      setSelectedIds(gesture.additive ? [...new Set([...(gesture.ids ?? []), ...found])] : found);
      setMarquee(null);
    } else if (gesture.kind === "draw" || gesture.kind === "shape") {
      const completed = draftRef.current;
      const moved = Math.hypot(event.clientX - gesture.startScreen.x, event.clientY - gesture.startScreen.y) > 2;
      if (completed && moved) {
        const finalElement = completed.type === "freehand"
          ? (() => {
              const last = completed.points[completed.points.length - 1];
              return Math.hypot(end.x - last.x, end.y - last.y) > 0.1 / camera.zoom
                ? { ...completed, points: [...completed.points, end] }
                : completed;
            })()
          : completed.type === "text"
            ? completed
            : { ...completed, width: end.x - gesture.start.x, height: end.y - gesture.start.y };
        commit([...elementsRef.current, finalElement]);
        setSelectedIds([finalElement.id]);
        if (!keepToolActive) setTool("select");
      }
      setCurrentDraft(null);
    }
    gestureRef.current = null;
    setErasePreviewIds([]);
  };

  const onWheel = (event: ReactWheelEvent<SVGSVGElement>) => {
    event.preventDefault();
    if (!event.metaKey && !event.ctrlKey) {
      setCamera((current) => ({
        ...current,
        x: current.x - event.deltaX - (event.shiftKey ? event.deltaY : 0),
        y: current.y - (event.shiftKey ? 0 : event.deltaY),
      }));
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const sx = event.clientX - rect.left;
    const sy = event.clientY - rect.top;
    const factor = Math.exp(-event.deltaY * 0.0012);
    setCamera((current) => {
      const zoom = Math.min(16, Math.max(0.05, current.zoom * factor));
      const radians = (current.rotation ?? 0) * Math.PI / 180;
      const screenDx = sx - current.x;
      const screenDy = sy - current.y;
      const worldX = (screenDx * Math.cos(radians) + screenDy * Math.sin(radians)) / current.zoom;
      const worldY = (-screenDx * Math.sin(radians) + screenDy * Math.cos(radians)) / current.zoom;
      const scaledX = (worldX * Math.cos(radians) - worldY * Math.sin(radians)) * zoom;
      const scaledY = (worldX * Math.sin(radians) + worldY * Math.cos(radians)) * zoom;
      return { ...current, x: sx - scaledX, y: sy - scaledY, zoom };
    });
  };

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onDown = (event: PointerEvent) => onCanvasPointerDown(event as unknown as ReactPointerEvent<SVGSVGElement>);
    const onMove = (event: PointerEvent) => {
      lastPointerMoveAtRef.current = Date.now();
      onCanvasPointerMove(event as unknown as ReactPointerEvent<SVGSVGElement>);
    };
    const onMouseMove = (event: MouseEvent) => {
      const gesture = gestureRef.current;
      if (!gesture || (gesture.kind === "pan" && Date.now() - lastPointerMoveAtRef.current < 24)) return;
      onCanvasPointerMove({ clientX: event.clientX, clientY: event.clientY, pointerId: gesture.pointerId } as ReactPointerEvent<SVGSVGElement>);
    };
    const onUp = (event: PointerEvent) => onCanvasPointerUp(event as unknown as ReactPointerEvent<SVGSVGElement>);
    const onCanvasWheel = (event: WheelEvent) => onWheel(event as unknown as ReactWheelEvent<SVGSVGElement>);
    svg.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    svg.addEventListener("wheel", onCanvasWheel, { passive: false });
    return () => {
      svg.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      svg.removeEventListener("wheel", onCanvasWheel);
    };
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target?.isContentEditable ||
        target?.closest('input, textarea, select, [contenteditable="true"], [role="textbox"]')
      ) return;
      if (event.code === "Space") { event.preventDefault(); setSpaceDown(true); return; }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo(); else undo();
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "y") { event.preventDefault(); redo(); return; }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "d") { event.preventDefault(); duplicateSelected(); return; }
      if (event.key === "Backspace" || event.key === "Delete") {
        deleteSelected();
        return;
      }
      if (event.key === "Escape") { setSelectedIds([]); setCurrentDraft(null); gestureRef.current = null; setErasePreviewIds([]); setLassoPoints([]); textDraftRef.current = null; setTextDraft(null); setMarquee(null); setPropertiesOpen(false); return; }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "g") {
        event.preventDefault();
        if (event.shiftKey) ungroupSelected(); else groupSelected();
        return;
      }
      if (event.key.toLowerCase() === "q") { setKeepToolActive((active) => !active); return; }
      const shortcut = TOOLS.find((item) => item.shortcut.toLowerCase() === event.key.toLowerCase());
      if (shortcut) setTool(shortcut.id);
    };
    const onKeyUp = (event: KeyboardEvent) => { if (event.code === "Space") setSpaceDown(false); };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [deleteSelected, duplicateSelected, redo, undo, setCurrentDraft, groupSelected, ungroupSelected]);

  const zoomBy = (factor: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    const sx = rect ? rect.width / 2 : 0;
    const sy = rect ? rect.height / 2 : 0;
    setCamera((current) => {
      const zoom = Math.min(16, Math.max(0.05, current.zoom * factor));
      const radians = (current.rotation ?? 0) * Math.PI / 180;
      const screenDx = sx - current.x;
      const screenDy = sy - current.y;
      const worldX = (screenDx * Math.cos(radians) + screenDy * Math.sin(radians)) / current.zoom;
      const worldY = (-screenDx * Math.sin(radians) + screenDy * Math.cos(radians)) / current.zoom;
      const scaledX = (worldX * Math.cos(radians) - worldY * Math.sin(radians)) * zoom;
      const scaledY = (worldX * Math.sin(radians) + worldY * Math.cos(radians)) * zoom;
      return { ...current, x: sx - scaledX, y: sy - scaledY, zoom };
    });
  };

  const drawnElements = draft ? [...elements, draft] : elements;
  const textStyle: CSSProperties = textDraft ? { left: textDraft.screenX + 4, top: textDraft.screenY + 4, fontFamily: textDraft.fontFamily } : {};
  const selectionBox = combinedBounds(elements.filter((element) => selectedIds.includes(element.id) && !erasePreviewIds.includes(element.id)));
  const cursorClass = tool === "draw" ? "cursor-draw" : tool === "text" ? "cursor-text" : tool === "erase" ? "cursor-erase" : tool === "pan" || spaceDown ? "cursor-pan" : "";
  const gridSize = 24 * camera.zoom;
  const effectiveBackground = darkMode ? "#1d1e24" : "#fffefa";
  const minimapBounds = combinedBounds(elements) ?? { x: -500, y: -350, width: 1000, height: 700 };
  const minimapWidth = 180;
  const minimapHeight = 112;
  const minimapScale = Math.min((minimapWidth - 16) / minimapBounds.width, (minimapHeight - 16) / minimapBounds.height);
  const minimapOffsetX = (minimapWidth - minimapBounds.width * minimapScale) / 2 - minimapBounds.x * minimapScale;
  const minimapOffsetY = (minimapHeight - minimapBounds.height * minimapScale) / 2 - minimapBounds.y * minimapScale;

  const jumpFromMinimap = (event: ReactPointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const worldX = minimapBounds.x + ((event.clientX - rect.left) / rect.width) * minimapWidth / minimapScale - (minimapWidth / minimapScale - minimapBounds.width) / 2;
    const worldY = minimapBounds.y + ((event.clientY - rect.top) / rect.height) * minimapHeight / minimapScale - (minimapHeight / minimapScale - minimapBounds.height) / 2;
    const canvas = svgRef.current?.getBoundingClientRect();
    if (!canvas) return;
    setCamera((current) => ({ ...current, x: canvas.width / 2 - worldX * current.zoom, y: canvas.height / 2 - worldY * current.zoom }));
  };

  const exportPagePdf = async () => {
    const sourceSvg = svgRef.current;
    const bridge = getPdfBridge();
    if (!sourceSvg || !bridge || exportingPdf) return;
    setExportingPdf(true);
    setSaveNotice("Preparing PDF…");
    try {
      const pageBounds = combinedBounds(elements) ?? { x: -450, y: -300, width: 900, height: 600 };
      const padding = 36;
      const x = pageBounds.x - padding;
      const y = pageBounds.y - padding;
      const width = Math.max(1, pageBounds.width + padding * 2);
      const height = Math.max(1, pageBounds.height + padding * 2);
      const exportSvg = sourceSvg.cloneNode(true) as SVGSVGElement;
      exportSvg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      exportSvg.setAttribute("viewBox", `${x} ${y} ${width} ${height}`);
      exportSvg.setAttribute("width", `${width}`);
      exportSvg.setAttribute("height", `${height}`);
      exportSvg.setAttribute("preserveAspectRatio", "xMidYMid meet");
      exportSvg.removeAttribute("aria-label");
      exportSvg.querySelector(".native-canvas-hit-area")?.remove();
      exportSvg.querySelector(".native-selection-box")?.remove();
      exportSvg.querySelector(".native-lasso-preview")?.remove();
      const contentGroup = Array.from(exportSvg.children).find((child) => child.tagName.toLowerCase() === "g");
      contentGroup?.removeAttribute("transform");

      const originalControls = sourceSvg.querySelectorAll("input, textarea");
      const clonedControls = exportSvg.querySelectorAll("input, textarea");
      clonedControls.forEach((control, index) => {
        const original = originalControls[index];
        if (control instanceof HTMLInputElement && original instanceof HTMLInputElement) {
          if (original.type === "checkbox") {
            if (original.checked) control.setAttribute("checked", "");
            else control.removeAttribute("checked");
          } else {
            control.setAttribute("value", original.value);
          }
        } else if (control instanceof HTMLTextAreaElement && original instanceof HTMLTextAreaElement) {
          control.textContent = original.value;
        }
      });
      exportSvg.querySelectorAll("iframe").forEach((frame) => {
        const note = document.createElement("div");
        note.className = "canvas-export-embed-note";
        note.textContent = `Embedded page: ${frame.getAttribute("src") ?? ""}`;
        frame.replaceWith(note);
      });
      exportSvg.querySelectorAll("video, audio").forEach((media) => {
        const elementId = media.closest("[data-canvas-id]")?.getAttribute("data-canvas-id");
        const element = elements.find((candidate) => candidate.id === elementId);
        const note = document.createElement("div");
        note.className = "canvas-export-media-note";
        note.textContent = element?.type === "media" ? `${element.mediaKind === "audio" ? "Audio" : "Video"}: ${element.name}` : "Media attachment";
        media.replaceWith(note);
      });
      const svgMarkup = exportSvg.outerHTML.replace(/#f2f0eb/gi, "#252525");
      const styleText = Array.from(document.styleSheets).flatMap((sheet) => {
        try { return Array.from(sheet.cssRules, (rule) => rule.cssText); }
        catch { return []; }
      }).join("\n");
      const landscape = width >= height;
      const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(boardName)}</title><style>${styleText}\n@page{size:A4 ${landscape ? "landscape" : "portrait"};margin:10mm}html,body{margin:0;width:100%;height:100%;font-family:Arial,sans-serif;color:#252525}body{display:flex;flex-direction:column;overflow:hidden}.pdf-title{margin:0 0 5mm;font-size:14pt;font-weight:600}.pdf-art{position:relative;display:flex;flex:1;min-height:0;align-items:center;justify-content:center}#page-art{position:relative!important;inset:auto!important;display:block!important;width:100%!important;height:100%!important;max-width:100%;max-height:100%;overflow:visible}.canvas-export-embed-note,.canvas-export-media-note{box-sizing:border-box;width:100%;height:100%;display:flex;align-items:center;justify-content:center;padding:8px;border:1px solid #b8b4c1;border-radius:6px;background:#f4f2f8;color:#393641;font:12px Arial,sans-serif;overflow-wrap:anywhere}</style></head><body><h1 class="pdf-title">${escapeHtml(boardName)}</h1><div class="pdf-art">${svgMarkup.replace("<svg ", '<svg id="page-art" ')}</div></body></html>`;
      const saved = await bridge.exportPagePdf(html, boardName, landscape);
      setSaveNotice(saved ? "PDF saved" : "PDF export cancelled");
    } catch (error) {
      console.error("Could not export the whiteboard page as PDF.", error);
      setSaveNotice(error instanceof Error ? error.message : "Couldn't save PDF");
    } finally {
      setExportingPdf(false);
      window.setTimeout(() => setSaveNotice(""), 2600);
    }
  };

  return (
    <main className="native-whiteboard">
      <header className="native-header">
        <div className="native-brand"><img className="native-brand-mark" src="/zenvas-mark.svg" alt="" /><span>zenvas</span></div>
        <input className="native-board-name" aria-label="Board name" value={boardName} onChange={(event) => setBoardName(event.target.value)} />
        <div className="native-toolbar" role="toolbar" aria-label="Whiteboard tools">
          {TOOLS.map((item) => (
            <ToolbarButton key={item.id} active={tool === item.id} label={item.label} shortcut={item.shortcut} onClick={() => setTool(item.id)}>
              <ToolGlyph tool={item.id} />
            </ToolbarButton>
          ))}
          <ToolbarButton active={keepToolActive} label="Keep tool active after drawing" shortcut="Q" onClick={() => setKeepToolActive((active) => !active)}>↻</ToolbarButton>
          <span className="native-divider" />
          <ToolbarButton disabled={!canUndo} label="Undo" shortcut="⌘Z" onClick={undo}>{"↶"}</ToolbarButton>
          <ToolbarButton disabled={!canRedo} label="Redo" shortcut="⌘⇧Z" onClick={redo}>{"↷"}</ToolbarButton>
          <span className="native-divider" />
          <ToolbarButton disabled={selectedIds.length < 2} label="Group selected elements" shortcut="⌘G" onClick={groupSelected}>⧉</ToolbarButton>
          <ToolbarButton disabled={!elements.some((element) => selectedIds.includes(element.id) && element.groupId)} label="Ungroup selected elements" shortcut="⌘⇧G" onClick={ungroupSelected}>⊞</ToolbarButton>
        </div>
        <div className="native-actions">
          {actions}
        </div>
      </header>
      <div
        className={`native-canvas-shell ${cursorClass}`}
        style={{
          backgroundColor: effectiveBackground,
          backgroundImage: "radial-gradient(currentColor 0.75px, transparent 0.85px)",
          backgroundSize: `${gridSize}px ${gridSize}px`,
          backgroundPosition: `${camera.x % gridSize}px ${camera.y % gridSize}px`,
          color: darkMode ? "rgb(100 100 110 / 32%)" : "rgb(130 125 115 / 24%)",
        }}
      >
        {navigationOpen && <aside className="native-board-menu native-navigation-menu" aria-label="Canvas navigation">
          <header><strong>Jump to object</strong><button type="button" aria-label="Close navigation" onClick={() => setNavigationOpen(false)}>×</button></header>
          {elements.length === 0 ? <p>Objects will appear here as you draw.</p> : elements.map((element, index) => <button className="native-navigation-item" type="button" key={element.id} onClick={() => { jumpToObject(element); setNavigationOpen(false); }}>
            <span>{element.type === "text" ? (element.text.split("\n")[0] || "Text") : ("label" in element ? element.label : undefined) || `${element.type} ${index + 1}`}</span>
            <time>{index + 1}</time>
          </button>)}
        </aside>}
        <button type="button" className="native-navigation-toggle" onClick={() => setNavigationOpen((open) => !open)} aria-expanded={navigationOpen}>Jump to object</button>
        <div className="native-feature-dock">
        <button
          type="button"
          className={`native-properties-toggle${propertiesOpen ? " is-active" : ""}`}
          onClick={() => setPropertiesOpen((open) => !open)}
          aria-label="Drawing style menu"
          aria-expanded={propertiesOpen}
          title="Stroke color, width, and fill"
        >
          <span aria-hidden="true">☰</span>
        </button>
        {propertiesOpen && <aside className="native-properties-menu" aria-label="Drawing style">
        <div className="native-palette">
          <div className="native-property-group" role="group" aria-label="Stroke color">
            <span>Stroke</span>
            <div className="native-property-options">
              {COLORS.map(({ color, label }) => (
                <button
                  key={color}
                  type="button"
                  className={`native-color${stroke === color ? " is-active" : ""}`}
                  style={{ backgroundColor: color }}
                  aria-label={`Use ${label} stroke`}
                  aria-pressed={stroke === color}
                  onClick={() => chooseStroke(color)}
                />
              ))}
            </div>
          </div>
          <div className="native-property-group" role="group" aria-label="Stroke width">
            <span>Width</span>
            <div className="native-property-options">
              {STROKE_WIDTHS.map((width) => (
                <button
                  key={width}
                  type="button"
                  className={`native-width${strokeWidth === width ? " is-active" : ""}`}
                  aria-label={`Stroke width ${width}`}
                  aria-pressed={strokeWidth === width}
                  onClick={() => chooseStrokeWidth(width)}
                ><span style={{ height: Math.max(2, width) }} /></button>
              ))}
            </div>
          </div>
          <div className="native-property-group" role="group" aria-label="Pen style">
            <span>Pen style</span>
            <div className="native-style-options">
              {PEN_STYLES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`native-style-chip${penStyle === item.id ? " is-active" : ""}`}
                  aria-pressed={penStyle === item.id}
                  onClick={() => setPenStyle(item.id)}
                >{item.label}</button>
              ))}
            </div>
          </div>
          <div className="native-property-group" role="group" aria-label="Shape edge style">
            <span>Shape edges</span>
            <div className="native-style-options">
              {(["sketch", "straight"] as const).map((style) => (
                <button
                  key={style}
                  type="button"
                  className={`native-style-chip${shapeStyle === style ? " is-active" : ""}`}
                  aria-pressed={shapeStyle === style}
                  onClick={() => setShapeStyle(style)}
                >{style === "sketch" ? "Hand-drawn" : "Straight"}</button>
              ))}
            </div>
          </div>
          <div className="native-property-group" role="group" aria-label="Text style">
            <span>Text font</span>
            <div className="native-style-options">
              <button
                type="button"
                className={`native-style-chip${textFontFamily === HANDWRITTEN_FONT ? " is-active" : ""}`}
                aria-pressed={textFontFamily === HANDWRITTEN_FONT}
                onClick={() => setTextFontFamily(HANDWRITTEN_FONT)}
              >Handwritten</button>
              <button
                type="button"
                className={`native-style-chip${textFontFamily === CLEAN_FONT ? " is-active" : ""}`}
                aria-pressed={textFontFamily === CLEAN_FONT}
                onClick={() => setTextFontFamily(CLEAN_FONT)}
              >Clean</button>
            </div>
          </div>
          <div className="native-property-group" role="group" aria-label="Shape fill">
            <span>Fill</span>
            <div className="native-property-options">
              {FILLS.map((color) => (
                <button
                  key={color}
                  type="button"
                  className={`native-fill${fill === color ? " is-active" : ""}${color === "transparent" ? " is-transparent" : ""}`}
                  style={{ backgroundColor: color === "transparent" ? "#fff" : color }}
                  aria-label={color === "transparent" ? "No fill" : `Use ${color} fill`}
                  aria-pressed={fill === color}
                  onClick={() => chooseFill(color)}
                />
              ))}
            </div>
          </div>
        </div>
        </aside>}
        <aside className="native-feature-rail" aria-label="Canvas add-ons">
          <span className="native-feature-rail-label">TOOLS</span>
          <button type="button" title="Pen input · pressure and tilt on supported styluses" aria-label="Pen input" className={`native-feature-button${tool === "draw" ? " is-active" : ""}`} onClick={() => { setTool("draw"); onPointerModeChange(false); }}><span>✎</span></button>
          <button type="button" title={pointerMode ? "Turn off temporary red pen · click again to deactivate" : "Temporary red pen · strokes disappear after 1 second"} aria-label="Temporary red pen" aria-pressed={pointerMode} className={`native-feature-button${pointerMode ? " is-active" : ""}`} onClick={() => { onPointerModeChange(!pointerMode); setLassoMode(false); }}><span>●</span></button>
          <button type="button" title="Gesture edit · lasso select" aria-label="Gesture edit lasso" aria-pressed={lassoMode} className={`native-feature-button${lassoMode ? " is-active" : ""}`} onClick={() => { setLassoMode((active) => !active); onPointerModeChange(false); setTool("select"); }}><span>〰</span></button>
          <button type="button" title="Show rulers" aria-label="Toggle rulers" aria-pressed={rulerVisible} className={`native-feature-button${rulerVisible ? " is-active" : ""}`} onClick={() => setRulerVisible((visible) => !visible)}><span>⌗</span></button>
          <span className="native-feature-separator" />
          <button type="button" title="Add sticky note" aria-label="Add sticky note" className="native-feature-button" onClick={addSticky}><span>▤</span></button>
          <button type="button" title="Insert image, audio, or video" aria-label="Insert image or media" className="native-feature-button" onClick={() => imageInputRef.current?.click()}><span>▧</span></button>
          <button type="button" title="Add editable table" aria-label="Add table" className="native-feature-button" onClick={addTable}><span>▦</span></button>
          <button type="button" title="Add checklist form" aria-label="Add checklist form" className="native-feature-button" onClick={addForm}><span>☑</span></button>
          <button type="button" title="Embed a web page" aria-label="Embed web page" className="native-feature-button" onClick={addEmbed}><span>▣</span></button>
          <span className="native-feature-separator" />
          <button type="button" title="Smart connector · snap arrow ends to objects" aria-label="Smart connectors" aria-pressed={smartConnector} className={`native-feature-button${smartConnector ? " is-active" : ""}`} onClick={() => { setSmartConnector((active) => !active); setTool("arrow"); onPointerModeChange(false); }}><span>↗</span></button>
          <button type="button" title="Arrange selected objects" aria-label="Automatic layout" className="native-feature-button" onClick={arrangeCanvas}><span>☷</span></button>
          <button type="button" title="Check diagram for overlapping objects" aria-label="Validate diagram" className="native-feature-button" onClick={validateDiagram}><span>✓</span></button>
          <span className="native-feature-separator" />
          <button type="button" title="Save the current whiteboard page as a PDF" aria-label="Save current page as PDF" className="native-feature-button native-feature-button--pdf" onClick={() => void exportPagePdf()} disabled={exportingPdf}><span>{exportingPdf ? "…" : "PDF"}</span></button>
          <input ref={imageInputRef} className="native-file-input" type="file" accept="image/*,audio/*,video/*" aria-label="Choose image or media" onChange={(event) => { addMediaFile(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} />
        </aside>
        </div>
        {rulerVisible && <div className="native-rulers" aria-label="Canvas rulers">
          <div className="native-ruler-horizontal"><span>0</span><span>100</span><span>200</span><span>300</span><span>400</span><span>500</span></div>
          <div className="native-ruler-vertical"><span>0</span><span>100</span><span>200</span><span>300</span><span>400</span></div>
        </div>}
        <svg
          ref={svgRef}
          className="native-canvas"
          aria-label="Zenvas drawing canvas"
        >
          <rect
            className="native-canvas-hit-area"
            x="0"
            y="0"
            width="100%"
            height="100%"
            fill="transparent"
            pointerEvents="all"
          />
          <g transform={`translate(${camera.x} ${camera.y}) rotate(${camera.rotation ?? 0}) scale(${camera.zoom})`}>
            {drawnElements.map((element) => (
              <ElementView
                key={element.id}
                element={element}
                erasing={erasePreviewIds.includes(element.id)}
                darkMode={darkMode}
                onToggleForm={toggleForm}
                onEditCell={editTableCell}
                onEditSticky={editSticky}
              />
            ))}
            {lassoPoints.length > 1 && <path className="native-lasso-preview" d={curveThrough(lassoPoints, true)} pointerEvents="none" />}
            {selectionBox && (
              <g className="native-selection-box">
                <rect
                  x={selectionBox.x - 5}
                  y={selectionBox.y - 5}
                  width={selectionBox.width + 10}
                  height={selectionBox.height + 10}
                  rx={3}
                  fill="none"
                  stroke="#715ed5"
                  strokeWidth={1.2}
                  strokeDasharray="4 4"
                  vectorEffect="non-scaling-stroke"
                  pointerEvents="none"
                />
                {RESIZE_HANDLES.map((handle) => (
                  <g key={handle.id} style={{ cursor: handle.cursor }}>
                    <circle
                      data-resize-handle={handle.id}
                      cx={selectionBox.x + selectionBox.width * handle.x}
                      cy={selectionBox.y + selectionBox.height * handle.y}
                      r={12 / camera.zoom}
                      fill="transparent"
                      stroke="transparent"
                      style={{ pointerEvents: "all" }}
                    />
                    <circle
                      cx={selectionBox.x + selectionBox.width * handle.x}
                      cy={selectionBox.y + selectionBox.height * handle.y}
                      r={5 / camera.zoom}
                      fill="#fff"
                      stroke="#715ed5"
                      strokeWidth={1.4 / camera.zoom}
                      pointerEvents="none"
                    />
                  </g>
                ))}
                <g style={{ cursor: "grab" }}>
                  <circle
                    data-rotate-handle="true"
                    cx={selectionBox.x + selectionBox.width / 2}
                    cy={selectionBox.y - 25 / camera.zoom}
                    r={12 / camera.zoom}
                    fill="transparent"
                    stroke="transparent"
                    style={{ pointerEvents: "all" }}
                  />
                  <circle
                    cx={selectionBox.x + selectionBox.width / 2}
                    cy={selectionBox.y - 25 / camera.zoom}
                    r={5 / camera.zoom}
                    fill="#fff"
                    stroke="#715ed5"
                    strokeWidth={1.4 / camera.zoom}
                    pointerEvents="none"
                  />
                </g>
                {selectedIds.length === 1 && elements.find((element) => element.id === selectedIds[0])?.type === "arrow" && (() => {
                  const arrow = elements.find((element) => element.id === selectedIds[0]) as ShapeElement;
                  const curve = arrow.curve ?? { x: arrow.x + arrow.width / 2, y: arrow.y + arrow.height / 2 };
                  return <g style={{ cursor: "move" }}>
                    <circle data-curve-handle={arrow.id} cx={curve.x} cy={curve.y} r={11 / camera.zoom} fill="transparent" stroke="transparent" style={{ pointerEvents: "all" }} />
                    <circle cx={curve.x} cy={curve.y} r={4 / camera.zoom} fill="#fff" stroke="#2387a5" strokeWidth={1.5 / camera.zoom} pointerEvents="none" />
                  </g>;
                })()}
              </g>
            )}
            {marquee && (
              <rect
                x={marquee.x}
                y={marquee.y}
                width={marquee.width}
                height={marquee.height}
                fill="rgb(111 89 217 / 10%)"
                stroke="#715ed5"
                strokeWidth={1 / camera.zoom}
                strokeDasharray={`${4 / camera.zoom} ${4 / camera.zoom}`}
                pointerEvents="none"
              />
            )}
          </g>
        </svg>
        {textDraft && (
          <textarea
            className="native-text-editor"
            style={textStyle}
            value={textValue}
            aria-label="Type text for the canvas"
            placeholder="Type something…"
            autoFocus
            onChange={(event) => { textValueRef.current = event.target.value; setTextValue(event.target.value); }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); commitText(); }
              if (event.key === "Escape") { textDraftRef.current = null; setTextDraft(null); }
            }}
            onBlur={commitText}
          />
        )}
        {!loaded && <div className="native-loading">Opening your canvas…</div>}
        {loaded && elements.length === 0 && <div className="native-empty-hint">Choose a tool and start sketching</div>}
        <div className="native-zoom-controls" aria-label="Canvas zoom controls">
          <button type="button" aria-label="Rotate canvas counterclockwise" title="Rotate canvas counterclockwise" onClick={() => setCamera((current) => ({ ...current, rotation: (current.rotation ?? 0) - 15 }))}>↶</button>
          <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => zoomBy(0.85)}>−</button>
          <span>{Math.round(camera.zoom * 100)}%</span>
          <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => zoomBy(1.18)}>+</button>
          <button type="button" aria-label="Rotate canvas clockwise" title="Rotate canvas clockwise" onClick={() => setCamera((current) => ({ ...current, rotation: (current.rotation ?? 0) + 15 }))}>↷</button>
          <button type="button" className="native-reset-zoom" onClick={() => setCamera({ x: 0, y: 0, zoom: 1, rotation: 0 })}>Reset</button>
        </div>
        {minimapOpen && <div className="native-minimap" aria-label="Canvas minimap">
          <header><span>Overview</span><button type="button" aria-label="Close minimap" onClick={() => setMinimapOpen(false)}>×</button></header>
          <svg viewBox={`0 0 ${minimapWidth} ${minimapHeight}`} onPointerDown={jumpFromMinimap} role="button" aria-label="Click to jump to an area of the canvas">
            <rect width={minimapWidth} height={minimapHeight} rx="5" fill={effectiveBackground} />
            <g transform={`translate(${minimapOffsetX} ${minimapOffsetY}) scale(${minimapScale})`} pointerEvents="none">
              {elements.map((element) => <ElementView key={`map-${element.id}`} element={element} darkMode={darkMode} onToggleForm={toggleForm} onEditCell={editTableCell} onEditSticky={editSticky} />)}
            </g>
            {(() => {
              const rect = svgRef.current?.getBoundingClientRect();
              if (!rect) return null;
              const viewWidth = rect.width / camera.zoom;
              const viewHeight = rect.height / camera.zoom;
              const worldLeft = -camera.x / camera.zoom;
              const worldTop = -camera.y / camera.zoom;
              return <rect
                x={minimapOffsetX + worldLeft * minimapScale}
                y={minimapOffsetY + worldTop * minimapScale}
                width={viewWidth * minimapScale}
                height={viewHeight * minimapScale}
                fill="rgb(111 89 217 / 8%)"
                stroke="#715ed5"
                strokeWidth="1.5"
                pointerEvents="none"
              />;
            })()}
          </svg>
        </div>}
        {!minimapOpen && <button type="button" className="native-minimap-toggle" onClick={() => setMinimapOpen(true)}>Overview</button>}
        <div className="native-save-status" role="status">{saveNotice}</div>
      </div>
    </main>
  );
}

function ToolGlyph({ tool }: { tool: Tool }) {
  switch (tool) {
    case "select": return <svg viewBox="0 0 24 24"><path d="M6 3l12 10-6 .7-2.7 6.1L6 3Z" /></svg>;
    case "draw": return <svg viewBox="0 0 24 24"><path d="M4 18c5-10 7 5 16-11" /></svg>;
    case "rectangle": return <svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="14" rx="1" /></svg>;
    case "diamond": return <svg viewBox="0 0 24 24"><path d="m12 3 9 9-9 9-9-9 9-9Z" /></svg>;
    case "ellipse": return <svg viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="8" ry="7" /></svg>;
    case "line": return <svg viewBox="0 0 24 24"><path d="M5 18 19 6" /></svg>;
    case "arrow": return <svg viewBox="0 0 24 24"><path d="M4 18 19 6m-7 0h7v7" /></svg>;
    case "text": return <svg viewBox="0 0 24 24"><path d="M4 6h16M12 6v13m-4 0h8" /></svg>;
    case "erase": return <svg viewBox="0 0 24 24"><path d="m6 15 8-9a2 2 0 0 1 3 0l3 3a2 2 0 0 1 0 3l-8 9H8l-4-4a2 2 0 0 1 0-3l2-2Z" /><path d="m8 11 8 8" /></svg>;
    case "pan": return <svg viewBox="0 0 24 24"><path d="M8 11V5a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v7-3a1.5 1.5 0 0 1 3 0v6c0 4-2 7-6 7h-2c-2 0-3-1-4-2l-4-4a1.5 1.5 0 0 1 2-2l3 2" /></svg>;
  }
}
