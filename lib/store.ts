"use client";
import { useSyncExternalStore } from "react";
import { METHODS, PARAMS, SETTINGS } from "./defaults";
import { localDate, showDate, uid } from "./calc";
import type { Bake, BrandNote, Formula, Method, Param, Photo, PhotoBlobs, PhotoKind, Recipe, Settings } from "./types";

/** Everything except photo files is held in memory and mirrored to IndexedDB. */
export type Tables = {
  recipes: Recipe[];
  bakes: Bake[];
  photos: Photo[];
  params: Param[];
  methods: Method[];
  brands: BrandNote[];
};
export type State = Tables & { status: "loading" | "ready" | "failed"; settings: Settings; saveError: string };
export type TableName = keyof Tables;

export const TABLES: TableName[] = ["recipes", "bakes", "photos", "params", "methods", "brands"];
const EMPTY: State = {
  status: "loading", saveError: "", settings: SETTINGS,
  recipes: [], bakes: [], photos: [], params: [], methods: [], brands: [],
};

let state = EMPTY;
const listeners = new Set<() => void>();
function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useStore = () => useSyncExternalStore(subscribe, () => state, () => EMPTY);
export const getState = () => state;

/* ---------- IndexedDB ---------- */

let dbp: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  return (dbp ??= new Promise((resolve, reject) => {
    const r = indexedDB.open("cheedi-daana", 1);
    r.onupgradeneeded = () => {
      for (const t of [...TABLES, "blobs", "settings"]) r.result.createObjectStore(t, { keyPath: "id" });
    };
    r.onsuccess = () => {
      r.result.onversionchange = () => r.result.close();
      r.result.onclose = () => { dbp = null; };
      resolve(r.result);
    };
    r.onerror = () => { dbp = null; reject(r.error); };
  }));
}

export async function tx<T>(
  stores: string[], mode: IDBTransactionMode, run: (get: (s: string) => IDBObjectStore) => IDBRequest<T> | void,
): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(stores, mode);
    const req = run((s) => t.objectStore(s));
    t.oncomplete = () => resolve(req ? req.result : (undefined as T));
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error ?? new Error("Storage was interrupted"));
  });
}

const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("cheedi-daana");

async function write(stores: string[], run: (get: (s: string) => IDBObjectStore) => void) {
  try {
    await tx(stores, "readwrite", run);
    if (state.saveError) set({ saveError: "" });
    channel?.postMessage("changed");
  } catch (e) {
    const full = e instanceof DOMException && e.name === "QuotaExceededError";
    set({
      saveError: full
        ? "Your phone is out of storage, so the last change was not saved. Free some space and try again."
        : "The last change was not saved. Reload the app and try again.",
    });
    throw e;
  }
}

export async function load() {
  try {
    const [settings, ...rows] = await Promise.all([
      tx<Settings | undefined>(["settings"], "readonly", (s) => s("settings").get("settings")),
      ...TABLES.map((t) => tx<unknown[]>([t], "readonly", (s) => s(t).getAll())),
    ]);
    const data = Object.fromEntries(TABLES.map((t, i) => [t, rows[i]])) as unknown as Tables;
    if (!settings) {
      // First run. Rows have fixed ids, so seeding twice is harmless.
      await tx(["settings", "params", "methods"], "readwrite", (s) => {
        s("settings").put(SETTINGS);
        PARAMS.forEach((p) => s("params").put(p));
        METHODS.forEach((m) => s("methods").put(m));
      });
      data.params = PARAMS;
      data.methods = METHODS;
    }
    set({ ...data, settings: { ...SETTINGS, ...settings }, status: "ready" });
  } catch {
    set({ status: "failed" });
  }
}
if (channel) channel.onmessage = () => void load();

export function put<K extends TableName>(table: K, row: Tables[K][number]) {
  const rows = state[table] as { id: string }[];
  const i = rows.findIndex((r) => r.id === row.id);
  set({ [table]: i < 0 ? [...rows, row] : rows.map((r) => (r.id === row.id ? row : r)) } as Partial<State>);
  return write([table], (s) => void s(table).put(row)).catch(() => {});
}
export function remove(table: TableName, id: string) {
  set({ [table]: (state[table] as { id: string }[]).filter((r) => r.id !== id) } as Partial<State>);
  return write([table], (s) => void s(table).delete(id)).catch(() => {});
}
export function saveSettings(patch: Partial<Settings>) {
  const settings = { ...state.settings, ...patch };
  set({ settings });
  return write(["settings"], (s) => void s("settings").put(settings)).catch(() => {});
}

