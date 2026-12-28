"use client";
import { useRef, useState } from "react";
import { diffFormula, fromGrams, localDate, realChanges, scaleFormula, showDate, toGrams, totals, type Change } from "@/lib/calc";
import { addPhoto, copyBake, deleteBake, master, removePhoto, saveRecipe, sortBakes, startedFrom, updateBake, useStore } from "@/lib/store";
import type { Bake, Param, PhotoKind } from "@/lib/types";
import FormulaEditor from "./FormulaEditor";
import { goBack } from "./nav";
import { FormulaView, Missing, weight } from "./Recipes";
import { Choice, Field, go, Head, Icon, NumInput, ParamInput, PhotoImg, Section } from "./ui";

export function Changes({ list }: { list: Change[] }) {
  return (
    <ul className="rows">
      {list.map((c, i) => (
        <li key={i} className="py-2"><span className="hint block text-sm">{c.label}</span><span className="tnum">{c.from} <span aria-label="to">→</span> <b className="font-semibold">{c.to}</b></span></li>
      ))}
    </ul>
  );
}

export const paramsFor = (params: Param[], bakes: Bake[]) =>
  [...params].filter((p) => !p.hidden || bakes.some((b) => b.values[p.id] != null)).sort((a, b) => a.order - b.order);

export function BakePage({ id }: { id: string }) {
  const { bakes, recipes, params, settings } = useStore();
  const b = bakes.find((x) => x.id === id);
  const [editing, setEditing] = useState(false);
  // While baking the recipe matters; afterwards it is the ratings.
  const [tab, setTab] = useState<"recipe" | "results" | "notes">(() => (b && (b.date < localDate() || b.values.overall != null) ? "results" : "recipe"));
  const [promoted, setPromoted] = useState(false);
  if (!b) return <Missing what="bake" />;
  const r = recipes.find((x) => x.id === b.recipeId);
  const from = startedFrom(b, { bakes, recipes });
  const changes = from ? diffFormula(from.formula, b.formula, settings.temp) : [];
  const vsNow = r ? diffFormula(master(r).formula, b.formula, settings.temp) : [];
  const shown = paramsFor(params, [b]);
  const others = sortBakes(bakes.filter((x) => x.recipeId === b.recipeId && x.id !== b.id));
  const before = others.find((x) => x.id === b.copiedFrom) ?? others.find((x) => x.date < b.date || (x.date === b.date && x.createdAt < b.createdAt)) ?? others[0];
  const set = (p: Partial<Bake>) => updateBake(id, p);
  const setValue = (pid: string, v: number | null) => {
    const values = { ...b.values };
    if (v == null) delete values[pid]; else values[pid] = v;
    set({ values });
  };
  const promote = () => {
    if (!r || !confirm(`Make this bake the new master for ${r.name}? The current master stays in its version history.`)) return;
    const flour = totals(b.formula).flour, base = totals(master(r).formula).flour;
    saveRecipe({ ...r, formula: scaleFormula(b.formula, flour && base ? base / flour : 1), note: `From the ${showDate(b.date)} bake` });
    setPromoted(true);
  };

  const flour = totals(b.formula).flour;
  const list = (g: Param["group"]) => (
    <div className="card rows !py-1">{shown.filter((p) => p.group === g).map((p) => <ParamInput key={p.id} param={p} value={b.values[p.id]} onChange={(v) => setValue(p.id, v)} />)}</div>
  );

  if (editing)
    return (
      <>
        <Head title="Change this bake" back={() => setEditing(false)} sub="Your master recipe stays the same." />
        <FormulaEditor formula={b.formula} onChange={(formula) => set({ formula })} />
        <button className="btn btn-main mt-6 w-full" onClick={() => setEditing(false)}>Done</button>
      </>
    );

  return (
    <>
      <Head title={b.recipeName} back={() => goBack("journal")} sub={`${showDate(b.date, { weekday: "long", day: "numeric", month: "long" })}, ${weight(flour, settings)} flour`}
        action={<button className="btn" onClick={() => go(`bake/${copyBake(b)}`)}>Bake again</button>} />
      <Choice label="Part of this bake" value={tab} onChange={setTab} options={[["recipe", "Recipe"], ["results", "Results"], ["notes", "Notes"]]} />

      {tab === "recipe" && (
        <div className="mt-5 space-y-4">
          <Field label="What are you changing?"><input type="text" value={b.change} placeholder="Such as more water" onChange={(e) => set({ change: e.target.value })} /></Field>
          <Field label="Why?"><input type="text" value={b.why} placeholder="Such as a softer crumb" onChange={(e) => set({ why: e.target.value })} /></Field>
          {changes.length > 0 && (
            <div className="card">
              <h3 className="text-lg">Different from {from!.label}</h3>
              <Changes list={changes} />
              {realChanges(changes) > 1 && <p className="hint mt-1">With {realChanges(changes)} changes at once, it is hard to tell which one made the difference.</p>}
            </div>
          )}
          {b.copiedFrom && from && !changes.length && <p className="hint">Copied from {from.label}. No changes yet.</p>}
          {flour > 0 && (
            <div className="flex items-center justify-between gap-3">
              <span>Total flour</span>
              <span className="flex items-center gap-2">
                <NumInput label="Total flour" value={fromGrams(flour, settings.weight, "flour")} className="!w-28 text-right"
                  onChange={(n) => { if (n) set({ formula: scaleFormula(b.formula, toGrams(n, settings.weight, "flour") / flour) }); }} />
                <span className="hint w-6">{settings.weight}</span>
              </span>
            </div>
          )}
          <button className="btn w-full" onClick={() => setEditing(true)}><Icon name="edit" className="h-5 w-5" /> Change ingredients or steps</button>
          <details><summary className="btn w-full">Show full recipe <Icon name="down" className="h-5 w-5" /></summary><FormulaView formula={b.formula} /></details>
          {shown.some((p) => p.group === "condition") && <Section title="Conditions">{list("condition")}</Section>}
        </div>
      )}

      {tab === "results" && <>
        <Section title="Ratings" action={<button className="btn btn-text" onClick={() => go("settings/params")}>Edit list</button>}>{list("result")}</Section>
        <Photos bakeId={id} />
        <div className="mt-8 space-y-3">
          {before && <button className="btn w-full" onClick={() => go(`compare/${before.id}/${id}`)}>Compare with {showDate(before.date)}{before.change && `, ${before.change}`}</button>}
          {r && vsNow.length > 0 && <button className="btn btn-main w-full" onClick={promote}>Make this my master recipe</button>}
          {promoted && vsNow.length === 0 && <p role="status" className="rounded-xl bg-accent-soft p-3">This is now your master recipe, version {master(r!).n}.</p>}
        </div>
      </>}

      {tab === "notes" && (
        <div className="mt-5 space-y-4">
          <Field label="Next time, try"><textarea value={b.nextTime} placeholder="You will see this before your next bake" onChange={(e) => set({ nextTime: e.target.value })} /></Field>
          <Field label="Comments"><textarea value={b.comments} onChange={(e) => set({ comments: e.target.value })} /></Field>
          <Field label="Baked on"><input type="date" value={b.date} onChange={(e) => e.target.value && set({ date: e.target.value })} /></Field>
          <button className="btn btn-bad w-full" onClick={() => {
            if (confirm("Delete this bake and its photos? This cannot be undone.")) { goBack("journal"); void deleteBake(id); }
          }}>Delete bake</button>
        </div>
      )}
    </>
  );
}

