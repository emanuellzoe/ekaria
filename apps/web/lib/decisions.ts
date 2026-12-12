import { api } from "./api";
import type { DecisionRow } from "./types";

/** Fetch all decisions 0..n-1 from the API (paged), ascending. */
export async function fetchAll(n: number): Promise<DecisionRow[]> {
  const rows: DecisionRow[] = [];
  let before: number | undefined = n;
  while (before !== undefined && before > 0) {
    const page: DecisionRow[] = await api<DecisionRow[]>(`/decisions?limit=200&before=${before}`);
    if (page.length === 0) break;
    rows.push(...page);
    before = page[page.length - 1]!.seq;
  }
  return rows.sort((a, b) => a.seq - b.seq);
}
