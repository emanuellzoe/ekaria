import Anthropic from "@anthropic-ai/sdk";
import { config } from "./config.js";

const client = config.ANTHROPIC_API_KEY ? new Anthropic({ apiKey: config.ANTHROPIC_API_KEY }) : null;

export const claudeEnabled = () => client !== null && config.RUN_MODE !== "dry";

/**
 * Minta Claude menjawab JSON. Melempar error kalau timeout / gagal parse,
 * supaya pemanggil jatuh ke fallback deterministik.
 */
export async function askJson<T>(system: string, user: string, maxTokens = 400): Promise<T> {
  if (!client) throw new Error("ANTHROPIC_API_KEY kosong");
  const res = await client.messages.create(
    {
      model: config.CLAUDE_MODEL,
      max_tokens: maxTokens,
      system: `${system}\nJawab HANYA dengan satu objek JSON valid, tanpa teks lain.`,
      messages: [{ role: "user", content: user }],
    },
    { timeout: config.CLAUDE_TIMEOUT_MS, maxRetries: 0 },
  );
  const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("Claude tidak mengembalikan JSON");
  return JSON.parse(match[0]) as T;
}
