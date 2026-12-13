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
    title: "only touch healthy tokens",
    tag: "Health Gate",
    plain:
      "Small Solana tokens are wild: many are scams. Every 5 minutes the agent scores thousands of them from 0 to 100 with CoinGecko data (money in the pool, trading volume, age, who's buying vs selling). Below the bar? It won't touch it.",
    href: "/tokens",
    page: "token scanner",
    hint: "is this token safe?",
  },
  {
    n: 2,
    key: "decide",
    verb: "decide + receipt",
    title: "decide, then write it down first",
    tag: "Regime Brain + receipt",
    plain:
      "It reads the chart and picks a plan: ride the trend, trade the range, or stay out. Before doing anything it writes a receipt to Solana: what it saw, what it decided, and why. No receipt, no trade.",
    href: "/dashboard",
    page: "agent live",
    hint: "what it trades & why",
  },
  {
    n: 3,
    key: "protect",
    verb: "protect",
    title: "run before a rug pull",
    tag: "Rug Shield",
    plain:
      "A rug pull is when a token's creators yank the money out of its pool and the price goes to zero. The agent watches every pool it holds and sells to USDC the moment the money starts leaving, then logs the exit on Solana too.",
    href: "/feed",
    page: "rug alerts",
    hint: "its escapes from scams",
  },
  {
    n: 4,
    key: "prove",
    verb: "prove",
    title: "let anyone check it never lied",
    tag: "Verifier · Tamper Lab · game",
    plain:
      "Receipts on Solana can't be edited or deleted, so its track record can't be faked. Check every receipt yourself, try to forge one, or race its sealed predictions.",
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
