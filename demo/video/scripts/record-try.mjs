// Records the "try it" walkthrough clips from the live site with a real browser (Chrome DevTools Protocol).
// A visible cursor is injected into the page; mouse moves, clicks, typing and scrolling are dispatched as
// real input events, so hover states and drags behave exactly as they would for a person.
//
//   1. start a headless Chromium-based browser with --remote-debugging-port=<port>
//   2. node scripts/record-try.mjs <port> [clip ...]     → public/try/<clip>.mp4 + public/try/clips.json
//
// Needs ffmpeg. Site: EKARIA_URL (default https://ekaria.vercel.app).
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const [port = "9222", ...only] = process.argv.slice(2);
const SITE = process.env.EKARIA_URL || "https://ekaria.vercel.app";
const OUT = new URL("../public/try/", import.meta.url).pathname;
const TMP = `${OUT}.frames/`;
mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pend = new Map();
const listeners = new Set();
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pend.has(d.id)) {
    pend.get(d.id)(d);
    pend.delete(d.id);
  } else if (d.method) for (const l of listeners) l(d);
};
const send = (method, params = {}) =>
  new Promise((r, j) => {
    const i = ++id;
    pend.set(i, (d) => (d.error ? j(new Error(`${method}: ${d.error.message}`)) : r(d.result)));
    ws.send(JSON.stringify({ id: i, method, params }));
  });

// 1600×900 CSS pixels at 1.2× → 1920×1080 frames with slightly larger UI (easier to read in a video)
await send("Emulation.setDeviceMetricsOverride", { width: 1600, height: 900, deviceScaleFactor: 1.2, mobile: false });
await send("Page.enable");
await send("Page.addScriptToEvaluateOnNewDocument", {
  source: `(() => {
    const css = "html{scrollbar-width:none}::-webkit-scrollbar{display:none}#__cur{position:fixed;left:0;top:0;width:26px;height:31px;z-index:2147483647;pointer-events:none;transform:translate(-3px,-2px);transition:transform .08s;filter:drop-shadow(0 4px 8px rgba(0,0,0,.55))}#__cur.down{transform:translate(-3px,-2px) scale(.82)}#__ring{position:fixed;z-index:2147483646;pointer-events:none;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;border:2px solid #c8ff3d;opacity:0}";
    const add = () => {
      if (document.getElementById("__cur")) return;
      const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
      const c = document.createElement("div"); c.id = "__cur";
      c.innerHTML = '<svg viewBox="0 0 22 26" width="26" height="31"><path d="M1 1 L1 20 L6 15 L9.5 23 L13 21.5 L9.5 14 L16 14 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
      const r = document.createElement("div"); r.id = "__ring";
      document.body.append(c, r);
      const p = window.__curPos || [1500, 860];
      c.style.left = p[0] + "px"; c.style.top = p[1] + "px";
    };
    addEventListener("mousemove", (e) => { window.__curPos = [e.clientX, e.clientY]; const c = document.getElementById("__cur"); if (c) { c.style.left = e.clientX + "px"; c.style.top = e.clientY + "px"; } }, true);
    addEventListener("pointermove", (e) => { const c = document.getElementById("__cur"); if (c) { c.style.left = e.clientX + "px"; c.style.top = e.clientY + "px"; } }, true);
    addEventListener("mousedown", (e) => { const c = document.getElementById("__cur"); c && c.classList.add("down"); const r = document.getElementById("__ring"); if (r) { r.style.left = e.clientX + "px"; r.style.top = e.clientY + "px"; r.animate([{ opacity: .9, transform: "scale(.4)" }, { opacity: 0, transform: "scale(1.4)" }], { duration: 450, easing: "ease-out" }); } }, true);
    addEventListener("mouseup", () => { const c = document.getElementById("__cur"); c && c.classList.remove("down"); }, true);
    if (document.readyState === "loading") addEventListener("DOMContentLoaded", add); else add();
  })();`,
});

