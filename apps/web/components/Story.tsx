import Link from "next/link";

/**
 * The one story the whole site tells. Every page says which step it shows and why it exists,
 * so a first-time visitor never has to guess what a feature is for.
 */
export const STORY = [
  {
    n: 1,
    key: "pick",
    verb: "pick",
    title: "skip the scams",
    tag: "Health Gate",
    plain:
      "Scores every token 0–100 with CoinGecko data. Below the bar? Won't touch it.",
    href: "/tokens",
    page: "token scanner",
    hint: "is this token safe?",
  },
  {
    n: 2,
    key: "decide",
    verb: "decide + receipt",
    title: "receipt first, trade second",
    tag: "Regime Brain + receipt",
    plain:
      "Picks a plan (trend, grid or sit out), writes it to Solana, then trades.",
    href: "/dashboard",
    page: "agent live",
    hint: "what it trades & why",
  },
  {
    n: 3,
    key: "protect",
    verb: "protect",
    title: "run before the rug",
    tag: "Rug Shield",
    plain:
      "Pool getting drained? It sells to USDC on the spot, and logs that too.",
    href: "/feed",
    page: "rug alerts",
    hint: "its escapes from scams",
  },
  {
    n: 4,
    key: "prove",
    verb: "prove",
    title: "anyone can check",
    tag: "Verifier · Tamper Lab · game",
    plain:
      "Re-check every receipt, try to fake one, or beat its calls.",
    href: "/verifier",
    page: "verify & play",
    hint: "check it · beat it",
  },
] as const;

export type StoryKey = (typeof STORY)[number]["key"];

/** "step 2 of 4 · decide + receipt", with the four steps as a mini progress bar. */
export function PageIntro({
  step,
  title,
  why,
  children,
}: {
  step: StoryKey;
  title: React.ReactNode;
  /** One plain sentence: why this page exists in the story. */
  why: React.ReactNode;
  children?: React.ReactNode;
}) {
  const s = STORY.find((x) => x.key === step)!;
  return (
    <header className="page-intro">
      <div className="page-intro-top">
        <ol className="story-dots" aria-label={`Step ${s.n} of ${STORY.length} in how Ekaria works`}>
          {STORY.map((x) => (
            <li key={x.key} aria-current={x.key === step ? "step" : undefined}>
              <Link href={x.href} title={`${x.n}. ${x.title}`}>
                <span>{x.n}</span> {x.page}
              </Link>
            </li>
          ))}
        </ol>
        {children}
      </div>
      <h1>{title}</h1>
      <p className="page-why">{why}</p>
    </header>
  );
}
