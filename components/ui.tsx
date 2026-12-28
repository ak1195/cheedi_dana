"use client";
import { useEffect, useId, useState, useSyncExternalStore, type ReactNode } from "react";
import { cToF, fToC, fromGrams, num, toGrams } from "@/lib/calc";
import { photoUrl, useStore } from "@/lib/store";
import type { Param, Settings } from "@/lib/types";

/* ---------- routing: hash based, so a single cached page works offline ---------- */

const onHash = (l: () => void) => {
  window.addEventListener("hashchange", l);
  return () => window.removeEventListener("hashchange", l);
};
export const useRoute = () =>
  useSyncExternalStore(onHash, () => location.hash.replace(/^#\/?/, ""), () => "").split("/").map(decodeURIComponent);
export const go = (path: string) => { location.hash = `/${path}`; };
/** Navigate without leaving the current screen in the back history. */
export const swap = (path: string) => location.replace(`#/${path}`);

/* ---------- number entry ---------- */

export function NumInput({ value, onChange, label, digits = 2, className = "", placeholder }: {
  value: number | null | undefined; onChange: (n: number | null) => void; label?: string;
  digits?: number; className?: string; placeholder?: string;
}) {
  const [text, setText] = useState<string | null>(null);
  return (
    <input
      type="text" inputMode="decimal" autoComplete="off" aria-label={label} placeholder={placeholder}
      className={`tnum ${className}`}
      value={text ?? (value == null ? "" : num(value, digits))}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const t = e.target.value.replace(",", ".");
        if (!/^\d*\.?\d*$/.test(t)) return;
        setText(t);
        onChange(t === "" || t === "." ? null : Number(t));
      }}
      onBlur={() => setText(null)}
    />
  );
}

export function DurationInput({ value, onChange, label }: { value: number | null; onChange: (n: number | null) => void; label: string }) {
  const h = value == null ? null : Math.floor(value / 60), m = value == null ? null : Math.round(value % 60);
  const join = (a: number | null, b: number | null) => onChange(a == null && b == null ? null : (a ?? 0) * 60 + (b ?? 0));
  return (
    <div className="flex items-center gap-1.5">
      <NumInput label={`${label}, hours`} value={h || null} placeholder="0" digits={0} onChange={(x) => join(x, m)} className="text-center !px-1" />
      <span className="hint">h</span>
      <NumInput label={`${label}, minutes`} value={m} placeholder="–" digits={0} onChange={(x) => join(h || null, x)} className="text-center !px-1" />
      <span className="hint">min</span>
    </div>
  );
}

export function TempInput({ value, onChange, label }: { value: number | null; onChange: (n: number | null) => void; label: string }) {
  const { settings } = useStore();
  const f = settings.temp === "F";
  return (
    <div className="flex items-center gap-1.5">
      <NumInput label={`${label}, °${settings.temp}`} digits={1} placeholder="–" value={value == null ? null : f ? cToF(value) : value}
        onChange={(n) => onChange(n == null ? null : f ? fToC(n) : n)} className="text-center !px-1" />
      <span className="hint">°{settings.temp}</span>
    </div>
  );
}

/* ---------- parameter values ---------- */

export function unitOf(p: Param, s: Settings): string {
  return p.unit === "temp" ? `°${s.temp}` : p.unit === "length" ? s.length : p.unit === "weight" ? s.weight : "";
}
export function toShown(p: Param, v: number, s: Settings): number {
  if (p.unit === "temp") return s.temp === "F" ? cToF(v) : v;
  if (p.unit === "length") return s.length === "in" ? v / 2.54 : v;
  if (p.unit === "weight") return fromGrams(v, s.weight, "other");
  return v;
}
function toStored(p: Param, v: number, s: Settings): number {
  if (p.unit === "temp") return s.temp === "F" ? fToC(v) : v;
  if (p.unit === "length") return s.length === "in" ? v * 2.54 : v;
  if (p.unit === "weight") return toGrams(v, s.weight, "other");
  return v;
}
export function showValue(p: Param, v: number | undefined, s: Settings): string {
  if (v == null) return "—";
  if (p.type === "score") return `${v} of 5`;
  if (p.type === "balance") return v === 3 ? "Just right" : `${Math.abs(v - 3) === 1 ? "A bit" : "Too"} ${(v < 3 ? p.low : p.high).toLowerCase()}`;
  const u = unitOf(p, s);
  return `${num(toShown(p, v, s), 1)}${u.startsWith("°") ? u : u && ` ${u}`}`;
}

