"use client";
import { useRef, useState } from "react";
import { localDate, showDate } from "@/lib/calc";
import { copyBake, saveSettings, sortBakes, unsavedCount, useStore } from "@/lib/store";
import { BakeRow } from "./BakeRow";
import { goBack } from "./nav";
import { Empty } from "./Recipes";
import { useDownload } from "./useDownload";
import { go, Head, Icon, IconButton, Section, swap } from "./ui";

const RECENT = 10;
const REMIND_AFTER = 5;

function Reminder() {
  const { settings } = useStore();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const { download, label } = useDownload(setBusy, setMsg);
  return (
    <section className="card mb-6">
      <h2>Save a copy of your bakes</h2>
      <p role="status" className="hint mb-3 mt-1">{msg || (settings.lastBackup ? "You have added new recipes or bakes since your last download." : "Your recipes and bakes are only on this phone. Download them so you never lose them.")}</p>
      <div className="flex gap-2">
        <button className="btn btn-main flex-1" disabled={busy} onClick={() => void download()}>{label}</button>
        <button className="btn" disabled={busy} onClick={() => void saveSettings({ remindedAt: Date.now() })}>Later</button>
      </div>
    </section>
  );
}

export function Today() {
  const { bakes, recipes, settings } = useStore();
  const sheet = useRef<HTMLDialogElement>(null);
  const now = new Date();
  const today = localDate(now), yesterday = localDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const all = sortBakes(bakes);
  const days = [...new Set([today, ...all.slice(0, RECENT).map((b) => b.date)])].sort().reverse();
  const heading = (d: string) => (d === today ? "Today" : d === yesterday ? "Yesterday" : showDate(d, { weekday: "short", day: "numeric", month: "long" }));
  return (
    <>
      <Head title="Cheedi Daana" action={<IconButton icon="settings" label="Settings" onClick={() => go("settings")} className="-mr-2" />} />
      {unsavedCount({ bakes, recipes, settings }) >= REMIND_AFTER && <Reminder />}
      {!recipes.length && !bakes.length ? <Empty /> : (
        <div className="space-y-6 pb-16">
          {days.map((d) => {
            const list = all.slice(0, RECENT).filter((b) => b.date === d);
            return (
              <section key={d}>
                <h2 className="mb-2 flex items-baseline justify-between gap-3">{heading(d)}
                  {(d === today || d === yesterday) && <span className="hint font-sans font-normal">{showDate(d, { weekday: "short", day: "numeric", month: "short" })}</span>}</h2>
                {list.length ? <div className="card rows !py-1">{list.map((b) => <BakeRow key={b.id} bake={b} hideDate />)}</div>
                  : <button className="btn btn-text !px-0" onClick={() => sheet.current?.showModal()}>Start a bake</button>}
              </section>
            );
          })}
          {all.length > RECENT && <button className="btn btn-text !px-0" onClick={() => go("journal")}>See older bakes in Journal</button>}
        </div>
      )}
      {(recipes.length > 0 || bakes.length > 0) && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-10 mx-auto flex max-w-xl justify-end px-4">
          <button aria-label="Add" aria-haspopup="dialog" onClick={() => sheet.current?.showModal()}
            className="pointer-events-auto flex h-14 w-14 items-center justify-center rounded-full bg-accent text-on-accent shadow-lg active:brightness-90"><Icon name="plus" className="h-7 w-7" /></button>
        </div>
      )}
      <dialog ref={sheet} aria-label="Add" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
        className="mx-auto mb-0 mt-auto w-full max-w-xl rounded-t-3xl border border-line bg-surface text-ink backdrop:bg-black/70">
        <div className="rows px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-2">
          {([
            [recipes.length > 0, "Bake a recipe", "Start from a master recipe", recipes.length === 1 ? `recipe/${recipes[0].id}` : "recipes"],
            [bakes.length > 0, "Copy a past bake", "Change a few things and try again", "copy"],
            [true, "New recipe", "Add another master recipe", "recipe/new"],
          ] as const).filter(([show]) => show).map(([, title, text, to]) => (
            <button key={to} onClick={() => go(to)} className="flex min-h-16 w-full items-center justify-between gap-3 py-2 text-left">
              <span><span className="block font-semibold">{title}</span><span className="hint block text-sm">{text}</span></span><Icon name="next" className="h-5 w-5 text-muted" />
            </button>
          ))}
          <button className="btn btn-text w-full" onClick={() => sheet.current?.close()}>Cancel</button>
        </div>
      </dialog>
    </>
  );
}

export function CopyBake() {
  const { bakes } = useStore();
  return (
    <>
      <Head title="Copy a past bake" back={() => goBack("")} sub="Pick one to start a new bake from it today. The original stays as it is." />
      {bakes.length ? <div className="card rows !py-1">{sortBakes(bakes).map((b) => <BakeRow key={b.id} bake={b} onOpen={() => swap(`bake/${copyBake(b)}`)} />)}</div> : <p className="hint">No bakes yet.</p>}
    </>
  );
}

export function Journal() {
  const { bakes } = useStore();
  const today = localDate();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [day, setDay] = useState<string | null>(null);
  const [y, m] = month.split("-").map(Number);
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7, days = new Date(y, m, 0).getDate();
  const shift = (n: number) => { setMonth(localDate(new Date(y, m - 1 + n, 1)).slice(0, 7)); setDay(null); };
  const list = sortBakes(bakes.filter((b) => (day ? b.date === day : b.date.startsWith(month))));
  const count = (d: string) => bakes.filter((b) => b.date === d).length;
  return (
    <>
      <Head title="Journal" />
      <div className="card !px-2">
        <div className="mb-1 flex items-center justify-between">
          <IconButton icon="back" label="Previous month" onClick={() => shift(-1)} />
          <h2>{showDate(`${month}-01`, { month: "long", year: "numeric" })}</h2>
          <IconButton icon="next" label="Next month" onClick={() => shift(1)} />
        </div>
        <div className="grid grid-cols-7 text-center">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d} className="hint pb-1 text-sm">{d}</span>)}
          {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
          {Array.from({ length: days }, (_, i) => {
            const d = `${month}-${String(i + 1).padStart(2, "0")}`, n = count(d);
            return (
              <button key={d} disabled={!n} onClick={() => setDay(day === d ? null : d)} aria-pressed={day === d}
                aria-label={`${showDate(d)}, ${n === 1 ? "1 bake" : `${n} bakes`}`}
                className={`tnum relative mx-auto flex h-11 w-11 items-center justify-center rounded-full ${day === d ? "bg-accent text-on-accent" : n ? "bg-grain-soft font-semibold" : "text-muted"} ${d === today ? "ring-2 ring-inset ring-accent" : ""}`}>
                {i + 1}{n > 1 && <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-surface text-xs text-ink ring-1 ring-line">{n}</span>}
              </button>
            );
          })}
        </div>
      </div>
      <Section title={day ? showDate(day, { weekday: "long", day: "numeric", month: "long" }) : "This month"} action={day && <button className="btn btn-text" onClick={() => setDay(null)}>Show month</button>}>
        {list.length ? <div className="card rows !py-1">{list.map((b) => <BakeRow key={b.id} bake={b} />)}</div>
          : <p className="hint">No bakes in this month. Start one from a recipe, then change its date if you baked it earlier.</p>}
      </Section>
    </>
  );
}
