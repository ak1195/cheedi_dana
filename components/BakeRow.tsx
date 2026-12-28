"use client";
import { showDate, totals } from "@/lib/calc";
import { useStore } from "@/lib/store";
import type { Bake } from "@/lib/types";
import { go, Grain, PhotoImg } from "./ui";
import { weight } from "./Recipes";

export function BakeRow({ bake: b, hideName, hideDate, picked, onPick, onOpen }: { bake: Bake; hideName?: boolean; hideDate?: boolean; picked?: boolean; onPick?: () => void; onOpen?: () => void }) {
  const { photos, settings } = useStore();
  const photo = photos.find((p) => p.bakeId === b.id);
  const score = b.values.overall;
  return (
    <div className="flex items-center gap-2 py-2">
      {onPick && (
        <label className="-ml-2 flex h-12 w-11 shrink-0 items-center justify-center">
          <input type="checkbox" checked={picked} onChange={onPick} className="h-6 w-6 accent-[var(--accent)]" aria-label={`Compare bake from ${showDate(b.date)}`} />
        </label>
      )}
      <button onClick={onOpen ?? (() => go(`bake/${b.id}`))} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 text-left">
        {photo ? <PhotoImg id={photo.id} size="thumb" alt="" className="h-14 w-14 shrink-0 rounded-lg object-cover" /> : <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-sunk"><Grain filled={false} className="h-7 opacity-50" /></span>}
        <span className="min-w-0 flex-1">
          <span className="block font-semibold leading-tight">{hideName ? showDate(b.date) : b.recipeName}</span>
          <span className="hint line-clamp-2 leading-snug">{hideName || hideDate ? "" : `${showDate(b.date)}, `}{b.change || `${weight(totals(b.formula).flour, settings)} flour, ${b.formula.method}`}</span>
        </span>
        <span className="tnum flex shrink-0 items-center gap-1">{score ? <><span className="sr-only">Overall</span><Grain filled className="h-5" /><b>{score}</b></> : <span className="hint text-sm">Not rated</span>}</span>
      </button>
    </div>
  );
}
