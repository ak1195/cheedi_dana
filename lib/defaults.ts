import { applyMethod, uid } from "./calc.ts";
import type { Formula, Method, Param, Settings } from "./types.ts";

export const SETTINGS: Settings = { id: "settings", weight: "g", cups: false, temp: "C", length: "cm", lastBackup: null, remindedAt: null };

export const METHODS: Method[] = [
  { id: "straight", name: "Straight dough", description: "Everything mixed at once.", order: 0, preps: [] },
  {
    id: "poolish", name: "Poolish", order: 1,
    description: "A wet pre-ferment of equal flour and water, left to bubble before mixing.",
    preps: [{ name: "Poolish", minutes: 480, tempC: 24, flourPct: 33, waterPct: 100, yeastPct: 0.25 }],
  },
  {
    id: "biga", name: "Biga", description: "A stiff pre-ferment, usually left overnight somewhere cool.", order: 2,
    preps: [{ name: "Biga", minutes: 720, tempC: 18, flourPct: 40, waterPct: 55, yeastPct: 0.25 }],
  },
  {
    id: "autolyse", name: "Autolyse", order: 3,
    description: "Flour and water rest together first, so the bran softens and kneading is easier.",
    preps: [{ name: "Autolyse", minutes: 40, tempC: null, flourPct: 100, waterPct: 70, yeastPct: 0 }],
  },
  {
    id: "tangzhong", name: "Tangzhong", description: "A little flour cooked with water into a paste, for a softer loaf.", order: 4,
    preps: [{ name: "Tangzhong", minutes: 5, tempC: 65, flourPct: 6, waterPct: 500, yeastPct: 0 }],
  },
];

const p = (
  id: string, name: string, group: Param["group"], type: Param["type"], low = "", high = "", unit: Param["unit"] = "",
) => ({ id, name, group, type, low, high, unit });

export const PARAMS: Param[] = [
  p("room", "Kitchen temperature", "condition", "number", "", "", "temp"),
  p("doughTemp", "Dough temperature", "condition", "number", "", "", "temp"),
  p("overall", "Overall", "result", "score", "Poor", "Excellent"),
  p("rise", "Rise", "result", "score", "Flat", "Tall"),
  p("softness", "Softness", "result", "score", "Hard", "Soft"),
  p("crumb", "Crumb openness", "result", "score", "Dense", "Airy"),
  p("crust", "Crust", "result", "score", "Poor", "Excellent"),
  p("flavour", "Flavour", "result", "score", "Poor", "Excellent"),
  p("moisture", "Moisture", "result", "balance", "Dry", "Gummy"),
  p("height", "Loaf height", "result", "number", "", "", "length"),
  p("weight", "Baked weight", "result", "number", "", "", "weight"),
].map((x, order) => ({ ...x, order, hidden: false }));

/** Starting point for a new recipe; the user edits it before saving. */
export function starterFormula(): Formula {
  const i = (name: string, kind: Formula["stages"][0]["ingredients"][0]["kind"], grams: number) => ({ id: uid(), name, kind, grams });
  const s = (name: string, minutes: number, tempC: number | null = null) => ({ id: uid(), name, minutes, tempC });
  return applyMethod(
    {
      method: "",
      stages: [{
        id: uid(), name: "Final dough", type: "main", minutes: null, tempC: null,
        ingredients: [
          i("Whole wheat flour", "flour", 120), i("Water", "water", 90), i("Instant yeast", "yeast", 1.2),
          i("Salt", "salt", 2.4), i("Oil", "oil", 6),
        ],
      }],
      steps: [s("Knead", 10), s("First rise", 60, 26), s("Shape", 5), s("Final proof", 45, 28), s("Bake", 30, 190), s("Cool", 60)],
    },
    METHODS[1],
  );
}
