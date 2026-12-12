import { config } from "./config.js";

/**
 * Penyedia LLM yang bisa dipilih lewat LLM_PROVIDER. Semua memakai format chat-completions
 * yang kompatibel dengan OpenAI, jadi tidak perlu SDK. Gemini, Groq, OpenRouter (model ":free")
 * dan Ollama punya opsi gratis.
 */
const PROVIDERS = {
  gemini: { base: "https://generativelanguage.googleapis.com/v1beta/openai", model: "gemini-2.5-flash", key: () => config.GEMINI_API_KEY },
  groq: { base: "https://api.groq.com/openai/v1", model: "llama-3.3-70b-versatile", key: () => config.GROQ_API_KEY },
  openrouter: { base: "https://openrouter.ai/api/v1", model: "meta-llama/llama-3.3-70b-instruct:free", key: () => config.OPENROUTER_API_KEY },
  ollama: { base: "http://localhost:11434/v1", model: "llama3.2:3b", key: () => "ollama" },
} as const;

export type ProviderName = keyof typeof PROVIDERS;

const provider = config.LLM_PROVIDER === "none" ? null : PROVIDERS[config.LLM_PROVIDER];
const apiKey = provider?.key() ?? "";

/** Nama model yang dipakai (dicatat di setiap keputusan). */
export const llmModel = provider ? config.LLM_MODEL || provider.model : null;

export const llmEnabled = () => provider !== null && apiKey !== "" && config.RUN_MODE !== "dry";

/**
 * Minta LLM menjawab satu objek JSON. Melempar error kalau gagal, timeout, atau JSON tidak valid,
 * supaya pemanggil jatuh ke logika deterministik.
 */
export async function askJson<T>(system: string, user: string, maxTokens = 400): Promise<T> {
  if (!provider || !apiKey) throw new Error("LLM belum dikonfigurasi");
  const res = await fetch(`${config.LLM_BASE_URL || provider.base}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: llmModel,
      max_tokens: maxTokens,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: `${system}\nJawab HANYA dengan satu objek JSON valid, tanpa teks lain.` },
        { role: "user", content: user },
      ],
    }),
    signal: AbortSignal.timeout(config.LLM_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`LLM ${res.status}: request failed`); // Jangan log body: bisa memuat data sensitif.
  const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const text = body.choices?.[0]?.message?.content ?? "";
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("LLM tidak mengembalikan JSON");
  const parsed = JSON.parse(match[0]) as Record<string, unknown>;
  // Model kecil kadang menyalin input dan menaruh jawabannya di dalam "format": ambil isinya.
  const nested = parsed.format;
  if (nested && typeof nested === "object" && !Array.isArray(nested)) return nested as T;
  return parsed as T;
}
