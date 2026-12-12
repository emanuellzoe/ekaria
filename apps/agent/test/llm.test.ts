import assert from "node:assert/strict";
import { test } from "node:test";

process.env.RUN_MODE = "paper";
process.env.LLM_PROVIDER = "ollama";
delete process.env.GEMINI_API_KEY;
const { askJson, llmEnabled, llmModel } = await import("../src/llm.js");

test("Ollama sends JSON request and parses response without an API key", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async (url, init) => {
      assert.equal(url, "http://localhost:11434/v1/chat/completions");
      assert.equal(new Headers(init?.headers).get("authorization"), "Bearer ollama");
      const payload = JSON.parse(String(init?.body));
      assert.equal(payload.model, llmModel);
      assert.equal(payload.model, "llama3.2:3b");
      assert.equal(payload.response_format.type, "json_object");
      return new Response(JSON.stringify({ choices: [{ message: { content: '{"reason":"ok"}' } }] }), { status: 200 });
    };
    assert.equal(llmEnabled(), true);
    assert.deepEqual(await askJson("system", "user"), { reason: "ok" });
  } finally {
    globalThis.fetch = original;
  }
});

test("HTTP error does not leak provider body", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response("private-provider-data", { status: 401 });
    await assert.rejects(askJson("system", "user"), (e: Error) => e.message.includes("401") && !e.message.includes("private-provider-data"));
  } finally {
    globalThis.fetch = original;
  }
});

test("Answer nested under an echoed \"format\" field is unwrapped", async () => {
  const original = globalThis.fetch;
  try {
    const content = '{"token":"X","format":{"regime":"range","reason":"band"}}';
    globalThis.fetch = async () => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
    assert.deepEqual(await askJson("system", "user"), { regime: "range", reason: "band" });
  } finally {
    globalThis.fetch = original;
  }
});
