import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const root = process.cwd();
const iconDir = path.join(root, "src/assets/icons");
const svgPath = path.join(iconDir, "atlas-planet-ring-v20261125.svg");
const svg = fs.readFileSync(svgPath, "utf8");
const browser = await chromium.launch({ headless: true });

async function renderIcon(size) {
  const context = await browser.newContext({ viewport: { width: size, height: size } });
  const page = await context.newPage();
  await page.setContent(
    `<style>*{box-sizing:border-box}html,body{margin:0;width:${size}px;height:${size}px;background:transparent}svg{display:block;width:100%;height:100%;padding:${Math.max(0, Math.round(size * 0.055))}px}</style>${svg}`,
  );
  const output = path.join(iconDir, `atlas-planet-ring-${size}-v20261125.png`);
  await page.screenshot({ path: output, omitBackground: true });
  await context.close();
  return fs.readFileSync(output);
}

const png16 = await renderIcon(16);
const png32 = await renderIcon(32);
await renderIcon(180);
await renderIcon(192);
await renderIcon(512);

const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(2, 4);
const entries = Buffer.alloc(32);
let offset = 6 + entries.length;
for (const [index, [size, png]] of [[16, png16], [32, png32]].entries()) {
  const base = index * 16;
  entries.writeUInt8(size, base);
  entries.writeUInt8(size, base + 1);
  entries.writeUInt8(0, base + 2);
  entries.writeUInt8(0, base + 3);
  entries.writeUInt16LE(1, base + 4);
  entries.writeUInt16LE(32, base + 6);
  entries.writeUInt32LE(png.length, base + 8);
  entries.writeUInt32LE(offset, base + 12);
  offset += png.length;
}
const ico = Buffer.concat([header, entries, png16, png32]);
fs.writeFileSync(path.join(root, "src/favicon-atlas-v20261125.ico"), ico);
// Keep the conventional fallback synchronized for user agents that skip <link>.
fs.writeFileSync(path.join(root, "src/favicon.ico"), ico);

await browser.close();
await import("./generate-share-card.mjs");
