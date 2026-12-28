"use client";
import { useRef, useState, type ReactNode } from "react";
import { cToF, fromGrams, fToC, localDate, num, showDate, toGrams, uid, UNITS } from "@/lib/calc";
import { importBackup, master, put, remove, saveSettings, useStore } from "@/lib/store";
import { KINDS, type Kind, type Method, type MethodPrep, type Param, type Unit } from "@/lib/types";
import { buildExport } from "./exportFile";
import { KIND_LABEL } from "./FormulaEditor";
import { goBack } from "./nav";
import { Choice, DurationInput, Field, go, Head, Icon, IconButton, NumInput, Section, TempInput } from "./ui";
import { useOffline } from "./offline";

const PAGES = {
  units: "Units",
  methods: "Methods", params: "Things to rate", brands: "Brands tried", convert: "Unit converter",
  data: "Download and restore", install: "Install and offline use",
};

export function Settings({ page }: { page?: string }) {
  const { settings: s } = useStore();
  if (page === "methods") return <Page title={PAGES.methods}><Methods /></Page>;
  if (page === "params") return <Page title={PAGES.params}><Params /></Page>;
  if (page === "brands") return <Page title={PAGES.brands}><Brands /></Page>;
  if (page === "convert") return <Page title={PAGES.convert}><Convert /></Page>;
  if (page === "units") return <Page title={PAGES.units}><Units /></Page>;
  if (page === "data") return <Page title={PAGES.data}><Data /></Page>;
  if (page === "install") return <Page title={PAGES.install}><Install /></Page>;
  return (
    <>
      <Head title="Settings" back={() => goBack("")} />
      <div className="card rows !py-1">
        {Object.entries(PAGES).map(([k, t]) => <button key={k} onClick={() => go(`settings/${k}`)} className="flex min-h-14 w-full items-center justify-between text-left">{t}<span className="hint ml-auto mr-2">{k === "units" && `${s.cups ? "Cups" : s.weight}, °${s.temp}, ${s.length}`}</span><Icon name="next" className="h-5 w-5 text-muted" /></button>)}
      </div>
    </>
  );
}

function Page({ title, children }: { title: string; children: ReactNode }) {
  return <><Head title={title} back={() => goBack("settings")} />{children}</>;
}

function Units() {
  const { settings: s } = useStore();
  return (
    <div className="space-y-5">
      <p className="hint">Used on every screen and in your downloaded file.</p>
      <div>
        <span className="label">Ingredients</span>
        <Choice label="Ingredients" value={s.cups ? "cups" : s.weight} options={[["g", "Grams"], ["oz", "Ounces"], ["cups", "Cups"]]}
          onChange={(v) => void saveSettings(v === "cups" ? { cups: true } : { cups: false, weight: v })} />
        {s.cups && <p className="hint mt-2">Cups and spoons are rounded estimates. Totals such as dough weight stay in {s.weight === "g" ? "grams" : "ounces"}.</p>}
      </div>
      <div><span className="label">Temperature</span><Choice label="Temperature" value={s.temp} onChange={(temp) => void saveSettings({ temp })} options={[["C", "Celsius"], ["F", "Fahrenheit"]]} /></div>
      <div><span className="label">Length</span><Choice label="Length" value={s.length} onChange={(length) => void saveSettings({ length })} options={[["cm", "Centimetres"], ["in", "Inches"]]} /></div>
    </div>
  );
}

function Install() {
  const offline = useOffline();
  return (
    <p className="card">
      {offline === "ready" && "Ready to use offline. To install, open your browser's share or menu button and choose Add to Home Screen."}
      {offline === "working" && "Preparing for offline use…"}
      {offline === "insecure" && "This address is not secure (HTTPS), so the browser will not let the app work offline. Your recipes are still saved on this phone."}
      {offline === "unavailable" && "Offline use is not available here. Your recipes are still saved on this phone."}
    </p>
  );
}

