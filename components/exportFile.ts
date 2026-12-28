"use client";
import { diffFormula, localDate, num, showDate, timing, totals } from "@/lib/calc";
import { getState, photoFiles, sortBakes, startedFrom } from "@/lib/store";
import type { Formula } from "@/lib/types";
import { paramsFor } from "./BakePage";
import { amount, weight } from "./Recipes";
import { showValue } from "./ui";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const para = (label: string, text: string) => (text.trim() ? `<p><b>${label}:</b> ${esc(text.trim()).replace(/\n/g, "<br>")}</p>` : "");
const longDate = (iso: string) => esc(showDate(iso, { day: "numeric", month: "long", year: "numeric" }));

const CSS = `body{font:16px/1.5 system-ui,sans-serif;color:#222;background:#fff;max-width:640px;margin:0 auto;padding:20px;overflow-wrap:anywhere}
h1,h2,h3{line-height:1.2}h2{margin-top:2.5em;border-bottom:2px solid #222;padding-bottom:4px}section{margin:1.5em 0 2.5em}
table{border-collapse:collapse;width:100%;margin:.75em 0}td,th{text-align:left;padding:5px 8px 5px 0;border-bottom:1px solid #ddd;vertical-align:top}
td+td{text-align:right;white-space:nowrap}caption{text-align:left;font-weight:600}img{max-width:100%;border-radius:8px}figure{margin:1em 0}summary{padding:8px 0}`;

function formulaHtml(f: Formula): string {
  const { settings: s } = getState();
  const t = totals(f);
  const when = (x: { minutes: number | null; tempC: number | null }) => timing(x, s.temp);
  return `<p>${esc(f.method)}, ${weight(t.flour, s)} flour, ${t.hydration == null ? "no" : `${num(t.hydration, 0)}%`} hydration</p>` +
    f.stages.map((st) => `<table><caption>${esc(st.name)}${st.type === "prep" && when(st) ? ` (${when(st)})` : ""}</caption>${st.ingredients.map((i) =>
      `<tr><td>${esc(i.name)}${i.brand?.trim() ? ` (${esc(i.brand.trim())})` : ""}</td><td>${t.flour ? `${num((i.grams / t.flour) * 100, 1)}%` : ""}</td><td>${amount(i.grams, i.kind, s)}</td></tr>`).join("")}</table>${para("Note", st.note ?? "")}`).join("") +
    (f.steps.length ? `<table><caption>Steps</caption>${f.steps.map((x) => `<tr><td>${esc(x.name)}${x.note ? `<br><small>${esc(x.note)}</small>` : ""}</td><td>${when(x)}</td></tr>`).join("")}</table>` : "");
}

/** One HTML file that people can read anywhere and that Restore can read back. */
export async function buildExport(): Promise<File> {
  const { recipes, bakes, photos, params, methods, brands, settings } = getState();
  const parts: BlobPart[] = [
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cheedi Daana, ${longDate(localDate())}</title><style>${CSS}</style></head><body>`,
    `<h1>Cheedi Daana</h1><p>Everything saved up to ${longDate(localDate())}. To put it back in the app, open Settings and choose Restore.</p>`,
    `<h2>Recipes</h2>`,
  ];
  for (const r of recipes) {
    const [now, ...old] = [...r.versions].reverse();
    parts.push(`<section><h3>${esc(r.name)}, version ${now.n}</h3>${formulaHtml(now.formula)}${para("Notes", r.notes)}`,
      ...old.map((v) => `<details><summary>Version ${v.n}, ${longDate(localDate(new Date(v.savedAt)))}</summary>${formulaHtml(v.formula)}</details>`), `</section>`);
  }
  parts.push(`<h2>Bakes</h2>`);
  for (const b of sortBakes(bakes)) {
    const from = startedFrom(b, { bakes, recipes });
    const changes = from ? diffFormula(from.formula, b.formula, settings.temp) : [];
    const values = paramsFor(params, [b]).filter((p) => b.values[p.id] != null);
    parts.push(`<section><h3>${longDate(b.date)}, ${esc(b.recipeName)}</h3>`, para("What I changed", b.change), para("Why", b.why),
      values.length ? `<table>${values.map((p) => `<tr><td>${esc(p.name)}</td><td>${esc(showValue(p, b.values[p.id], settings))}</td></tr>`).join("")}</table>` : "",
      para(`Compared with ${esc(from?.label ?? "")}`, changes.map((c) => `${c.label}: ${c.from} → ${c.to}`).join("\n")),
      para("Comments", b.comments), para("Next time", b.nextTime), `<details><summary>Ingredients and steps</summary>${formulaHtml(b.formula)}</details>`);
    for (const p of photos.filter((x) => x.bakeId === b.id)) {
      const f = await photoFiles(p.id);
      // Packed into a Blob straight away so many photos do not pile up in memory as text.
      if (f) parts.push(new Blob([`<figure><img alt="${p.kind}" data-photo="${esc(p.id)}" data-thumb="${f.thumb}" src="${f.full}"><figcaption>${p.kind}</figcaption></figure>`]));
    }
    parts.push(`</section>`);
  }
  if (brands.some((b) => b.note.trim())) parts.push(`<h2>Brand notes</h2>`, ...brands.map((b) => para(`${esc(b.brand)}, ${esc(b.name)}`, b.note)));
  const data = JSON.stringify({ app: "cheedi-daana", format: 1, exportedAt: Date.now(), settings, recipes, bakes, photos, params, methods, brands, blobs: [] });
  parts.push(`<script type="application/json" id="cheedi-daana">${data.replace(/</g, "\\u003c")}</script></body></html>`);
  return new File(parts, `cheedi-daana-${localDate()}.html`, { type: "text/html" });
}
