import assert from "node:assert/strict";
import { test } from "node:test";
import { applyMethod, basisGrams, cToF, cupsAndSpoons, DENSITY, diffFormula, duration, fToC, fromGrams, guessKind, removeStage, scaleFormula, toGrams, totals } from "./calc.ts";
import { METHODS, starterFormula } from "./defaults.ts";

const near = (a: number, b: number, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≉ ${b}`);

test("120 g flour scales to 300 g with every ratio intact", () => {
  const f = starterFormula();
  const s = scaleFormula(f, 300 / basisGrams(f, "flour"));
  near(totals(s).flour, 300);
  near(basisGrams(s, "i:Water"), 225);
  near(basisGrams(s, "i:Salt"), 6);
  near(totals(s).hydration!, totals(f).hydration!);
  assert.deepEqual(diffFormula(f, s), []);
});

test("switching methods never changes overall quantities", () => {
  let f = starterFormula();
  const before = totals(f);
  for (const m of [...METHODS, ...METHODS]) {
    f = applyMethod(f, m);
    near(totals(f).flour, before.flour);
    near(totals(f).dough, before.dough);
    near(basisGrams(f, "i:Instant yeast"), 1.2);
    assert.equal(f.stages.length, m.preps.length + 1);
    assert.ok(f.stages.every((s) => s.ingredients.every((i) => i.grams >= 0)));
  }
});

test("removing a stage keeps its ingredients as single lines", () => {
  const f = starterFormula(), g = removeStage(f, f.stages[0].id, "Straight dough");
  assert.equal(g.stages.length, 1);
  assert.equal(g.method, "Straight dough");
  assert.equal(g.stages[0].ingredients.length, 5);
  near(totals(g).dough, totals(f).dough);
  near(basisGrams(g, "flour"), 120);
});

test("poolish takes a third of the flour with equal water", () => {
  const [poolish] = starterFormula().stages;
  near(poolish.ingredients[0].grams, 39.6);
  near(poolish.ingredients[1].grams, 39.6);
});

test("a prep stage cannot use more water than the recipe has", () => {
  const f = applyMethod(starterFormula(), { ...METHODS[1], preps: [{ ...METHODS[1].preps[0], waterPct: 900 }] });
  near(basisGrams(f, "i:Water"), 90);
});

test("diff reports real changes only", () => {
  const a = starterFormula(), b = structuredClone(a);
  b.stages[1].ingredients.find((i) => i.kind === "water")!.grams += 6;
  b.steps[4].tempC = 200;
  b.stages[0].minutes = 600;
  b.stages[1].ingredients[0].brand = "Brand A";
  assert.deepEqual(diffFormula(a, b).map((c) => c.label).sort(),
    ["Bake temperature", "Poolish time", "Water", "Whole wheat flour brand"]);
});

test("unit conversions round-trip", () => {
  near(cToF(190), 374);
  near(fToC(cToF(37)), 37);
  near(toGrams(1, "cup", "flour"), 120);
  near(fromGrams(toGrams(2.5, "tsp", "yeast"), "tsp", "yeast"), 2.5);
  near(toGrams(1, "lb", "water"), 453.59237);
});

test("cups and spoons read naturally and stay close to the real amount", () => {
  assert.equal(cupsAndSpoons(120, "flour"), "1 cup");
  assert.equal(cupsAndSpoons(300, "flour"), "2½ cups");
  assert.equal(cupsAndSpoons(90, "water"), "⅓ cup + 2 tsp");
  assert.equal(cupsAndSpoons(6, "salt"), "1 tsp");
  assert.equal(cupsAndSpoons(0.05, "yeast"), "tiny pinch");
  const F: Record<string, number> = { "⅛": 1 / 8, "¼": 1 / 4, "⅜": 3 / 8, "⅓": 1 / 3, "½": 1 / 2, "⅝": 5 / 8, "⅔": 2 / 3, "¾": 3 / 4, "⅞": 7 / 8 };
  const U: Record<string, number> = { cup: 240, cups: 240, tbsp: 15, tsp: 5 };
  for (let ml = 1; ml < 1500; ml += 0.7) {
    const back = cupsAndSpoons(ml * DENSITY.water, "water").split(" + ").reduce((t, x) => {
      const m = /^(\d*)(\D?) (\w+)$/.exec(x)!;
      return t + (Number(m[1]) + (F[m[2]] ?? 0)) * U[m[3]];
    }, 0);
    assert.ok(Math.abs(back - ml) <= 4, `${ml} ml shown as ${back} ml`);
  }
});

test("small helpers", () => {
  assert.equal(guessKind("Aashirvaad atta"), "flour");
  assert.equal(guessKind("Vital wheat gluten"), "gluten");
  assert.equal(guessKind("Milk"), "milk");
  assert.equal(guessKind("Sunflower seeds"), "seeds");
  assert.equal(duration(480), "8 h");
  assert.equal(duration(95), "1 h 35 min");
});