function Data() {
  const { settings: s } = useStore();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const [ready, setReady] = useState<File | null>(null);
  const save = async (f: File) => {
    // Installed iPhone apps cannot reliably download, but their share sheet has Save to Files.
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
    if (ios && navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f] });
    else {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(f); a.download = f.name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
    }
    setReady(null);
    void saveSettings({ lastBackup: Date.now() });
    setMsg("Done. Keep the file somewhere safe.");
  };
  const backup = async () => {
    setBusy(true); setMsg("Preparing your file…");
    let f = ready;
    try {
      f ??= await buildExport();
      await save(f);
    } catch (e) {
      const name = e instanceof DOMException ? e.name : "";
      if (name === "NotAllowedError") { setReady(f); setMsg("Your file is ready. Tap Save file."); } // the tap expired while photos were packed
      else { setReady(null); setMsg(name === "AbortError" ? "Download cancelled." : "The file could not be created. Try again."); }
    }
    setBusy(false);
  };
  const restore = async (f: File) => {
    setBusy(true); setMsg("Restoring…");
    try {
      const n = await importBackup(f);
      setMsg(`Restored. The file held ${n.recipes} recipes and ${n.bakes} bakes.`);
    } catch { setMsg("That file could not be restored. Choose one you downloaded from Cheedi Daana."); }
    setBusy(false);
  };
  return (
    <>
      <p className="hint mb-4">Save all your recipes, bakes, ratings, notes and photos as one file. You can open it to read, or use it to restore the app on any phone.</p>
        <p className="mb-3">{s.lastBackup ? `Last downloaded: ${showDate(localDate(new Date(s.lastBackup)), { day: "numeric", month: "long", year: "numeric" })}` : "Not downloaded yet. Your data is only on this phone."}</p>
        <div className="space-y-3">
          <button className="btn btn-main w-full" disabled={busy} onClick={() => void backup()}>{ready ? "Save file" : "Download everything"}</button>
          <button className="btn w-full" disabled={busy} onClick={() => file.current?.click()}>Restore from a file</button>
        </div>
        <input ref={file} type="file" accept=".html,.json,text/html,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void restore(f); }} />
        <p role="status" className="hint mt-2">{msg}</p>
    </>
  );
}

function Methods() {
  const { methods } = useStore();
  const list = [...methods].sort((a, b) => a.order - b.order);
  const set = (m: Method, p: Partial<Method>) => void put("methods", { ...m, ...p });
  const setPrep = (m: Method, n: number, p: Partial<MethodPrep>) => set(m, { preps: m.preps.map((x, i) => (i === n ? { ...x, ...p } : x)) });
  return (
    <>
      <p className="hint mb-4">A method decides what gets mixed ahead of the final dough. Changes here apply the next time you choose the method, not to saved recipes.</p>
      <div className="space-y-3">
        {list.map((m) => (
          <details key={m.id} className="card !py-1">
            <summary className="flex min-h-14 items-center justify-between gap-3"><span><b className="font-semibold">{m.name || "Unnamed method"}</b><span className="hint block text-sm">{m.description}</span></span><Icon name="down" className="h-5 w-5 text-muted" /></summary>
            <div className="space-y-3 pb-3">
              <Field label="Name"><input type="text" value={m.name} onChange={(e) => set(m, { name: e.target.value })} /></Field>
              <Field label="Description"><textarea value={m.description} onChange={(e) => set(m, { description: e.target.value })} /></Field>
              {m.preps.map((p, n) => (
                <div key={n} className="space-y-3 rounded-xl bg-bg p-3">
                  <Field label="Stage name"><input type="text" value={p.name} onChange={(e) => setPrep(m, n, { name: e.target.value })} /></Field>
                  <div className="grid grid-cols-[3fr_2fr] gap-4">
                    <div><span className="label">Time</span><DurationInput label={`${p.name} time`} value={p.minutes} onChange={(minutes) => setPrep(m, n, { minutes })} /></div>
                    <div><span className="label">Temperature</span><TempInput label={`${p.name} temperature`} value={p.tempC} onChange={(tempC) => setPrep(m, n, { tempC })} /></div>
                  </div>
                  {([["flourPct", "Flour, % of the recipe's flour", 100], ["waterPct", "Water, % of this stage's flour", 1000], ["yeastPct", "Yeast, % of this stage's flour", 100]] as const).map(([k, label, max]) => (
                    <div key={k} className="flex items-center justify-between gap-3"><span>{label}</span><NumInput label={label} value={p[k]} className="!w-24 text-right" onChange={(v) => setPrep(m, n, { [k]: Math.min(max, v ?? 0) })} /></div>
                  ))}
                  <button className="btn btn-bad !px-0" onClick={() => set(m, { preps: m.preps.filter((_, i) => i !== n) })}>Remove stage</button>
                </div>
              ))}
              <div className="flex flex-wrap justify-between">
                <button className="btn btn-text !px-0" onClick={() => set(m, { preps: [...m.preps, { name: "New stage", minutes: 60, tempC: null, flourPct: 20, waterPct: 100, yeastPct: 0 }] })}><Icon name="plus" /> Add stage</button>
                <button className="btn btn-bad !px-0" onClick={() => { if (confirm(`Delete the ${m.name} method? Saved recipes keep their stages.`)) void remove("methods", m.id); }}>Delete method</button>
              </div>
            </div>
          </details>
        ))}
      </div>
      <button className="btn btn-main mt-4 w-full" onClick={() => void put("methods", { id: uid(), name: "New method", description: "", order: Math.max(0, ...list.map((m) => m.order)) + 1, preps: [] })}><Icon name="plus" /> Add method</button>
    </>
  );
}

