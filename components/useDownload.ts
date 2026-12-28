"use client";
import { useState } from "react";
import { saveSettings } from "@/lib/store";
import { buildExport } from "./exportFile";

/** Download-everything logic shared by Settings and the reminder on Today. */
export function useDownload(setBusy: (b: boolean) => void, setMsg: (m: string) => void) {
  const [ready, setReady] = useState<File | null>(null);
  const save = async (f: File) => {
    // Installed iPhone apps cannot reliably download, but their share sheet has Save to Files.
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
    if (ios && navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f] });
    else {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(f); a.download = f.name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
    }
    setReady(null);
    void saveSettings({ lastBackup: Date.now() });
    setMsg("Done. Keep the file somewhere safe.");
  };
  const download = async () => {
    setBusy(true); setMsg("Preparing your file…");
    let f = ready;
    try {
      f ??= await buildExport();
      await save(f);
    } catch (e) {
      const name = e instanceof DOMException ? e.name : "";
      if (name === "NotAllowedError") { setReady(f); setMsg("Your file is ready. Tap Save file."); } // the tap expired while photos were packed
      else { setReady(null); setMsg(name === "AbortError" ? "Download cancelled." : "The file could not be created. Try again."); }
    }
    setBusy(false);
  };
  return { download, label: ready ? "Save file" : "Download everything" };
}