// ---- input helpers (CSS pixels)
let mx = 1500;
let my = 860;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
let held = false;
async function move(x, y, ms = 700) {
  const n = Math.max(8, Math.round(ms / 16));
  const [x0, y0] = [mx, my];
  // a slight arc, like a hand
  const bend = Math.min(60, Math.hypot(x - x0, y - y0) * 0.08);
  for (let i = 1; i <= n; i++) {
    const t = ease(i / n);
    const arc = Math.sin(Math.PI * t) * bend;
    mx = x0 + (x - x0) * t;
    my = y0 + (y - y0) * t - arc;
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: mx, y: my, buttons: held ? 1 : 0, button: held ? "left" : "none" });
    await sleep(ms / n);
  }
  mx = x;
  my = y;
}
async function down() {
  held = true;
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: mx, y: my, button: "left", buttons: 1, clickCount: 1 });
}
async function up() {
  held = false;
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: mx, y: my, button: "left", buttons: 0, clickCount: 1 });
}
async function click(x, y, ms) {
  await move(x, y, ms);
  await sleep(120);
  await down();
  await sleep(90);
  await up();
}
async function type(text, per = 95) {
  for (const ch of text) {
    await send("Input.dispatchKeyEvent", { type: "keyDown", text: ch, key: ch, unmodifiedText: ch });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: ch });
    await sleep(per + Math.random() * 60);
  }
}
async function wheel(dy, ms = 900) {
  const n = Math.max(6, Math.round(ms / 30));
  for (let i = 0; i < n; i++) {
    await send("Input.dispatchMouseEvent", { type: "mouseWheel", x: mx, y: my, deltaX: 0, deltaY: dy / n });
    await sleep(ms / n);
  }
}
const js = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result.value;
/** Center of the first element matching a selector (optionally containing text), scrolled into view if asked. */
async function at(selector, text = null) {
  const r = await js(`(() => {
    const els = [...document.querySelectorAll(${JSON.stringify(selector)})].filter((e) => ${text ? `e.textContent.toLowerCase().includes(${JSON.stringify(text.toLowerCase())})` : "true"}).filter((e) => e.getClientRects().length);
    const e = els[0]; if (!e) return null;
    const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2, b.top, b.bottom];
  })()`);
  if (!r) throw new Error(`not found: ${selector} ${text ?? ""}`);
  return r;
}
async function until(expr, ms = 15000) {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await js(expr)) return;
    await sleep(200);
  }
  throw new Error(`timeout: ${expr}`);
}
async function go(path) {
  await send("Page.navigate", { url: SITE + path });
  await until("document.readyState === 'complete'");
  await sleep(1500);
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: mx, y: my });
}
/** Smoothly scroll so the element's top sits at `y` (CSS px). */
async function scrollTo(selector, y = 140, ms = 1100, text = null) {
  const [, , top] = await at(selector, text);
  await wheel(top - y, ms);
  await sleep(250);
}

// ---- recording
async function record(name, run) {
  rmSync(TMP, { recursive: true, force: true });
  mkdirSync(TMP, { recursive: true });
  const frames = [];
  const onFrame = async (d) => {
    if (d.method !== "Page.screencastFrame") return;
    const { data, metadata, sessionId } = d.params;
    const file = `${TMP}${String(frames.length).padStart(5, "0")}.jpg`;
    writeFileSync(file, Buffer.from(data, "base64"));
    frames.push({ file, t: metadata.timestamp });
    send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  };
  listeners.add(onFrame);
  await send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  const t0 = Date.now() / 1000;
  await run();
  await sleep(600);
  const t1 = Date.now() / 1000;
  await send("Page.stopScreencast");
  listeners.delete(onFrame);
  if (!frames.length) throw new Error(`${name}: no frames`);
  // the screencast only sends frames on change: hold each one until the next
  const lines = ["ffconcat version 1.0"];
  frames.forEach((f, i) => {
    const next = frames[i + 1]?.t ?? Math.max(f.t + 0.04, t1 - t0 + frames[0].t);
    lines.push(`file '${f.file}'`, `duration ${Math.max(0.001, next - f.t).toFixed(4)}`);
  });
  lines.push(`file '${frames.at(-1).file}'`);
  writeFileSync(`${TMP}list.txt`, lines.join("\n"));
  const out = `${OUT}${name}.mp4`;
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", `${TMP}list.txt`, "-vf", "scale=1920:1080:flags=lanczos,fps=30,format=yuv420p", "-c:v", "libx264", "-crf", "16", "-preset", "medium", "-an", out]);
  const secs = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out]).toString());
  rmSync(TMP, { recursive: true, force: true });
  console.log(`${name}: ${frames.length} frames, ${secs.toFixed(1)}s`);
  return secs;
}

