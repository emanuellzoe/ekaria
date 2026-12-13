"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Beat the AI lives on the receipts page now, next to the other two ways to check the agent. */
export default function Play() {
  const router = useRouter();
  useEffect(() => router.replace("/verifier#play"), [router]);
  return <p className="text-sm text-mute">opening Beat the AI…</p>;
}
