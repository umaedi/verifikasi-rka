#!/usr/bin/env node
// Render halaman web ber-sesi ke PDF lewat Chrome headless (DevTools Protocol).
// Dipakai uji alur untuk membuat "cetakan SIPD" dari /cetak/pra-rka/<id>, yang
// tata letaknya sama dengan Cetak RKA Rincian Belanja SIPD (RKA murni).
//
//   node tools/cetak_pdf.mjs <url> <nilai cookie vrka_session> <keluaran.pdf>
//
// CHROME_BIN menimpa lokasi Chrome/Chromium.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const [url, cookie, out] = process.argv.slice(2);
if (!url || !cookie || !out) {
  console.error("pemakaian: node tools/cetak_pdf.mjs <url> <cookie vrka_session> <keluaran.pdf>");
  process.exit(2);
}
const bin = process.env.CHROME_BIN
  ?? (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "google-chrome");
const port = 9300 + Math.floor(Math.random() * 500);
const profil = mkdtempSync(path.join(tmpdir(), "vrka-chrome-"));
const chrome = spawn(bin, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profil}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  let tabs;
  for (let i = 0; i < 40 && !tabs; i++) {
    await tidur(250);
    tabs = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).catch(() => undefined);
  }
  if (!tabs) throw new Error(`Chrome tidak merespons (${bin}).`);
  const ws = new WebSocket(tabs.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.addEventListener("open", r); ws.addEventListener("error", j); });
  let n = 0;
  const tunggu = new Map();
  let muat;
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && tunggu.has(m.id)) { tunggu.get(m.id)(m); tunggu.delete(m.id); }
    if (m.method === "Page.loadEventFired" && muat) muat();
  });
  const kirim = (method, params = {}) => new Promise((r) => { const id = ++n; tunggu.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const u = new URL(url);
  await kirim("Page.enable");
  await kirim("Network.enable");
  await kirim("Network.setCookie", { name: "vrka_session", value: cookie, domain: u.hostname, path: "/" });
  const selesai = new Promise((r) => { muat = r; });
  const nav = await kirim("Page.navigate", { url });
  if (nav.result?.errorText) throw new Error(`Gagal membuka ${url}: ${nav.result.errorText}`);
  await Promise.race([selesai, tidur(20000)]);
  await tidur(800); // gambar tanda tangan
  const pdf = await kirim("Page.printToPDF", { preferCSSPageSize: true, printBackground: true });
  if (!pdf.result) throw new Error(`printToPDF gagal: ${JSON.stringify(pdf.error)}`);
  writeFileSync(out, Buffer.from(pdf.result.data, "base64"));
  ws.close();
} finally {
  chrome.kill();
  await tidur(300);
  rmSync(profil, { recursive: true, force: true });
}
