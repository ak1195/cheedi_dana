"use client";
import { go } from "./ui";

let moves = 0;
if (typeof window !== "undefined") window.addEventListener("hashchange", () => moves++);
/** Go back inside the app, or to `fallback` when this was the first screen opened. */
export const goBack = (fallback: string) => {
  if (moves > 0) { moves -= 2; history.back(); } else go(fallback);
};