function Params() {
  const { params, bakes } = useStore();
  const list = [...params].sort((a, b) => a.order - b.order);
  const set = (p: Param, x: Partial<Param>) => void put("params", { ...p, ...x });
  const used = (p: Param) => bakes.some((b) => b.values[p.id] != null);
  return (
    <>
      <p className="hint mb-4">Choose what you record for each bake. Removing something never erases values you already saved.</p>
      {(["condition", "result"] as const).map((g) => (
        <Section key={g} title={g === "condition" ? "Conditions" : "Results"}>
          <div className="card rows !py-1">
            {list.filter((p) => p.group === g && !p.hidden).map((p) => (
              <details key={p.id} className="py-1">
                <summary className="flex min-h-12 items-center justify-between gap-3">{p.name || "Unnamed"}<span className="hint flex items-center gap-2">{{ score: "1 to 5", balance: "Balance", number: "Number" }[p.type]}<Icon name="down" className="h-5 w-5" /></span></summary>
                <div className="space-y-3 py-2">
                  <Field label="Name"><input type="text" value={p.name} onChange={(e) => set(p, { name: e.target.value })} /></Field>
                  {!used(p) && p.id !== "overall" && (
                    <Field label="How to record it"><select value={p.type} onChange={(e) => set(p, { type: e.target.value as Param["type"] })}>
                      <option value="score">Score, 5 is best</option><option value="balance">Balance, the middle is best</option><option value="number">A measured number</option>
                    </select></Field>
                  )}
                  {p.type === "number" ? !used(p) && (
                    <Field label="Unit"><select value={p.unit} onChange={(e) => set(p, { unit: e.target.value as Param["unit"] })}>
                      <option value="">None</option><option value="temp">Temperature</option><option value="length">Length</option><option value="weight">Weight</option>
                    </select></Field>
                  ) : (
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="1 means"><input type="text" value={p.low} onChange={(e) => set(p, { low: e.target.value })} /></Field>
                      <Field label="5 means"><input type="text" value={p.high} onChange={(e) => set(p, { high: e.target.value })} /></Field>
                    </div>
                  )}
                  {p.id === "overall" ? <p className="hint">Overall is used to find your best bakes, so it cannot be removed.</p>
                    : <button className="btn btn-bad !px-0" onClick={() => (used(p) ? set(p, { hidden: true }) : void remove("params", p.id))}>Remove</button>}
                </div>
              </details>
            ))}
            <button className="btn btn-text w-full !justify-start !px-0" onClick={() => void put("params", { id: uid(), name: g === "condition" ? "New condition" : "New result", group: g, type: g === "condition" ? "number" : "score", unit: "", low: "", high: "", order: Math.max(0, ...list.map((p) => p.order)) + 1, hidden: false })}><Icon name="plus" /> Add {g}</button>
          </div>
        </Section>
      ))}
      {list.some((p) => p.hidden) && (
        <Section title="Removed"><div className="card rows !py-1">{list.filter((p) => p.hidden).map((p) => (
          <div key={p.id} className="flex items-center justify-between py-1">{p.name}<button className="btn btn-text" onClick={() => set(p, { hidden: false })}>Bring back</button></div>
        ))}</div></Section>
      )}
    </>
  );
}