// ---- the walkthrough
const CLIPS = {
  // token scanner: search a token, open its health breakdown
  async tokens() {
    await go("/tokens");
    await until("document.querySelectorAll('.tok-row').length > 5");
    await sleep(700);
    const [sx, sy] = await at("input[placeholder^='Filter']");
    await click(sx - 200, sy, 900);
    await sleep(300);
    await type("ponke", 140);
    await sleep(1100);
    const [rx, ry] = await at(".tok-item .tok-row");
    await click(rx - 250, ry, 800);
    await sleep(900);
    await move(rx - 120, ry + 150, 900);
    await sleep(1800);
  },
  // agent: every decision with its reason
  async agent() {
    await go("/dashboard");
    await sleep(1200);
    await move(900, 500, 800);
    await sleep(600);
    await wheel(520, 1600);
    await sleep(900);
    await wheel(420, 1400);
    await sleep(1600);
  },
  // verify: re-check every receipt against Solana
  async verify() {
    await go("/verifier");
    await until("!!document.querySelector('.proof-button')");
    await sleep(800);
    const [bx, by] = await at(".proof-button");
    await click(bx, by, 1000);
    await sleep(1500);
    await scrollTo(".proof-button", 120, 1200);
    await sleep(3200);
  },
  // tamper lab: fake a win, watch the hash break
  async tamper() {
    await go("/verifier");
    await until("!!document.querySelector('[aria-controls=panel-tamper]')");
    const [tx, ty] = await at("[aria-controls=panel-tamper]");
    await click(tx, ty, 900);
    await until("!!document.querySelector('.tamper-presets button')");
    await sleep(500);
    await scrollTo(".tamper-head", 110, 1100);
    await sleep(500);
    const [px, py] = await at(".tamper-presets button");
    await click(px, py, 900);
    await sleep(900);
    const [rx, ry] = await at(".tamper-run");
    await click(rx, ry, 900);
    await sleep(1400);
    await move(1150, 520, 900);
    await sleep(2400);
  },
  // the candle game, practice mode: drag three candles, lock, reveal
  async play() {
    await go("/verifier#play");
    await until("!!document.querySelector('[aria-controls=panel-play]')");
    const [tx, ty] = await at("[aria-controls=panel-play]");
    await click(tx, ty, 800);
    await sleep(600);
    const [qx, qy] = await at("button[role=tab]", "practice");
    await scrollTo("button[role=tab]", 150, 1100, "practice");
    const [px, py] = await at("button[role=tab]", "practice");
    await click(px, py, 800);
    await until("document.querySelectorAll('.candle-draw .handle-c').length === 3");
    await sleep(900);
    void qx, qy;
    const dy = [-70, -25, -95];
    for (let i = 0; i < 3; i++) {
      const [cx, cy] = await js(`(() => { const b = document.querySelectorAll('.candle-draw .handle-c')[${i}].getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()`);
      await move(cx, cy, 650);
      await sleep(150);
      await down();
      await move(cx, cy + dy[i], 700);
      await up();
      await sleep(250);
    }
    await sleep(500);
    const [lx, ly] = await at(".board-actions .btn-lime");
    await click(lx, ly, 900);
    await until("!!document.querySelector('.score')");
    await sleep(800);
    await move(lx + 200, ly - 200, 900);
    await sleep(2600);
  },
};

const meta = existsSync(`${OUT}clips.json`) ? JSON.parse(readFileSync(`${OUT}clips.json`, "utf8")) : {};
for (const [name, run] of Object.entries(CLIPS)) {
  if (only.length && !only.includes(name)) continue;
  meta[name] = { file: `try/${name}.mp4`, seconds: await record(name, run) };
  writeFileSync(`${OUT}clips.json`, JSON.stringify(meta, null, 2));
}
ws.close();
process.exit(0);
