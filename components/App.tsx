"use client";
import { useEffect } from "react";
import { load, useStore } from "@/lib/store";
import { BakePage } from "./BakePage";
import { applyUpdate, startOffline, useUpdate } from "./offline";
import { Compare, Progress } from "./Progress";
import { RecipeEdit, RecipePage, Recipes } from "./Recipes";
import { Settings } from "./Settings";
import { CopyBake, Journal, Today } from "./Today";
import { Icon, useRoute } from "./ui";

const TABS = [["", "Today", "today"], ["recipes", "Recipes", "recipes"], ["journal", "Journal", "journal"], ["progress", "Progress", "progress"]] as const;

function Screen({ route: [a, b, ...rest] }: { route: string[] }) {
  if (a === "recipes") return <Recipes />;
  if (a === "recipe" && b === "new") return <RecipeEdit />;
  if (a === "recipe" && b) return rest[0] === "edit" ? <RecipeEdit id={b} /> : <RecipePage id={b} />;
  if (a === "journal") return <Journal />;
  if (a === "copy") return <CopyBake />;
  if (a === "bake" && b) return <BakePage id={b} />;
  if (a === "progress") return <Progress id={b} />;
  if (a === "compare") return <Compare ids={[b, ...rest].filter(Boolean)} />;
  if (a === "settings") return <Settings page={b} />;
  return <Today />;
}

export default function App() {
  const { status, saveError } = useStore();
  const route = useRoute();
  const update = useUpdate();
  const path = route.join("/");
  const editing = route[0] === "recipe" && (route[1] === "new" || route[2] === "edit");
  // Swapping bakes inside Compare or Progress should not jump to the top.
  const scrollKey = route[0] === "compare" || route[0] === "progress" ? route[0] : path;
  useEffect(() => { void load(); void startOffline(); }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [scrollKey]);

  if (status === "loading") return <main className="flex min-h-dvh items-center justify-center font-display text-2xl font-semibold text-muted">Cheedi Daana</main>;
  if (status === "failed")
    return <main className="mx-auto max-w-md p-6"><h1>Your recipes could not be opened</h1><p className="my-4">The browser blocked storage on this phone. Leave private browsing if it is on, then reload.</p><button className="btn btn-main" onClick={() => location.reload()}>Reload</button></main>;

  const tab = route[0] === "recipe" ? "recipes" : route[0] === "bake" ? "journal" : route[0] === "copy" ? "" : route[0] === "compare" ? "progress" : route[0];
  return (
    <>
      <main className={`mx-auto max-w-xl px-4 pt-[env(safe-area-inset-top)] ${editing ? "" : "pb-28"}`}>
        {saveError && <p role="alert" className="mt-3 rounded-xl border border-bad p-3 text-bad">{saveError}</p>}
        {update && !editing && <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-accent-soft p-3">A new version is ready.<button className="btn btn-main" onClick={applyUpdate}>Update</button></div>}
        <Screen key={scrollKey} route={route} />
      </main>
      {!editing && (
        <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto flex max-w-xl">
            {TABS.map(([to, label, icon]) => (
              <a key={to} href={`#/${to}`} aria-current={tab === to ? "page" : undefined}
                className={`flex min-h-16 flex-1 flex-col items-center justify-center text-sm ${tab === to ? "font-semibold text-accent" : "text-muted"}`}><Icon name={icon} />{label}</a>
            ))}
          </div>
        </nav>
      )}
    </>
  );
}
