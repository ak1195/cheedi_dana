import type { Formula, Ingredient, Kind, Method, Stage, Unit } from "./types.ts";

/** Works without HTTPS, unlike crypto.randomUUID. */
export function uid(): string {
  const b = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

/* ---------- units ---------- */

const GRAMS = { g: 1, kg: 1000, oz: 28.349523125, lb: 453.59237 } as const;
const ML = { ml: 1, tsp: 5, tbsp: 15, cup: 240 } as const;
export const UNITS: Unit[] = ["g", "kg", "oz", "lb", "ml", "tsp", "tbsp", "cup"];

/** Approximate g/ml, used only when converting to or from spoons, cups and ml. */
export const DENSITY: Record<Kind, number> = {
  flour: 0.5, gluten: 0.6, water: 1, milk: 1.03, curd: 1.03, yeast: 0.63, salt: 1.2,
  sugar: 0.85, honey: 1.42, oil: 0.92, butter: 0.96, seeds: 0.6, other: 1,
};
/** Approximate share of each ingredient that is water. */
const WATER: Partial<Record<Kind, number>> = { water: 1, milk: 0.87, curd: 0.85, honey: 0.17, butter: 0.16 };

const gramsPer = (unit: Unit, kind: Kind) =>
  unit in GRAMS ? GRAMS[unit as keyof typeof GRAMS] : ML[unit as keyof typeof ML] * DENSITY[kind];
export const isVolume = (u: Unit) => u in ML;
export const toGrams = (n: number, unit: Unit, kind: Kind) => n * gramsPer(unit, kind);
export const fromGrams = (g: number, unit: Unit, kind: Kind) => g / gramsPer(unit, kind);
/** Kitchen measures, such as "⅓ cup + 2 tsp". Rounded to what a spoon can measure. */
export function cupsAndSpoons(g: number, kind: Kind): string {
  const ml = g / DENSITY[kind];
  const spoon = (x: number, size: number, step: number) => {
    const n = Math.round(x / size / step) * step, whole = Math.floor(n);
    const part = ["", "⅛", "¼", "⅜", "½", "⅝", "¾", "⅞"][Math.round((n - whole) * 8)];
    return n ? `${whole || ""}${part} ${size === 15 ? "tbsp" : "tsp"}` : "";
  };
  if (ml < 14) return spoon(ml, 5, 1 / 8) || (g > 0 ? "tiny pinch" : "0");
  if (ml < 56) return spoon(ml, 15, 1 / 2);
  const cups = (ml + 3) / 240, whole = Math.floor(cups);
  const [size, mark] = ([[3 / 4, "¾"], [2 / 3, "⅔"], [1 / 2, "½"], [1 / 3, "⅓"], [1 / 4, "¼"], [0, ""]] as const).find(([x]) => cups - whole >= x)!;
  const rest = Math.max(0, ml - (whole + size) * 240);
  const extra = rest < 14 ? spoon(rest, 5, 1 / 2) : spoon(rest, 15, 1 / 2);
  return `${whole || ""}${mark} ${whole + size > 1 ? "cups" : "cup"}${extra && ` + ${extra}`}`;
}

export const cToF = (c: number) => (c * 9) / 5 + 32;
export const fToC = (f: number) => ((f - 32) * 5) / 9;

export function guessKind(name: string): Kind {
  const n = name.toLowerCase();
  const rules: [RegExp, Kind][] = [
    [/gluten/, "gluten"], [/buttermilk|chaas/, "milk"], [/seed|oats|walnut|almond|\btil\b/, "seeds"],
    [/flour|atta|maida|ragi|jowar|bajra|\brye\b|semolina|sooji/, "flour"],
    [/water/, "water"], [/milk powder/, "other"], [/milk/, "milk"], [/curd|yog|dahi/, "curd"], [/yeast/, "yeast"],
    [/salt|namak/, "salt"], [/honey|molasses|syrup/, "honey"], [/sugar|jaggery|gur\b/, "sugar"],
    [/butter|ghee/, "butter"], [/oil/, "oil"],
  ];
  return rules.find(([re]) => re.test(n))?.[1] ?? "other";
}

/* ---------- formula ---------- */

export const allIngredients = (f: Formula): Ingredient[] => f.stages.flatMap((s) => s.ingredients);
const sum = (list: Ingredient[], w: (i: Ingredient) => number = () => 1) =>
  list.reduce((t, i) => t + i.grams * w(i), 0);

export function totals(f: Formula) {
  const list = allIngredients(f);
  const flour = sum(list.filter((i) => i.kind === "flour"));
  const water = sum(list, (i) => WATER[i.kind] ?? 0);
  return { flour, water, dough: sum(list), hydration: flour ? (water / flour) * 100 : null };
}

export const scaleFormula = (f: Formula, factor: number): Formula => ({
  ...f,
  stages: f.stages.map((s) => ({
    ...s,
    ingredients: s.ingredients.map((i) => ({ ...i, grams: i.grams * factor })),
  })),
});

const norm = (s: string) => s.trim().toLowerCase();

/** Total grams per ingredient name, across every stage. */
export function byName(f: Formula) {
  const m = new Map<string, { name: string; grams: number; brands: string[] }>();
  for (const i of allIngredients(f)) {
    const k = norm(i.name);
    if (!k) continue;
    const e = m.get(k) ?? { name: i.name.trim(), grams: 0, brands: [] };
    e.grams += i.grams;
    const b = i.brand?.trim();
    if (b && !e.brands.some((x) => norm(x) === norm(b))) e.brands.push(b);
    m.set(k, e);
  }
  return m;
}

/** `basis` is "flour", "dough" or an ingredient name. */
export function basisGrams(f: Formula, basis: string): number {
  const t = totals(f);
  if (basis === "flour") return t.flour;
  if (basis === "dough") return t.dough;
  return byName(f).get(norm(basis.replace(/^i:/, "")))?.grams ?? 0;
}

/* ---------- methods ---------- */

const EPS = 1e-6;

/** Pull `grams` of the given kind out of `from`, proportionally across matching lines. */
function take(from: Ingredient[], kind: Kind, grams: number): Ingredient[] {
  const lines = from.filter((i) => i.kind === kind);
  const have = sum(lines);
  const share = have > 0 ? Math.min(1, grams / have) : 0;
  if (share <= 0) return [];
  return lines.map((i) => {
    const g = i.grams * share;
    i.grams -= g;
    return { ...i, id: uid(), grams: g };
  });
}

/** Add up lines that are the same ingredient, type and brand. */
function combine(list: Ingredient[]): Ingredient[] {
  const pool: Ingredient[] = [];
  for (const i of list) {
    const same = pool.find(
      (p) => norm(p.name) === norm(i.name) && p.kind === i.kind && norm(p.brand ?? "") === norm(i.brand ?? ""),
    );
    if (same && i.name.trim()) same.grams += i.grams;
    else pool.push({ ...i });
  }
  return pool;
}

/** Drop a prep stage but keep its ingredients, adding them to the final dough. */
export function removeStage(f: Formula, id: string, noPrepMethod: string): Formula {
  const gone = f.stages.find((s) => s.id === id);
  const stages = f.stages
    .filter((s) => s.id !== id)
    .map((s) => (s.type === "main" && gone ? { ...s, ingredients: combine([...s.ingredients, ...gone.ingredients]) } : s));
  return { ...f, stages, method: stages.some((s) => s.type === "prep") ? f.method : noPrepMethod };
}

/** Re-split a formula's stages for a method. Overall quantities never change. */
export function applyMethod(f: Formula, m: Method): Formula {
  const pool = combine(allIngredients(f));
  const order = (i: Ingredient) => (i.kind === "flour" ? 0 : i.kind === "water" ? 1 : 2);
  pool.sort((a, b) => order(a) - order(b));
  const flour = sum(pool.filter((i) => i.kind === "flour"));
  const oldMain = f.stages.find((s) => s.type === "main");
  const preps: Stage[] = m.preps.map((p) => {
    const g = (flour * p.flourPct) / 100;
    return {
      id: uid(), name: p.name, type: "prep", minutes: p.minutes, tempC: p.tempC,
      ingredients: [
        ...take(pool, "flour", g),
        ...take(pool, "water", (g * p.waterPct) / 100),
        ...take(pool, "yeast", (g * p.yeastPct) / 100),
      ],
    };
  });
  const main: Stage = {
    id: oldMain?.id ?? uid(), name: oldMain?.name ?? "Final dough", type: "main",
    minutes: oldMain?.minutes ?? null, tempC: oldMain?.tempC ?? null, note: oldMain?.note,
    // Keep lines the user left at zero, drop only those a prep stage used up.
    ingredients: pool.filter((i) => i.grams > EPS || !preps.some((s) => s.ingredients.some((x) => norm(x.name) === norm(i.name)))),
  };
  return { ...f, method: m.name, stages: [...preps, main] };
}

/* ---------- comparing ---------- */

export type Change = { label: string; from: string; to: string };
/** Filling in a brand that was never recorded is new information, not a change to the bread. */
export const realChanges = (list: Change[]) => list.filter((c) => c.from !== "not set" && c.to !== "not set").length;

export function num(n: number, digits = 2): string {
  const r = Number(n.toFixed(digits));
  return String(Object.is(r, -0) ? 0 : r);
}
export function duration(min: number | null): string {
  if (min == null) return "—";
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return [h ? `${h} h` : "", m || !h ? `${m} min` : ""].filter(Boolean).join(" ");
}
export const temp = (c: number | null, u: "C" | "F") =>
  c == null ? "—" : `${Math.round(u === "F" ? cToF(c) : c)}°${u}`;

/** Such as "8 h at 24°C", or empty when neither is set. */
export const timing = (x: { minutes: number | null; tempC: number | null }, u: "C" | "F") =>
  [x.minutes != null && duration(x.minutes), x.tempC != null && temp(x.tempC, u)].filter(Boolean).join(" at ");

/** What differs between two formulas, ignoring batch size. */
export function diffFormula(a: Formula, b: Formula, unit: "C" | "F" = "C"): Change[] {
  const out: Change[] = [];
  const push = (label: string, from: string, to: string) => {
    if (from !== to) out.push({ label, from, to });
  };
  if (norm(a.method) !== norm(b.method)) push("Method", a.method, b.method);

  const A = byName(a), B = byName(b);
  const fa = totals(a).flour, fb = totals(b).flour;
  for (const k of new Set([...A.keys(), ...B.keys()])) {
    const x = A.get(k), y = B.get(k);
    const px = x && fa ? (x.grams / fa) * 100 : 0;
    const py = y && fb ? (y.grams / fb) * 100 : 0;
    const label = (y ?? x)!.name;
    if (Math.abs(px - py) >= 0.05) push(label, x ? `${num(px, 2)}%` : "none", y ? `${num(py, 2)}%` : "none");
    if (x && y) {
      const bx = x.brands.map(norm).sort().join(), by = y.brands.map(norm).sort().join();
      if (bx !== by) push(`${label} brand`, x.brands.join(", ") || "not set", y.brands.join(", ") || "not set");
    }
  }

  const timed = (f: Formula) => {
    const m = new Map<string, { name: string; minutes: number | null; tempC: number | null; share: number | null }>();
    const flour = totals(f).flour;
    const add = (name: string, minutes: number | null, tempC: number | null, share: number | null) => {
      let k = norm(name), i = 2;
      while (m.has(k)) k = `${norm(name)} ${i++}`;
      m.set(k, { name, minutes, tempC, share });
    };
    for (const s of f.stages)
      if (s.type === "prep")
        add(s.name, s.minutes, s.tempC, flour ? (sum(s.ingredients.filter((i) => i.kind === "flour")) / flour) * 100 : 0);
    for (const s of f.steps) add(s.name, s.minutes, s.tempC, null);
    return m;
  };
  const S = timed(a), T = timed(b);
  for (const k of new Set([...S.keys(), ...T.keys()])) {
    const x = S.get(k), y = T.get(k);
    if (!x || !y) {
      push((y ?? x)!.name, x ? "included" : "none", y ? "included" : "none");
      continue;
    }
    push(`${y.name} time`, duration(x.minutes), duration(y.minutes));
    push(`${y.name} temperature`, temp(x.tempC, unit), temp(y.tempC, unit));
    if (x.share != null && y.share != null && Math.abs(x.share - y.share) >= 0.5)
      push(`Flour in ${y.name}`, `${num(x.share, 0)}%`, `${num(y.share, 0)}%`);
  }
  return out;
}

/* ---------- dates ---------- */

export function localDate(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function showDate(iso: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, opts);
}
