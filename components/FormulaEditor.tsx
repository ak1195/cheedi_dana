"use client";
import { useId, useState } from "react";
import { applyMethod, fromGrams, guessKind, num, removeStage, timing, toGrams, totals, uid, UNITS } from "@/lib/calc";
import { master, useStore } from "@/lib/store";
import { KINDS, type Formula, type Ingredient, type Kind, type Stage, type Step, type Unit } from "@/lib/types";
import { Choice, DurationInput, Field, Icon, NumInput, Section, TempInput } from "./ui";

export const KIND_LABEL: Record<Kind, string> = {
  flour: "Flour", gluten: "Vital wheat gluten", water: "Water", milk: "Milk", curd: "Curd", yeast: "Yeast", salt: "Salt",
  sugar: "Sugar or jaggery", honey: "Honey or syrup", oil: "Oil", butter: "Butter", seeds: "Seeds, nuts or oats", other: "Other",
};

export default function FormulaEditor({ formula: f, onChange }: { formula: Formula; onChange: (f: Formula) => void }) {
  const { methods, recipes, bakes, brands, settings } = useStore();
  const [open, setOpen] = useState(""); // id of the one unfolded stage, ingredient or step
  const [part, setPart] = useState<"ingredients" | "steps">("ingredients");
  const listId = useId();
  const t = totals(f);
  const past = [...recipes.map((r) => master(r).formula), ...bakes.map((b) => b.formula)].flatMap((x) => x.stages.flatMap((s) => s.ingredients));
  const names = [...new Set(past.map((i) => i.name.trim()).filter(Boolean))];
  const brandsFor = (name: string) => [...new Set([...past, ...brands]
    .filter((i) => i.name.trim().toLowerCase() === name.trim().toLowerCase()).map((i) => i.brand?.trim()).filter(Boolean))] as string[];

  const setStage = (id: string, patch: Partial<Stage>) => onChange({ ...f, stages: f.stages.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  const setIng = (old: Ingredient, patch: Partial<Ingredient>) => {
    const key = (i: Ingredient) => `${i.name.trim().toLowerCase()}|${i.brand ?? ""}`;
    // The same flour in the poolish and the dough is one bag, so its brand is entered once.
    const same = (i: Ingredient) => patch.brand !== undefined && old.name.trim() !== "" && key(i) === key(old);
    onChange({ ...f, stages: f.stages.map((s) => ({ ...s, ingredients: s.ingredients.map((i) => (i.id === old.id ? { ...i, ...patch } : same(i) ? { ...i, brand: patch.brand } : i)) })) });
  };
  const setStep = (id: string, patch: Partial<Step>) => onChange({ ...f, steps: f.steps.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  const addIng = (stage: Stage) => {
    const i: Ingredient = { id: uid(), name: "", kind: "other", grams: 0 };
    setStage(stage.id, { ingredients: [...stage.ingredients, i] });
    setOpen(i.id);
  };
  const move = (i: Ingredient, to: string) =>
    onChange({ ...f, stages: f.stages.map((s) => ({ ...s, ingredients: s.id === to ? [...s.ingredients.filter((x) => x.id !== i.id), i] : s.ingredients.filter((x) => x.id !== i.id) })) });
  const stepUp = (n: number) => { const s = [...f.steps]; [s[n - 1], s[n]] = [s[n], s[n - 1]]; onChange({ ...f, steps: s }); };

  return (
    <>
      <datalist id={listId}>{names.map((n) => <option key={n} value={n} />)}</datalist>
      <div className="mt-4 space-y-4">
        <Field label="Method">
          <select value={f.method} onChange={(e) => {
            const m = methods.find((x) => x.name === e.target.value);
            if (m) onChange(applyMethod(f, m));
          }}>
            {!methods.some((m) => m.name === f.method) && <option value={f.method}>{f.method || "Choose a method"}</option>}
            {[...methods].sort((a, b) => a.order - b.order).map((m) => <option key={m.id}>{m.name}</option>)}
          </select>
        </Field>
        <Choice label="Part of the recipe" value={part} onChange={setPart} options={[["ingredients", "Ingredients"], ["steps", "Steps"]]} />
      </div>

      {part === "ingredients" && <>
        {f.stages.map((s) => (
          <Section key={s.id} title={s.name || "Untitled stage"} hint={s.type === "prep" && open !== s.id ? timing(s, settings.temp) : undefined}
            action={s.type === "prep" && <button type="button" className="btn btn-text" onClick={() => setOpen(open === s.id ? "" : s.id)}>{open === s.id ? "Done" : "Edit stage"}</button>}>
            <div className="card !py-1">
              {open === s.id && (
                <div className="grid grid-cols-[3fr_2fr] gap-x-4 gap-y-3 border-b border-line py-3">
                  <div className="col-span-2"><Field label="Stage name"><input type="text" value={s.name} onChange={(e) => setStage(s.id, { name: e.target.value })} /></Field></div>
                  <div><span className="label">Time</span><DurationInput label={`${s.name} time`} value={s.minutes} onChange={(minutes) => setStage(s.id, { minutes })} /></div>
                  <div><span className="label">Temperature</span><TempInput label={`${s.name} temperature`} value={s.tempC} onChange={(tempC) => setStage(s.id, { tempC })} /></div>
                  <button type="button" className="btn btn-bad col-span-2 !justify-start !px-0"
                    onClick={() => onChange(removeStage(f, s.id, methods.find((m) => !m.preps.length)?.name ?? "Straight dough"))}>Remove stage, keep ingredients</button>
                </div>
              )}
              <div className="rows">
                {s.ingredients.map((i) => (
                  <IngredientRow key={i.id} ing={i} flour={t.flour} open={open === i.id} onToggle={() => setOpen(open === i.id ? "" : i.id)}
                    listId={listId} brands={brandsFor(i.name)} stages={f.stages} stageId={s.id} onMove={(to) => move(i, to)}
                    onChange={(p) => setIng(i, p)} onRemove={() => setStage(s.id, { ingredients: s.ingredients.filter((x) => x.id !== i.id) })} />
                ))}
                <button type="button" className="btn btn-text w-full !justify-start !px-0" onClick={() => addIng(s)}><Icon name="plus" /> Add ingredient</button>
              </div>
            </div>
          </Section>
        ))}
        <button type="button" className="btn btn-text mt-2" onClick={() => {
          const main = f.stages.findIndex((s) => s.type === "main");
          const stage: Stage = { id: uid(), name: "New stage", type: "prep", minutes: null, tempC: null, ingredients: [] };
          onChange({ ...f, stages: [...f.stages.slice(0, main), stage, ...f.stages.slice(main)] });
          setOpen(stage.id);
        }}><Icon name="plus" /> Add a stage before the dough</button>
      </>}

      {part === "steps" && (
        <div className="card rows mt-4 !py-1">
          {f.steps.map((s, n) => (
            <div key={s.id} className="py-1">
              <button type="button" aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? "" : s.id)} className="flex min-h-12 w-full items-center gap-1 text-left">
                <Icon name="down" className={`-ml-1 h-5 w-5 text-muted ${open === s.id ? "rotate-180" : ""}`} />
                <span className="min-w-0 flex-1 break-words">{s.name || "New step"}</span>
                <span className="hint tnum shrink-0">{timing(s, settings.temp)}</span>
              </button>
              {open === s.id && (
                <div className="mb-2 space-y-3 rounded-xl bg-bg p-3">
                  <Field label="Step name"><input type="text" value={s.name} onChange={(e) => setStep(s.id, { name: e.target.value })} /></Field>
                  <div className="grid grid-cols-[3fr_2fr] gap-4">
                    <div><span className="label">Time</span><DurationInput label={`${s.name} time`} value={s.minutes} onChange={(minutes) => setStep(s.id, { minutes })} /></div>
                    <div><span className="label">Temperature</span><TempInput label={`${s.name} temperature`} value={s.tempC} onChange={(tempC) => setStep(s.id, { tempC })} /></div>
                  </div>
                  <Field label="Note"><input type="text" placeholder="Optional" value={s.note ?? ""} onChange={(e) => setStep(s.id, { note: e.target.value })} /></Field>
                  <div className="flex justify-between">
                    <button type="button" className="btn btn-bad !px-0" onClick={() => onChange({ ...f, steps: f.steps.filter((x) => x.id !== s.id) })}>Remove step</button>
                    {n > 0 && <button type="button" className="btn btn-text" onClick={() => stepUp(n)}><Icon name="up" className="h-5 w-5" /> Move up</button>}
                  </div>
                </div>
              )}
            </div>
          ))}
          <button type="button" className="btn btn-text w-full !justify-start !px-0" onClick={() => {
            const step: Step = { id: uid(), name: "", minutes: null, tempC: null };
            onChange({ ...f, steps: [...f.steps, step] });
            setOpen(step.id);
          }}><Icon name="plus" /> Add step</button>
        </div>
      )}
    </>
  );
}

function IngredientRow({ ing: i, flour, open, onToggle, onChange, onRemove, onMove, listId, brands, stages, stageId }: {
  ing: Ingredient; flour: number; open: boolean; onToggle: () => void; onChange: (p: Partial<Ingredient>) => void; onRemove: () => void;
  onMove: (to: string) => void; listId: string; brands: string[]; stages: Stage[]; stageId: string;
}) {
  const { settings } = useStore();
  // Starts from the global setting. Changing it here only helps while typing.
  const [unit, setUnit] = useState<Unit>(() => {
    if (!settings.cups) return settings.weight;
    const ml = fromGrams(i.grams, "ml", i.kind);
    return ml ? (ml < 14 ? "tsp" : ml < 56 ? "tbsp" : "cup") : "cup";
  });
  const brandList = useId();
  const name = i.name || "New ingredient";
  return (
    <div className="py-2">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-h-12 min-w-0 flex-1 items-center gap-1 text-left">
          <Icon name="down" className={`-ml-1 h-5 w-5 text-muted ${open ? "rotate-180" : ""}`} />
          <span className="min-w-0">
            <span className="block break-words leading-tight">{name}</span>
            <span className="hint tnum block text-sm leading-tight">{[flour ? `${num((i.grams / flour) * 100, 2)}%` : "", i.brand].filter(Boolean).join(", ")}</span>
          </span>
        </button>
        <NumInput label={`${name} amount`} value={i.grams ? fromGrams(i.grams, unit, i.kind) : null} placeholder="0" className="!w-20 text-right"
          onChange={(n) => onChange({ grams: toGrams(n ?? 0, unit, i.kind) })} />
        <select aria-label={`${name} unit`} value={unit} onChange={(e) => setUnit(e.target.value as Unit)} className="!w-[4.6rem] !px-1.5">
          {UNITS.map((u) => <option key={u}>{u}</option>)}
        </select>
      </div>
      {open && (
        <div className="mt-2 space-y-3 rounded-xl bg-bg p-3">
          <Field label="Ingredient"><input type="text" list={listId} value={i.name} placeholder="Such as sesame seeds" autoFocus={!i.name}
            onChange={(e) => {
              const guess = guessKind(e.target.value);
              // Follow the name only while the type is still our own guess.
              onChange({ name: e.target.value, ...(i.kind === guessKind(i.name) ? { kind: guess } : {}) });
            }} /></Field>
          <Field label="Brand"><input type="text" list={brandList} value={i.brand ?? ""} placeholder="Optional" onChange={(e) => onChange({ brand: e.target.value })} /></Field>
          <datalist id={brandList}>{brands.map((b) => <option key={b} value={b} />)}</datalist>
          <Field label="Type (used for hydration and spoon conversions)">
            <select value={i.kind} onChange={(e) => onChange({ kind: e.target.value as Kind })}>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select>
          </Field>
          {stages.length > 1 && <Field label="Goes into"><select value={stageId} onChange={(e) => onMove(e.target.value)}>{stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>}
          <button type="button" className="btn btn-bad !px-0" onClick={onRemove}>Remove ingredient</button>
        </div>
      )}
    </div>
  );
}
