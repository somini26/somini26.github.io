import { previousCards } from "./share-paths.mjs";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const site = JSON.parse(fs.readFileSync("src/_data/site.json", "utf8"));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.route("https://card.local/**", (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/") return route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: `<!doctype html><style>
        @font-face { font-family: Space; src: url(/assets/fonts/SpaceGroteskVariable.woff2); font-weight: 300 700 }
        body { margin:0; background:#09061b; color:#faf7ff }
        img { position:absolute; width:100%; height:100%; object-fit:cover; opacity:.62 }
        h1 { position:relative; margin:0; text-align:center; font:600 80px/1.1 Space; letter-spacing:-3px; top:64px }
        span { color:#cfb5ff }
        canvas { position:absolute; top:135px; left:0 }
      </style><img src="/assets/sky.webp"><h1>somani's <span>archive</span></h1>
      <canvas width="1200" height="495"></canvas>`,
    });
    if (!pathname.startsWith("/assets/")) return route.abort();
    return route.fulfill({ path: path.join("src", pathname) });
  });
  await page.goto("https://card.local/");
  await page.evaluate(async () => {
    const { solar } = await import("/assets/solar.js");
    const canvas = document.querySelector("canvas");
    const scene = solar(canvas, { bodyScale: 1.55 });
    await document.fonts.load("600 80px Space");
    await document.querySelector("img").decode();
    while (scene.active()) await new Promise(requestAnimationFrame);
    scene.paint(canvas.getContext("2d"), canvas.width, canvas.height,
      { zoom: 0.98, time: 0, pitch: 0.315, yaw: 0 }, false);
  });
  const output = path.join("src", site.socialImage);
  await page.screenshot({ path: output });
  for (const name of previousCards)
    fs.copyFileSync(output, path.join(path.dirname(output), name));
} finally {
  await browser.close();
}