export function Grain({ filled, className = "" }: { filled: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 32" className={className} aria-hidden>
      <path d="M12 2C18 8 21 14 21 20c0 6-4 10-9 10S3 26 3 20C3 14 6 8 12 2Z"
        fill={filled ? "var(--grain)" : "transparent"} stroke={filled ? "var(--grain)" : "var(--muted)"} strokeWidth="1.75" />
      <path d="M12 9v16" stroke={filled ? "var(--surface)" : "var(--muted)"} strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function ParamInput({ param: p, value, onChange }: { param: Param; value: number | undefined; onChange: (v: number | null) => void }) {
  const { settings } = useStore();
  const id = useId();
  if (p.type === "number")
    return (
      <div className="flex items-center justify-between gap-4 py-1.5">
        <span id={id}>{p.name}</span>
        <div className="flex w-32 shrink-0 items-center gap-2">
          <NumInput label={p.name} digits={1} placeholder="–" value={value == null ? null : toShown(p, value, settings)}
            onChange={(n) => onChange(n == null ? null : toStored(p, n, settings))} className="text-right" />
          <span className="hint w-6">{unitOf(p, settings)}</span>
        </div>
      </div>
    );
  return (
    <div className="flex items-center gap-2 py-1.5" role="group" aria-labelledby={id}>
      <div className="min-w-0 flex-1 leading-tight">
        <span id={id} className="block">{p.name}</span>
        <span className="hint block text-sm">{value != null ? showValue(p, value, settings) : [p.low, p.high.toLowerCase()].filter(Boolean).join(" to ")}</span>
      </div>
      <div className="-mr-1.5 flex shrink-0">
        {[1, 2, 3, 4, 5].map((n) => {
          const on = value === n;
          return (
            <button key={n} type="button" aria-pressed={on} aria-label={`${p.name}: ${showValue(p, n, settings)}`}
              onClick={() => onChange(on ? null : n)}
              className="flex h-12 w-9 items-center justify-center rounded-lg active:bg-sunk">
              {p.type === "score"
                ? <Grain filled={value != null && n <= value} className="h-7 w-5" />
                : <span className={`block rounded-full border-2 ${n === 3 ? "h-6 w-6" : "h-4 w-4"} ${on ? "border-grain bg-grain" : "border-muted"}`} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- small pieces ---------- */

const ICONS = {
  back: "M15 5l-7 7 7 7", plus: "M12 5v14M5 12h14", close: "M6 6l12 12M18 6L6 18", up: "M12 19V5M6 11l6-6 6 6",
  next: "M9 5l7 7-7 7", down: "M6 9l6 6 6-6", edit: "M4 20h4L19 9l-4-4L4 16v4z",
  today: "M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4M12 8a4 4 0 100 8 4 4 0 000-8z",
  recipes: "M6 4h11a1 1 0 011 1v15H7a2 2 0 01-2-2V5a1 1 0 011-1zM5 18a2 2 0 012-2h11M9 8h5",
  journal: "M5 6h14v14H5zM5 10h14M9 3v4M15 3v4",
  progress: "M4 19h16M5 15l4-5 4 3 6-8",
  settings: "M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4",
  camera: "M4 8h4l2-3h4l2 3h4v11H4zM12 10a3.5 3.5 0 100 7 3.5 3.5 0 000-7z",
};
export function Icon({ name, className = "h-6 w-6" }: { name: keyof typeof ICONS; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      className={`shrink-0 ${className}`} aria-hidden><path d={ICONS[name]} /></svg>
  );
}

export function IconButton({ icon, label, onClick, className = "" }: { icon: keyof typeof ICONS; label: string; onClick: () => void; className?: string }) {
  return (
    <button type="button" aria-label={label} onClick={onClick}
      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl active:bg-sunk ${className}`}><Icon name={icon} /></button>
  );
}

export function Head({ title, back, action, sub }: { title: string; back?: () => void; action?: ReactNode; sub?: ReactNode }) {
  return (
    <header className="flex items-start gap-1 pb-4 pt-3">
      {back && <IconButton icon="back" label="Back" onClick={back} className="-ml-3" />}
      <div className="min-w-0 flex-1 py-2"><h1 className="break-words">{title}</h1>{sub && <div className="hint mt-1">{sub}</div>}</div>
      {action}
    </header>
  );
}

export function Section({ title, children, action, hint }: { title: string; children: ReactNode; action?: ReactNode; hint?: string }) {
  return (
    <section className="mt-7">
      <div className="mb-2 flex min-h-8 items-center justify-between gap-3"><h2>{title}</h2>{action}</div>
      {hint && <p className="hint -mt-1 mb-3">{hint}</p>}
      {children}
    </section>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block"><span className="label">{label}</span>{children}</label>;
}

export function Choice<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex rounded-xl bg-sunk p-1">
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}
          className={`min-h-11 flex-1 rounded-lg px-3 ${v === value ? "bg-surface font-semibold shadow-sm" : "text-muted"}`}>{text}</button>
      ))}
    </div>
  );
}

export function PhotoImg({ id, size, alt, className = "" }: { id: string; size: "full" | "thumb"; alt: string; className?: string }) {
  const [got, setGot] = useState<{ id: string; url: string | null }>();
  useEffect(() => {
    let live = true;
    photoUrl(id, size).then((url) => live && setGot({ id, url }), () => live && setGot({ id, url: null }));
    return () => { live = false; };
  }, [id, size]);
  const url = got?.id === id ? got.url : undefined;
  if (url === null) return <div className={`hint flex items-center justify-center bg-sunk p-2 text-center ${className}`}>Photo unavailable</div>;
  // eslint-disable-next-line @next/next/no-img-element -- local blob, nothing for next/image to optimise
  return url ? <img src={url} alt={alt} className={className} /> : <div className={`bg-sunk ${className}`} />;
}
