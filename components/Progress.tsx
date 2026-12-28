"use client";
import { useEffect, useRef, useState } from "react";
import { byName, diffFormula, duration, num, realChanges, showDate, temp, totals } from "@/lib/calc";
import { master, sortBakes, useStore } from "@/lib/store";
import type { Bake, Formula, Param, Settings } from "@/lib/types";
import { BakeRow } from "./BakeRow";
import { paramsFor } from "./BakePage";
import { goBack } from "./nav";
import { weight } from "./Recipes";
import { Field, go, Head, PhotoImg, Section, showValue, swap, toShown } from "./ui";

const MAX_POINTS = 30;

export function Progress({ id }: { id?: string }) {
  const { bakes, recipes, params, settings } = useStore();
  const all = sortBakes(bakes);
  // Deleted recipes stay listed for as long as they have bakes.
  const names = new Map<string, string>(all.map((b) => [b.recipeId, recipes.find((r) => r.id === b.recipeId)?.name ?? `${b.recipeName} (deleted)`]));
  const rid = id && names.has(id) ? id : all[0]?.recipeId;
  const [pid, setPid] = useState("overall");
  const [picked, setPicked] = useState<string[]>([]);
  const list = all.filter((b) => b.recipeId === rid);
  const options = paramsFor(params, list);
  const p = options.find((x) => x.id === pid) ?? options[0];
  if (!rid || !p) return <><Head title="Progress" /><p className="hint">Log and rate a few bakes, and you will see here how your bread is changing.</p></>;
  const rated = list.filter((b) => b.values[p.id] != null).reverse();
  const best = [...list].filter((b) => b.values.overall != null).sort((a, b) => b.values.overall - a.values.overall)[0];
  const toggle = (x: string) => setPicked(picked.includes(x) ? picked.filter((y) => y !== x) : [...picked, x].slice(-3));
  return (
    <>
      <Head title="Progress" />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Recipe"><select value={rid} onChange={(e) => { setPicked([]); swap(`progress/${e.target.value}`); }}>{[...names].map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field>
        <Field label="Show"><select value={p.id} onChange={(e) => setPid(e.target.value)}>{options.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
      </div>
      <div className="card mt-4">
        <div className="flex items-center justify-between gap-3"><h2>{p.name}</h2>{best && <button className="btn btn-text !min-h-10 !p-0" onClick={() => go(`bake/${best.id}`)}>Best: {showDate(best.date)}</button>}</div>
        {rated.length ? <Chart key={`${rid}${p.id}`} bakes={rated.slice(-MAX_POINTS)} param={p} settings={settings} /> : <p className="hint mt-2">No bakes have this recorded yet.</p>}
        {rated.length > MAX_POINTS && <p className="hint mt-1">Showing the latest {MAX_POINTS} of {rated.length}.</p>}
      </div>
      <Section title="All bakes" hint={list.length > 1 ? "Tick two or three to compare them side by side." : undefined}>
        <div className="card rows !py-1">
          {list.map((b) => <BakeRow key={b.id} bake={b} hideName {...(list.length > 1 ? { picked: picked.includes(b.id), onPick: () => toggle(b.id) } : {})} />)}
        </div>
      </Section>
      {picked.length > 0 && (
        <div className="sticky bottom-20 z-10 mt-4"><button className="btn btn-main w-full shadow-lg disabled:!opacity-100" disabled={picked.length < 2}
          onClick={() => go(`compare/${all.filter((b) => picked.includes(b.id)).reverse().map((b) => b.id).join("/")}`)}>{picked.length < 2 ? "Pick one more to compare" : `Compare ${picked.length} bakes`}</button></div>
      )}
    </>
  );
}

function Chart({ bakes, param: p, settings }: { bakes: Bake[]; param: Param; settings: Settings }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(320);
  const [sel, setSel] = useState(bakes.length - 1);
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setW(Math.max(200, e.contentRect.width)));
    o.observe(box.current!);
    return () => o.disconnect();
  }, []);
  const H = 190, L = 34, R = 12, T = 12, B = 26;
  const vals = bakes.map((b) => toShown(p, b.values[p.id], settings));
  let lo = 1, hi = 5;
  if (p.type === "number") {
    lo = Math.min(...vals); hi = Math.max(...vals);
    const pad = (hi - lo) * 0.15 || Math.max(1, Math.abs(hi) * 0.1);
    lo = Math.max(0, lo - pad); hi += pad;
  }
  const x = (i: number) => (bakes.length === 1 ? (L + w - R) / 2 : L + 8 + (i * (w - L - R - 16)) / (bakes.length - 1));
  const y = (v: number) => T + ((hi - v) / (hi - lo)) * (H - T - B);
  const ticks = p.type === "number" ? [lo, (lo + hi) / 2, hi] : [1, 2, 3, 4, 5];
  const s = Math.min(sel, bakes.length - 1), b = bakes[s];
  const pick = (clientX: number) => {
    const at = clientX - box.current!.getBoundingClientRect().left;
    setSel(bakes.reduce((m, _, i) => (Math.abs(x(i) - at) < Math.abs(x(m) - at) ? i : m), 0));
  };
  return (
    <>
      <div ref={box} className="mt-2" onPointerDown={(e) => pick(e.clientX)} onPointerMove={(e) => pick(e.clientX)}>
        <svg width={w} height={H} className="block max-w-full touch-pan-y" role="img" aria-label={`${p.name} over ${bakes.length} bakes, latest ${showValue(p, bakes[bakes.length - 1].values[p.id], settings)}. Every bake is listed below.`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={L} x2={w - R} y1={y(t)} y2={y(t)} stroke={p.type === "balance" && t === 3 ? "var(--accent)" : "var(--line)"} />
              <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize="13" fill="var(--muted)" className="tnum">{num(t, hi - lo < 10 ? 1 : 0)}</text>
            </g>
          ))}
          <line x1={x(s)} x2={x(s)} y1={T} y2={H - B} stroke="var(--muted)" strokeDasharray="3 3" />
          <polyline points={vals.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" stroke="var(--grain)" strokeWidth="2" strokeLinejoin="round" />
          {vals.map((v, i) => <circle key={bakes[i].id} cx={x(i)} cy={y(v)} r={i === s ? 7 : 4.5} fill="var(--grain)" stroke="var(--surface)" strokeWidth="2" />)}
          <text x={x(0)} y={H - 6} fontSize="13" fill="var(--muted)" textAnchor={bakes.length === 1 ? "middle" : "start"} dx={bakes.length === 1 ? 0 : -8}>{showDate(bakes[0].date)}</text>
          {bakes.length > 1 && <text x={w - R} y={H - 6} fontSize="13" fill="var(--muted)" textAnchor="end">{showDate(bakes[bakes.length - 1].date)}</text>}
        </svg>
      </div>
      {(p.low || p.high) && <p className="hint">1 is {p.low.toLowerCase() || "low"}, 5 is {p.high.toLowerCase() || "high"}{p.type === "balance" && ", 3 is just right"}.</p>}
      <button onClick={() => go(`bake/${b.id}`)} className="mt-2 w-full rounded-xl bg-sunk p-3 text-left">
        <span className="tnum block font-semibold">{showDate(b.date)}: {showValue(p, b.values[p.id], settings)}</span>
        <span className="hint block">{b.change || "No change noted"}</span>
      </button>
    </>
  );
}

