"use client";
import { useEffect, useState } from "react";
import { basisGrams, byName, cupsAndSpoons, fromGrams, isVolume, localDate, num, scaleFormula, showDate, timing, toGrams, totals, UNITS } from "@/lib/calc";
import { starterFormula } from "@/lib/defaults";
import { getState, master, remove, saveRecipe, sortBakes, startBake, useStore } from "@/lib/store";
import type { Formula, Kind, Recipe, Settings, Unit } from "@/lib/types";
import FormulaEditor from "./FormulaEditor";
import { goBack } from "./nav";
import { BakeRow } from "./BakeRow";
import { Choice, Field, go, Head, Icon, NumInput, Section, swap } from "./ui";

export function Recipes() {
  const { recipes, bakes, settings } = useStore();
  return (
    <>
      <Head title="Recipes" action={<button className="btn btn-main" onClick={() => go("recipe/new")}><Icon name="plus" /> New</button>} />
      {!recipes.length && <Empty />}
      <div className="space-y-3">
        {[...recipes].sort((a, b) => b.updatedAt - a.updatedAt).map((r) => {
          const f = master(r).formula, t = totals(f), n = bakes.filter((b) => b.recipeId === r.id).length;
          return (
            <button key={r.id} onClick={() => go(`recipe/${r.id}`)} className="card flex w-full items-center gap-3 text-left">
              <span className="min-w-0 flex-1">
                <span className="block break-words font-display text-xl font-semibold leading-tight">{r.name}</span>
                <span className="hint tnum mt-1 block">{weight(t.flour, settings)} flour, {t.hydration ? `${num(t.hydration, 0)}% hydration, ` : ""}{f.method}</span>
                <span className="hint block">{n === 1 ? "1 bake" : `${n} bakes`}</span>
              </span>
              <Icon name="next" className="h-5 w-5 text-muted" />
            </button>
          );
        })}
      </div>
    </>
  );
}

export function Empty() {
  return (
    <div className="card">
      <h2>Add your master recipe</h2>
      <p className="hint mb-4 mt-2">Start from a 120 g whole wheat poolish loaf and change it to match yours.</p>
      <button className="btn btn-main w-full" onClick={() => go("recipe/new")}>Add recipe</button>
    </div>
  );
}

export function weight(g: number, s: Settings): string {
  if (s.weight === "oz") return `${num(fromGrams(g, "oz", "other"), 2)} oz`;
  return `${num(g, g < 1 ? 2 : g < 100 ? 1 : 0)} g`;
}

/** One ingredient's amount in the units chosen in Settings. */
export const amount = (g: number, kind: Kind, s: Settings) => (s.cups ? cupsAndSpoons(g, kind) : weight(g, s));

