"use client";

import { useEffect, useState } from "react";

let cache: Promise<Record<string, string>> | null = null;

/** Token logos by mint (public/token-icons.json, built by `pnpm --filter @ekaria/agent icons`). */
export function useTokenIcons() {
  const [icons, setIcons] = useState<Record<string, string>>({});
  useEffect(() => {
    cache ??= fetch("/token-icons.json")
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => ({}));
    let live = true;
    cache.then((m) => live && setIcons(m));
    return () => {
      live = false;
    };
  }, []);
  return icons;
}