function Brands() {
  const { recipes, bakes, brands } = useStore();
  const [name, setName] = useState("");
  const [brand, setBrand] = useState("");
  const key = (n: string, b: string) => `${n.trim().toLowerCase()}|${b.trim().toLowerCase()}`;
  type Row = { name: string; brand: string; bakes: Set<string>; scores: number[]; note: string; saved: boolean };
  const rows = new Map<string, Row>();
  const row = (n: string, b: string) => {
    const k = key(n, b);
    if (!rows.has(k)) rows.set(k, { name: n.trim(), brand: b.trim(), bakes: new Set(), scores: [], note: "", saved: false });
    return rows.get(k)!;
  };
  for (const b of bakes) for (const i of b.formula.stages.flatMap((s) => s.ingredients)) if (i.brand?.trim() && i.name.trim()) {
    const r = row(i.name, i.brand);
    if (!r.bakes.has(b.id)) { r.bakes.add(b.id); if (b.values.overall) r.scores.push(b.values.overall); }
  }
  for (const r of recipes) for (const i of master(r).formula.stages.flatMap((s) => s.ingredients)) if (i.brand?.trim() && i.name.trim()) row(i.name, i.brand);
  for (const b of brands) Object.assign(row(b.name, b.brand), { note: b.note, saved: true });
  const groups = Map.groupBy([...rows.values()].sort((a, b) => a.name.localeCompare(b.name) || a.brand.localeCompare(b.brand)), (r) => r.name.toLowerCase());
  return (
    <>
      <p className="hint mb-4">Brands you enter in recipes and bakes appear here on their own. Scores are the average overall rating of bakes that used them, so recipe changes affect them too.</p>
      {[...groups.values()].map((g) => (
        <Section key={g[0].name.toLowerCase()} title={g[0].name}>
          <div className="card rows !py-1">
            {g.map((r) => (
              <div key={r.brand} className="py-3">
                <div className="flex items-baseline justify-between gap-3"><b className="font-semibold">{r.brand}</b>
                  <span className="hint tnum text-right">{r.bakes.size === 1 ? "1 bake" : `${r.bakes.size} bakes`}{r.scores.length > 0 && `, ${num(r.scores.reduce((a, b) => a + b, 0) / r.scores.length, 1)} of 5`}</span></div>
                <div className="mt-2 flex items-center gap-1">
                  <input type="text" aria-label={`Note about ${r.brand}`} placeholder="Note, such as absorbs more water" value={r.note} onChange={(e) => void put("brands", { id: key(r.name, r.brand), name: r.name, brand: r.brand, note: e.target.value })} />
                  {r.saved && !r.bakes.size && <IconButton icon="close" label={`Remove ${r.brand}`} className="text-muted" onClick={() => void remove("brands", key(r.name, r.brand))} />}
                </div>
              </div>
            ))}
          </div>
        </Section>
      ))}
      <Section title="Add a brand">
        <form className="card space-y-3" onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim() || !brand.trim()) return;
          if (!rows.has(key(name, brand))) void put("brands", { id: key(name, brand), name: name.trim(), brand: brand.trim(), note: "" });
          setBrand("");
        }}>
          <Field label="Ingredient"><input type="text" value={name} placeholder="Whole wheat flour" onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Brand"><input type="text" value={brand} onChange={(e) => setBrand(e.target.value)} /></Field>
          <button className="btn btn-main w-full" disabled={!name.trim() || !brand.trim()}>Add brand</button>
        </form>
      </Section>
    </>
  );
}

function Convert() {
  const [n, setN] = useState<number | null>(1);
  const [unit, setUnit] = useState<Unit>("cup");
  const [kind, setKind] = useState<Kind>("flour");
  const [c, setC] = useState<number | null>(180);
  const g = toGrams(n ?? 0, unit, kind);
  return (
    <>
      <div className="card space-y-3">
        <Field label="Ingredient"><select value={kind} onChange={(e) => setKind(e.target.value as Kind)}>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></Field>
        <div className="flex gap-2"><NumInput label="Amount" value={n} onChange={setN} className="flex-1" /><select aria-label="From unit" value={unit} onChange={(e) => setUnit(e.target.value as Unit)} className="!w-24">{UNITS.map((u) => <option key={u}>{u}</option>)}</select></div>
        <dl className="rows">{UNITS.filter((u) => u !== unit).map((u) => <div key={u} className="flex justify-between py-2"><dt>{u}</dt><dd className="tnum font-semibold">{num(fromGrams(g, u, kind), 3)}</dd></div>)}</dl>
        <p className="hint">Spoons and cups are estimates, since they depend on how tightly you pack them. A cup here is 240 ml. Weigh when you can.</p>
      </div>
      <Section title="Temperature">
        <div className="card grid grid-cols-2 gap-3">
          <Field label="°C"><NumInput label="Celsius" digits={1} value={c} onChange={setC} /></Field>
          <Field label="°F"><NumInput label="Fahrenheit" digits={1} value={c == null ? null : cToF(c)} onChange={(f) => setC(f == null ? null : fToC(f))} /></Field>
        </div>
      </Section>
    </>
  );
}