type Col = { id: string; title: string; formula: Formula; bake?: Bake };

export function Compare({ ids }: { ids: string[] }) {
  const { bakes, recipes, params, photos, settings: s } = useStore();
  const [onlyDiff, setOnlyDiff] = useState(true);
  const col = (id: string): Col | null => {
    if (id.startsWith("m-")) {
      const r = recipes.find((x) => x.id === id.slice(2));
      return r ? { id, title: `Master v${master(r).n}`, formula: master(r).formula } : null;
    }
    const b = bakes.find((x) => x.id === id);
    return b ? { id, title: showDate(b.date), formula: b.formula, bake: b } : null;
  };
  const cols = ids.map(col).filter((c) => c != null).slice(0, 3);
  const used = cols.map((c) => c.id);
  const show = (list: string[]) => swap(`compare/${list.join("/")}`);
  const options = [
    ...recipes.map((r) => ({ id: `m-${r.id}`, text: `${r.name}, current master` })),
    ...sortBakes(bakes).map((b) => ({ id: b.id, text: `${showDate(b.date)}, ${b.change ? `${b.change}, ` : ""}${b.recipeName}` })),
  ];
  const grid = { display: "grid", gridTemplateColumns: `repeat(${Math.max(1, cols.length)}, minmax(0, 1fr))`, gap: 8 };

  const pct = (f: Formula, k: string) => {
    const i = byName(f).get(k), t = totals(f).flour;
    return i ? `${t ? num((i.grams / t) * 100, 1) : "?"}%${i.brands.length ? ` (${i.brands.join(", ")})` : ""}` : "None";
  };
  const ingredients = new Map(cols.flatMap((c) => [...byName(c.formula)].map(([k, i]) => [k, i.name] as const)));
  const stepsOf = (f: Formula) => [...f.stages.filter((x) => x.type === "prep"), ...f.steps];
  const steps = new Map(cols.flatMap((c) => stepsOf(c.formula).map((x) => [x.name.trim().toLowerCase(), x.name] as const)));
  const stepText = (f: Formula, k: string) => {
    const m = stepsOf(f).filter((x) => x.name.trim().toLowerCase() === k);
    return m.length ? m.map((x) => [x.minutes != null && duration(x.minutes), x.tempC != null && temp(x.tempC, s.temp)].filter(Boolean).join(" at ") || "Included").join("; ") : "None";
  };
  const ps = paramsFor(params, cols.flatMap((c) => (c.bake ? [c.bake] : [])));
  const value = (p: Param) => ({ label: p.name, cells: cols.map((c) => showValue(p, c.bake?.values[p.id], s)) });
  const groups: { title: string; rows: { label: string; cells: string[] }[] }[] = [
    { title: "Results", rows: ps.filter((p) => p.group === "result").map(value) },
    { title: "Ingredients, as % of flour", rows: [
      ...[...ingredients].map(([k, label]) => ({ label, cells: cols.map((c) => pct(c.formula, k)) })),
      { label: "Hydration", cells: cols.map((c) => { const h = totals(c.formula).hydration; return h == null ? "—" : `${num(h, 1)}%`; }) },
      { label: "Flour used", cells: cols.map((c) => weight(totals(c.formula).flour, s)) },
    ] },
    { title: "Method and steps", rows: [
      { label: "Method", cells: cols.map((c) => c.formula.method || "—") },
      ...[...steps].map(([k, label]) => ({ label, cells: cols.map((c) => stepText(c.formula, k)) })),
    ] },
    { title: "Conditions", rows: ps.filter((p) => p.group === "condition").map(value) },
    { title: "Notes", rows: [
      { label: "What changed", cells: cols.map((c) => c.bake?.change || "—") },
      { label: "Comments", cells: cols.map((c) => c.bake?.comments || "—") },
    ] },
  ];
  const differs = (r: { cells: string[] }) => new Set(r.cells).size > 1;
  const visible = groups.map((g) => ({ ...g, rows: g.rows.filter((r) => !r.cells.every((c) => c === "—") && (!onlyDiff || differs(r))) })).filter((g) => g.rows.length);
  const changed = cols.length === 2 ? realChanges(diffFormula(cols[0].formula, cols[1].formula, s.temp)) : 0;

  return (
    <>
      <Head title="Compare" back={() => goBack("progress")} />
      <div style={grid}>
        {cols.map((c, n) => (
          <div key={c.id} className="min-w-0">
            <select aria-label={`Bake ${n + 1}`} value={c.id} onChange={(e) => show(used.map((u, i) => (i === n ? e.target.value : u)))} className="!px-2 font-semibold">
              {options.filter((o) => o.id === c.id || !used.includes(o.id)).map((o) => <option key={o.id} value={o.id}>{o.text}</option>)}
            </select>
            {cols.length > 1 && <button className="btn btn-text w-full !px-0 text-sm" onClick={() => show(used.filter((u) => u !== c.id))}>Remove</button>}
          </div>
        ))}
      </div>
      {cols.length < 3 && options.length > cols.length && (
        <select aria-label="Add a bake to compare" value="" onChange={(e) => show([...used, e.target.value])} className="mt-2">
          <option value="" disabled>Add another to compare</option>
          {options.filter((o) => !used.includes(o.id)).map((o) => <option key={o.id} value={o.id}>{o.text}</option>)}
        </select>
      )}
      {(["Crumb", "Crust", "Other"] as const).map((k) => {
        const row = cols.map((c) => photos.filter((p) => p.bakeId === c.id && p.kind === k).sort((a, b) => b.createdAt - a.createdAt)[0]);
        return row.some(Boolean) && (
          <Section key={k} title={k}><div style={grid}>{row.map((p, i) => p ? <PhotoImg key={p.id} id={p.id} size="full" alt={`${k}, ${cols[i].title}`} className="aspect-square w-full rounded-xl object-cover" />
            : <div key={i} className="hint flex aspect-square items-center justify-center rounded-xl bg-sunk p-2 text-center">No photo</div>)}</div></Section>
        );
      })}
      {cols.length > 1 && (
        <label className="mt-6 flex min-h-12 items-center gap-3">
          <input type="checkbox" checked={onlyDiff} onChange={(e) => setOnlyDiff(e.target.checked)} className="h-6 w-6 accent-[var(--accent)]" /> Show only differences
        </label>
      )}
      {changed > 1 && <p className="rounded-xl bg-grain-soft p-3">{changed} recipe changes separate these two, so treat any one cause as a guess.</p>}
      {cols.length > 1 && !visible.length && <p className="hint">Nothing recorded differs between these.</p>}
      {visible.map((g) => (
        <Section key={g.title} title={g.title}>
          <div className="card rows !py-1">
            {g.rows.map((r) => (
              <div key={r.label} className="py-2">
                <span className="hint text-sm">{r.label}</span>
                <div style={grid}>{r.cells.map((c, i) => (
                  <span key={i} className={`tnum min-w-0 whitespace-pre-wrap break-words leading-snug ${i > 0 && c !== r.cells[0] && c !== "—" && r.cells[0] !== "—" ? "-mx-1 rounded-md bg-grain-soft px-1 font-semibold" : ""}`}>
                    <span className="sr-only">{cols[i].title}: </span>{c}</span>
                ))}</div>
              </div>
            ))}
          </div>
        </Section>
      ))}
    </>
  );
}