/* ---------- recipes and bakes ---------- */

export const master = (r: Recipe) => r.versions[r.versions.length - 1];

export function saveRecipe(r: { id?: string; name: string; notes: string; formula: Formula; note?: string }): Recipe {
  const now = Date.now();
  const old = state.recipes.find((x) => x.id === r.id);
  const versions = old?.versions ?? [];
  const last = versions[versions.length - 1];
  const changed = !last || JSON.stringify(last.formula) !== JSON.stringify(r.formula);
  const recipe: Recipe = {
    id: old?.id ?? uid(),
    name: r.name.trim(),
    notes: r.notes,
    createdAt: old?.createdAt ?? now,
    updatedAt: now,
    versions: changed
      ? [...versions, { n: (last?.n ?? 0) + 1, formula: r.formula, savedAt: now, note: r.note ?? (last ? "Edited" : "First version") }]
      : versions,
  };
  void put("recipes", recipe);
  // Ask the browser not to evict our data under storage pressure.
  void navigator.storage?.persist?.().catch(() => {});
  return recipe;
}

/** Log a bake for today with its own copy of the recipe, and return its id. */
export function startBake(r: Recipe, formula: Formula): string {
  const now = Date.now(), id = uid();
  void put("bakes", {
    id, recipeId: r.id, recipeName: r.name, version: master(r).n, date: localDate(), formula: structuredClone(formula),
    change: "", why: "", values: {}, comments: "", nextTime: "", createdAt: now, updatedAt: now,
  });
  return id;
}

/** Start a new bake today from a past one. Ratings, notes and photos start empty. */
export function copyBake(b: Bake): string {
  const now = Date.now(), id = uid();
  void put("bakes", {
    id, recipeId: b.recipeId, recipeName: b.recipeName, version: b.version, copiedFrom: b.id, date: localDate(),
    formula: structuredClone(b.formula), change: "", why: "", values: {}, comments: "", nextTime: "", createdAt: now, updatedAt: now,
  });
  return id;
}

/** What a bake should be compared with: the bake it was copied from, or else its master recipe. */
export function startedFrom(b: Bake, s: Pick<State, "bakes" | "recipes">): { formula: Formula; label: string } | null {
  const source = s.bakes.find((x) => x.id === b.copiedFrom);
  if (source) return { formula: source.formula, label: `the ${showDate(source.date)} bake` };
  const v = s.recipes.find((r) => r.id === b.recipeId)?.versions.find((x) => x.n === b.version);
  return v ? { formula: v.formula, label: "the master" } : null;
}

export const updateBake = (id: string, patch: Partial<Bake>) => {
  const b = state.bakes.find((x) => x.id === id);
  if (b) void put("bakes", { ...b, ...patch, updatedAt: Date.now() });
};

export function deleteBake(id: string) {
  const ids = state.photos.filter((p) => p.bakeId === id).map((p) => p.id);
  set({ bakes: state.bakes.filter((b) => b.id !== id), photos: state.photos.filter((p) => p.bakeId !== id) });
  ids.forEach(forget);
  return write(["bakes", "photos", "blobs"], (s) => {
    s("bakes").delete(id);
    ids.forEach((p) => { s("photos").delete(p); s("blobs").delete(p); });
  }).catch(() => {});
}

/** Recipes and bakes added since the last download, or since the reminder was put off. */
export function unsavedCount({ recipes, bakes, settings }: Pick<State, "recipes" | "bakes" | "settings">): number {
  const since = Math.max(settings.lastBackup ?? 0, settings.remindedAt ?? 0);
  return [...recipes, ...bakes].filter((x) => x.createdAt > since).length;
}

/** Newest first. */
export const sortBakes = (b: Bake[]) => [...b].sort((x, y) => y.date.localeCompare(x.date) || y.createdAt - x.createdAt);

/* ---------- photos ---------- */

async function shrink(img: HTMLImageElement, max: number, quality: number): Promise<Blob> {
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.naturalWidth * k));
  c.height = Math.max(1, Math.round(img.naturalHeight * k));
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("Could not read photo"))), "image/jpeg", quality));
}

