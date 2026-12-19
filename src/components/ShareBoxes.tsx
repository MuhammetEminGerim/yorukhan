"use client";

import type { Customer } from "@/lib/types";
import { fullName } from "@/lib/calculations";

interface ShareBoxesProps {
  total: number;
  takenMap: Record<number, Customer>;
  selected: number[];
  interactive?: boolean;
  onToggle?: (shareNumber: number) => void;
}

export function ShareBoxes({ total, takenMap, selected, interactive, onToggle }: ShareBoxesProps) {
  return (
    <div className="flex flex-wrap gap-1.5 my-2">
      {Array.from({ length: total }, (_, idx) => {
        const num = idx + 1;
        const owner = takenMap[num];
        const isTaken = Boolean(owner);
        const isMine = !isTaken && selected.includes(num);
        const tip = isTaken
          ? `Dolu (${fullName(owner)})`
          : isMine
            ? "Seçili (kaldırmak için tıkla)"
            : "Boş (seçmek için tıkla)";
        return (
          <button
            key={num}
            type="button"
            disabled={isTaken || !interactive}
            title={tip}
            onClick={() => interactive && !isTaken && onToggle?.(num)}
            className={`w-8 h-8 rounded-lg border text-xs font-bold grid place-items-center transition ${
              isTaken
                ? "bg-slate-200 border-slate-300 text-slate-500 cursor-not-allowed"
                : isMine
                  ? "bg-emerald-700 border-emerald-700 text-white"
                  : interactive
                    ? "bg-white border-[#cbd5d0] text-[#14201a] hover:border-emerald-700 cursor-pointer"
                    : "bg-white border-[#cbd5d0] text-[#14201a]"
            }`}
          >
            {num}
          </button>
        );
      })}
    </div>
  );
}