export function FormulaView({ formula: f, part }: { formula: Formula; part?: "ingredients" | "steps" }) {
  const { settings: s } = useStore();
  const t = totals(f);
  return (
    <>
      {part !== "steps" && f.stages.map((st) => (
        <div key={st.id} className="card mt-3 !py-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 pt-1">
            <h3 className="text-lg">{st.name}</h3>
            {st.type === "prep" && <span className="hint tnum">{timing(st, s.temp)}</span>}
          </div>
          <ul className="rows">
            {st.ingredients.map((i) => (
              <li key={i.id} className="flex items-center gap-3 py-2">
                <span className="min-w-0 flex-1 break-words leading-tight">{i.name}{i.brand && <span className="hint block text-sm">{i.brand}</span>}</span>
                <span className="hint tnum w-14 text-right">{t.flour ? `${num((i.grams / t.flour) * 100, 1)}%` : ""}</span>
                <span className="tnum w-24 text-right font-semibold">
                  {amount(i.grams, i.kind, s)}
                  {(i.kind === "yeast" || i.kind === "salt") && !s.cups && i.grams > 0 && (
                    <span className="hint block text-sm font-normal">{i.grams < 0.2 ? "tiny pinch" : `≈ ${num(fromGrams(i.grams, "tsp", i.kind), 2)} tsp`}</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {part !== "ingredients" && f.steps.length > 0 && (
        <div className="card mt-3 !py-2">
          {!part && <h3 className="pt-1 text-lg">Steps</h3>}
          <ol className="rows">
            {f.steps.map((x) => (
              <li key={x.id} className="flex items-baseline justify-between gap-3 py-2">
                <span className="min-w-0">{x.name}{x.note && <span className="hint block text-sm">{x.note}</span>}</span>
                <span className="tnum shrink-0 text-right">{timing(x, s.temp)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </>
  );
}

export function RecipePage({ id }: { id: string }) {
  const { recipes, bakes, settings } = useStore();
  const r = recipes.find((x) => x.id === id);
  const [basis, setBasis] = useState("flour");
  const [target, setTarget] = useState<number | null>(null); // grams; null means the master size
  const [unit, setUnit] = useState<Unit>(settings.weight);
  const [part, setPart] = useState<"ingredients" | "steps" | "history">("ingredients");
  if (!r) return <Missing what="recipe" />;
  const v = master(r), f = v.formula;
  const base = basisGrams(f, basis);
  const factor = target != null && base > 0 ? target / base : 1;
  const scaled = factor === 1 ? f : scaleFormula(f, factor);
  const t = totals(scaled);
  const mine = sortBakes(bakes.filter((b) => b.recipeId === id));
  const next = mine.find((b) => b.nextTime.trim());

  const start = () => go(`bake/${startBake(r, scaled)}`);

  return (
    <>
      <Head title={r.name} back={() => goBack("recipes")} sub={`Master version ${v.n}, ${f.method}`}
        action={<button className="btn" onClick={() => go(`recipe/${id}/edit`)}><Icon name="edit" className="h-5 w-5" /> Edit</button>} />

      {next && <div className="card mb-3 !py-3"><span className="label">Next time, from {showDate(next.date)}</span><p className="whitespace-pre-wrap">{next.nextTime}</p></div>}

      <div className="card">
        <div className="flex items-center gap-2">
          <select aria-label="Scale by" value={basis} onChange={(e) => { setBasis(e.target.value); setTarget(null); }} className="flex-1">
            <option value="flour">Total flour</option>
            <option value="dough">Total dough</option>
            {[...byName(f)].filter(([, x]) => x.grams > 0).map(([k, x]) => <option key={k} value={`i:${k}`}>{x.name}</option>)}
          </select>
          <NumInput label="Amount to make" value={fromGrams(target ?? base, unit, "other")} className="!w-24 font-display !text-xl font-semibold"
            onChange={(n) => setTarget(n ? toGrams(n, unit, "other") : null)} />
          <select aria-label="Unit" value={unit} onChange={(e) => setUnit(e.target.value as Unit)} className="!w-[4.6rem] !px-1.5">
            {UNITS.filter((u) => !isVolume(u)).map((u) => <option key={u}>{u}</option>)}
          </select>
        </div>
        <div className="mt-2 flex min-h-8 items-center justify-between gap-3">
          <span className="hint tnum">Makes {weight(t.dough, settings)} dough{t.hydration != null && `, ${num(t.hydration, 0)}% hydration`}</span>
          {factor !== 1 && <button className="btn btn-text !min-h-8 !p-0" onClick={() => setTarget(null)}>Reset</button>}
        </div>
      </div>

      <div className="mt-4"><Choice label="Show" value={part} onChange={setPart} options={[["ingredients", "Ingredients"], ["steps", "Steps"], ["history", "History"]]} /></div>

      {part === "ingredients" && <FormulaView formula={scaled} part="ingredients" />}
      {part === "steps" && <>
        {(factor > 1.15 || factor < 0.85) && <p className="hint mt-3">Times are for the original size. A {factor > 1 ? "bigger" : "smaller"} loaf usually bakes {factor > 1 ? "longer" : "faster"}, so check it by eye.</p>}
        <FormulaView formula={scaled} part="steps" />
        {r.notes && <p className="card mt-3 whitespace-pre-wrap">{r.notes}</p>}
      </>}
      {part === "history" && <>
        <Section title="Bakes" action={mine.length > 1 && <button className="btn btn-text" onClick={() => go(`progress/${id}`)}>See progress</button>}>
          {mine.length ? <div className="card rows !py-1">{mine.slice(0, 5).map((b) => <BakeRow key={b.id} bake={b} hideName />)}</div> : <p className="hint">No bakes yet.</p>}
        </Section>
        {r.versions.length > 1 && (
          <Section title="Older versions">
            <div className="card rows !py-1">
              {[...r.versions].reverse().slice(1).map((x) => (
                <details key={x.n} className="py-1">
                  <summary className="flex min-h-12 items-center justify-between gap-3">
                    <span>Version {x.n}<span className="hint block text-sm">{x.note}, {showDate(localDate(new Date(x.savedAt)))}</span></span>
                    <Icon name="down" className="h-5 w-5 text-muted" />
                  </summary>
                  <FormulaView formula={x.formula} />
                  <button className="btn my-3 w-full" onClick={() => saveRecipe({ ...r, formula: x.formula, note: `Restored version ${x.n}` })}>Make version {x.n} the master again</button>
                </details>
              ))}
            </div>
          </Section>
        )}
      </>}
      {part !== "history" && <div className="sticky bottom-20 z-10 mt-4"><button className="btn btn-main w-full !min-h-14 text-lg shadow-lg" onClick={start}>Bake this today</button></div>}
    </>
  );
}

type Draft = { name: string; notes: string; formula: Formula };
const read = (k: string): Draft | null => { try { return JSON.parse(localStorage.getItem(k) ?? "null"); } catch { return null; } };
const write = (k: string, d: Draft | null) => { try { if (d) localStorage.setItem(k, JSON.stringify(d)); else localStorage.removeItem(k); } catch { /* drafts are a convenience */ } };

export function RecipeEdit({ id }: { id?: string }) {
  const { settings } = useStore();
  const r: Recipe | undefined = getState().recipes.find((x) => x.id === id);
  const key = `draft:${id ?? "new"}`;
  const [restored] = useState(() => read(key));
  const [d, setD] = useState<Draft>(() => restored ?? (r ? { name: r.name, notes: r.notes, formula: master(r).formula } : { name: "", notes: "", formula: starterFormula() }));
  const [dirty, setDirty] = useState(!!restored);
  const [error, setError] = useState("");
  useEffect(() => { if (dirty) write(key, d); }, [d, dirty, key]);
  if (id && !r) return <Missing what="recipe" />;
  const change = (p: Partial<Draft>) => { setD({ ...d, ...p }); setDirty(true); setError(""); };
  const leave = () => {
    if (dirty && !confirm("Discard your changes to this recipe?")) return;
    write(key, null);
    goBack(id ? `recipe/${id}` : "recipes");
  };
  const save = () => {
    const formula: Formula = {
      ...d.formula,
      stages: d.formula.stages.map((s) => ({ ...s, ingredients: s.ingredients.filter((i) => i.name.trim() || i.grams > 0) })),
      steps: d.formula.steps.filter((s) => s.name.trim()),
    };
    if (!d.name.trim()) return setError("Give the recipe a name.");
    if (formula.stages.some((s) => s.ingredients.some((i) => !i.name.trim()))) return setError("One ingredient has an amount but no name.");
    if (totals(formula).flour <= 0) return setError("Add at least one ingredient with the type Flour. Everything else is measured against it.");
    const saved = saveRecipe({ id, name: d.name, notes: d.notes, formula });
    write(key, null);
    if (id) goBack(`recipe/${id}`); else swap(`recipe/${saved.id}`);
  };
  const t = totals(d.formula);
  return (
    <>
      <Head title={r ? "Edit master recipe" : "New recipe"} back={leave} />
      {restored && <p className="mb-3 rounded-xl bg-grain-soft p-3">Your unsaved changes were restored.</p>}
      <div className="space-y-4">
        <Field label="Recipe name"><input type="text" value={d.name} placeholder="Such as Everyday atta loaf" onChange={(e) => change({ name: e.target.value })} /></Field>
      </div>
      <FormulaEditor formula={d.formula} onChange={(formula) => change({ formula })} />
      <Section title="Notes"><textarea aria-label="Notes" value={d.notes} onChange={(e) => change({ notes: e.target.value })} /></Section>
      {r && <button className="btn btn-bad mt-4 w-full" onClick={() => {
        if (!confirm(`Delete ${r.name}? Its past bakes stay in your journal.`)) return;
        write(key, null); void remove("recipes", r.id); swap("recipes");
      }}>Delete recipe</button>}
      <div className="sticky bottom-0 z-10 -mx-4 mt-6 border-t border-line bg-bg px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
        {error && <p role="alert" className="mb-2 text-bad">{error}</p>}
        <div className="flex items-center gap-3">
          <span className="hint tnum flex-1">{weight(t.flour, settings)} flour<br />{t.hydration == null ? "—" : `${num(t.hydration, 0)}%`} hydration</span>
          <button className="btn btn-main min-w-40" onClick={save}>Save recipe</button>
        </div>
      </div>
    </>
  );
}

export function Missing({ what }: { what: string }) {
  return (
    <>
      <Head title="Not found" back={() => goBack("")} />
      <p className="mb-4">This {what} is no longer on this phone.</p>
      <button className="btn" onClick={() => go("")}>Go to Today</button>
    </>
  );
}