export async function addPhoto(bakeId: string, file: File, kind: PhotoKind) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const full = await shrink(img, 1600, 0.82);
    const thumb = await shrink(img, 320, 0.75);
    const photo: Photo = { id: uid(), bakeId, kind, createdAt: Date.now() };
    await write(["photos", "blobs"], (s) => {
      s("photos").put(photo);
      s("blobs").put({ id: photo.id, full, thumb } satisfies PhotoBlobs);
    });
    set({ photos: [...state.photos.filter((p) => p.id !== photo.id), photo] });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function removePhoto(id: string) {
  set({ photos: state.photos.filter((p) => p.id !== id) });
  forget(id);
  return write(["photos", "blobs"], (s) => { s("photos").delete(id); s("blobs").delete(id); }).catch(() => {});
}

const urls = new Map<string, Promise<string>>();
export function photoUrl(id: string, size: "full" | "thumb"): Promise<string> {
  const key = `${id}:${size}`;
  let u = urls.get(key);
  if (!u) {
    u = tx<PhotoBlobs | undefined>(["blobs"], "readonly", (s) => s("blobs").get(id)).then((b) => {
      if (!b) throw new Error("Photo missing");
      return URL.createObjectURL(b[size]);
    });
    u.catch(() => urls.delete(key));
    urls.set(key, u);
  }
  return u;
}
function forget(id: string) {
  for (const size of ["full", "thumb"]) {
    urls.get(`${id}:${size}`)?.then(URL.revokeObjectURL, () => {});
    urls.delete(`${id}:${size}`);
  }
}

/* ---------- backup ---------- */

const toDataUrl = (b: Blob) =>
  new Promise<string>((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result as string);
    r.onerror = () => no(r.error);
    r.readAsDataURL(b);
  });

export async function photoFiles(id: string): Promise<{ full: string; thumb: string } | null> {
  const b = await tx<PhotoBlobs | undefined>(["blobs"], "readonly", (s) => s("blobs").get(id));
  return b ? { full: await toDataUrl(b.full), thumb: await toDataUrl(b.thumb) } : null;
}

/** Reads the downloaded web page, or the plain JSON backups made by earlier versions. */
function parseBackup(text: string) {
  if (!text.trimStart().startsWith("<")) return JSON.parse(text);
  const doc = new DOMParser().parseFromString(text, "text/html"); // inert: nothing in it runs or loads
  const data = JSON.parse(doc.getElementById("cheedi-daana")?.textContent ?? "null");
  if (data) data.blobs = [...doc.querySelectorAll<HTMLImageElement>("img[data-photo]")].map((i) => ({
    id: i.dataset.photo, full: i.getAttribute("src"), thumb: i.dataset.thumb,
  }));
  return data;
}

function fromDataUrl(u: string): Blob {
  const m = /^data:(image\/[\w.+-]+);base64,(.*)$/.exec(u);
  if (!m) throw new Error("Bad photo in backup");
  return new Blob([Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0))], { type: m[1] });
}

/** Adds the backup to what is here. When both have an item, the newer edit wins. */
export async function importBackup(file: File): Promise<{ recipes: number; bakes: number }> {
  const data = parseBackup(await file.text());
  const ok = data?.app === "cheedi-daana" && data.format === 1 &&
    [...TABLES, "blobs"].every((t) => Array.isArray(data[t]) && data[t].every((r: { id?: unknown }) => typeof r?.id === "string")) &&
    data.recipes.every((r: Recipe) => r.versions?.length && r.versions.every((v) => Array.isArray(v.formula?.stages) && Array.isArray(v.formula?.steps))) &&
    data.bakes.every((b: Bake) => typeof b.date === "string" && Array.isArray(b.formula?.stages) && Array.isArray(b.formula?.steps) && b.values);
  if (!ok) throw new Error("Not a Cheedi Daana backup");
  const blobs: PhotoBlobs[] = data.blobs.map((b: { id: string; full: string; thumb: string }) => ({
    id: b.id, full: fromDataUrl(b.full), thumb: fromDataUrl(b.thumb),
  }));
  const wasEmpty = !state.recipes.length && !state.bakes.length;
  await write([...TABLES, "blobs"], (s) => {
    for (const t of TABLES)
      for (const row of data[t] as { id: string; updatedAt?: number }[]) {
        const mine = (state[t] as { id: string; updatedAt?: number }[]).find((r) => r.id === row.id);
        if (!mine || (mine.updatedAt ?? 0) <= (row.updatedAt ?? 0)) s(t).put(row);
      }
    blobs.forEach((b) => s("blobs").put(b));
  });
  await load();
  // On a fresh phone the file itself is the latest download, so do not ask for another straight away.
  if (wasEmpty && typeof data.exportedAt === "number") await saveSettings({ lastBackup: data.exportedAt });
  return { recipes: data.recipes.length, bakes: data.bakes.length };
}
