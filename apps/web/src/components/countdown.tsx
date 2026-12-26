"use client";
import { useEffect, useState } from "react";

/** Updates once a second. Screen readers get the fixed end date instead of a ticking clock. */
export function Countdown({ until }: { until: string }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Date.parse(until) - Date.now()));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [until]);
  const s = Math.floor((left ?? 0) / 1000);
  const parts = [["days", Math.floor(s / 86400)], ["hours", Math.floor(s / 3600) % 24], ["min", Math.floor(s / 60) % 60], ["sec", s % 60]] as const;
  return (
    <div aria-hidden className={`flex gap-5 font-display ${left === null ? "invisible" : ""}`}>
      {parts.map(([unit, n]) => (
        <span key={unit} className="text-center">
          <span className="block min-w-[2ch] text-4xl leading-none font-bold tabular-nums">{String(n).padStart(2, "0")}</span>
          <span className="font-sans text-sm">{unit}</span>
        </span>
      ))}
    </div>
  );
}