function Photos({ bakeId }: { bakeId: string }) {
  const { photos } = useStore();
  const mine = photos.filter((p) => p.bakeId === bakeId).sort((a, b) => a.createdAt - b.createdAt);
  const [kind, setKind] = useState<PhotoKind>("Crust");
  const [msg, setMsg] = useState("");
  const [zoom, setZoom] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const add = async (files: File[]) => {
    setMsg("Adding photo…");
    let failed = 0;
    for (const f of files) await addPhoto(bakeId, f, kind).catch(() => failed++);
    setMsg(failed ? `${failed === 1 ? "One photo" : `${failed} photos`} could not be added. Try a JPEG or PNG.` : "");
  };
  return (
    <Section title="Photos" hint={mine.length ? undefined : "Use the same angle each time to make comparing easier."}>
      {mine.length > 0 && (
        <div className="mb-3 grid grid-cols-3 gap-2">
          {mine.map((p) => (
            <button key={p.id} onClick={() => { setZoom(p.id); dialog.current?.showModal(); }} className="relative aspect-square overflow-hidden rounded-xl">
              <PhotoImg id={p.id} size="thumb" alt={`${p.kind} photo`} className="h-full w-full object-cover" />
              <span className="absolute bottom-1 left-1 rounded-md bg-surface px-1.5 text-sm">{p.kind}</span>
            </button>
          ))}
        </div>
      )}
      <Choice label="Photo type" value={kind} onChange={setKind} options={[["Crust", "Crust"], ["Crumb", "Crumb"], ["Other", "Other"]]} />
      <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) void add(f); }} />
      <button className="btn mt-2 w-full" onClick={() => file.current?.click()}><Icon name="camera" /> Add {kind === "Other" ? "" : `${kind.toLowerCase()} `}photo</button>
      <p role="status" className="hint mt-1">{msg}</p>
      <dialog ref={dialog} onClose={() => setZoom(null)} aria-label="Photo" className="m-auto w-full max-w-2xl bg-transparent p-3 text-ink backdrop:bg-black/80">
        {zoom && <div className="overflow-hidden rounded-2xl bg-surface">
          <PhotoImg id={zoom} size="full" alt="Bread" className="max-h-[75dvh] min-h-40 w-full object-contain" />
          <div className="flex justify-between p-2">
            <button className="btn btn-bad" onClick={() => { if (confirm("Delete this photo?")) { void removePhoto(zoom); dialog.current?.close(); } }}>Delete photo</button>
            <button className="btn" onClick={() => dialog.current?.close()}>Close</button>
          </div>
        </div>}
      </dialog>
    </Section>
  );
}
