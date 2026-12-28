export const KINDS = [
  "flour", "gluten", "water", "milk", "curd", "yeast", "salt",
  "sugar", "honey", "oil", "butter", "seeds", "other",
] as const;
export type Kind = (typeof KINDS)[number];

export type WeightUnit = "g" | "kg" | "oz" | "lb";
export type VolumeUnit = "ml" | "tsp" | "tbsp" | "cup";
export type Unit = WeightUnit | VolumeUnit;

/** Amounts are always stored in grams. Settings decide how they are shown. */
export type Ingredient = {
  id: string;
  name: string;
  kind: Kind;
  grams: number;
  brand?: string;
};

/** Temperatures are stored in °C and durations in minutes. */
export type Stage = {
  id: string;
  name: string;
  type: "prep" | "main";
  ingredients: Ingredient[];
  minutes: number | null;
  tempC: number | null;
  note?: string;
};

export type Step = {
  id: string;
  name: string;
  minutes: number | null;
  tempC: number | null;
  note?: string;
};

export type Formula = { method: string; stages: Stage[]; steps: Step[] };

export type RecipeVersion = {
  n: number;
  formula: Formula;
  savedAt: number;
  note: string;
};

/** The last entry in `versions` is the current master. */
export type Recipe = {
  id: string;
  name: string;
  notes: string;
  versions: RecipeVersion[];
  createdAt: number;
  updatedAt: number;
};

export type Bake = {
  id: string;
  recipeId: string;
  recipeName: string;
  version: number;
  copiedFrom?: string; // id of the bake this one was copied from
  date: string; // local YYYY-MM-DD
  formula: Formula;
  change: string;
  why: string;
  values: Record<string, number>;
  comments: string;
  nextTime: string;
  createdAt: number;
  updatedAt: number;
};

export type PhotoKind = "Crust" | "Crumb" | "Other";
export type Photo = { id: string; bakeId: string; kind: PhotoKind; createdAt: number };
export type PhotoBlobs = { id: string; full: Blob; thumb: Blob };

export type ParamType = "score" | "balance" | "number";
export type ParamUnit = "" | "temp" | "length" | "weight";
export type Param = {
  id: string;
  name: string;
  group: "condition" | "result";
  type: ParamType;
  unit: ParamUnit;
  low: string;
  high: string;
  order: number;
  hidden: boolean;
};

export type MethodPrep = {
  name: string;
  minutes: number | null;
  tempC: number | null;
  flourPct: number; // share of the recipe's total flour
  waterPct: number; // relative to this stage's flour
  yeastPct: number; // relative to this stage's flour
};
export type Method = { id: string; name: string; description: string; order: number; preps: MethodPrep[] };

export type BrandNote = { id: string; name: string; brand: string; note: string };

export type Settings = {
  id: "settings";
  weight: "g" | "oz";
  cups: boolean; // show ingredients in cups and spoons; totals stay in `weight`
  temp: "C" | "F";
  length: "cm" | "in";
  lastBackup: number | null;
  remindedAt: number | null; // when the download reminder was last put off
};
