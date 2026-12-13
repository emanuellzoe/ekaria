"use client";

import { useId } from "react";

/** Ekaria mark: a lime coin split by a seam, with a sealed spark cut out of its centre. */
export function EkariaMark({ size = 28, mono }: { size?: number; mono?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#d6ff4f" />
          <stop offset=".34" stopColor="#a8f07c" />
          <stop offset=".7" stopColor="#4c9a3c" />
          <stop offset="1" stopColor="#f2ffe8" />
        </linearGradient>
        <mask id={`m${id}`}>
          <circle cx="50" cy="50" r="48" fill="#fff" />
          <rect x="50" y="46.5" width="50" height="7" fill="#000" />
          <path d="M44 20 H56 Q56 46.5 84 46.5 V53.5 Q56 53.5 56 80 H44 Q44 53.5 16 53.5 V46.5 Q44 46.5 44 20Z" fill="#000" />
        </mask>
      </defs>
      <rect width="100" height="100" fill={mono ?? `url(#g${id})`} mask={`url(#m${id})`} />
    </svg>
  );
}
