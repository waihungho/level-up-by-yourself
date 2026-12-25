"use client";
import { useEffect } from "react";
import { LOOKS, setLook, useLook } from "@/lib/look";

/**
 * TEMPORARY: applies the candidate look to <html> and shows a small switch (only after a
 * look was picked with `?look=`). Players never see it. Delete once a look is chosen.
 */
export function LookSwitch() {
  const look = useLook();

  useEffect(() => {
    const root = document.documentElement;
    if (look) root.dataset.look = look;
    else delete root.dataset.look;
  }, [look]);

  if (!look) return null;

  return (
    <div
      data-look-switch
      className="fixed left-1/2 -translate-x-1/2 z-[60] flex gap-1 rounded-full bg-black/80 p-1 text-white"
      style={{ bottom: "calc(76px + env(safe-area-inset-bottom))", fontFamily: "system-ui, sans-serif" }}
    >
      {LOOKS.map((l) => (
        <button
          key={l.id}
          type="button"
          onClick={() => setLook(l.id)}
          aria-pressed={look === l.id}
          className={`h-8 px-3 rounded-full text-[12px] font-bold ${look === l.id ? "bg-white text-black" : ""}`}
        >
          {l.id.toUpperCase()}
        </button>
      ))}
      <button type="button" onClick={() => setLook(null)} className="h-8 px-3 rounded-full text-[12px]">
        Old
      </button>
    </div>
  );
}
