"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

interface MultiFilterProps {
  label: string;
  options: [string, string][];
  selected: string[];
  onChange: (next: string[]) => void;
}

export function MultiFilter({ label, options, selected, onChange }: MultiFilterProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const toggle = (val: string) => {
    if (selected.includes(val)) onChange(selected.filter((x) => x !== val));
    else onChange([...selected, val]);
  };

  return (
    <div className="relative inline-block" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#cbd5d0] bg-white px-2.5 py-1.5 text-[13px] font-medium hover:border-emerald-700"
      >
        <span>{label}</span>
        {selected.length > 0 && (
          <span className="rounded-full bg-emerald-700 px-1.5 py-0.5 text-[10px] font-bold text-white leading-none">
            {selected.length}
          </span>
        )}
        <ChevronDown className="w-3.5 h-3.5 text-[#5d6c65]" />
      </button>
      {open && (
        <div className="absolute left-0 top-full mt-1 z-50 min-w-[190px] rounded-xl border border-[#dfe5e2] bg-white p-1.5 shadow-lg">
          {options.map(([v, l]) => (
            <label
              key={v}
              className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] hover:bg-[#f8faf9] cursor-pointer"
            >
              <input
                type="checkbox"
                checked={selected.includes(v)}
                onChange={() => toggle(v)}
                className="accent-emerald-700"
              />
              <span>{l}</span>
            </label>
          ))}
          <div className="flex justify-between border-t border-[#dfe5e2] mt-1 pt-1.5 px-1">
            <button
              type="button"
              onClick={() => onChange(options.map((o) => o[0]))}
              className="text-[11.5px] font-semibold text-emerald-700 hover:underline"
            >
              Hepsini seç
            </button>
            <button
              type="button"
              onClick={() => onChange([])}
              className="text-[11.5px] font-semibold text-[#5d6c65] hover:underline"
            >
              Temizle
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
