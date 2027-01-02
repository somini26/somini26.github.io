import { test, expect } from "@playwright/test";
import { group } from "../src/assets/relations.js";
import fs from "node:fs";
const data = () => JSON.parse(fs.readFileSync("_site/search.json"));
const sleep = (page, n = 200) => page.waitForTimeout(n);
const errors = new WeakMap();
test.beforeEach(async ({ page }) => {
  errors.set(page, []);
  page.on("pageerror", (e) => errors.get(page).push(e.message));
  page.on("console", (e) => {
    if (e.type() === "error" && !e.text().includes("ERR_FAILED"))
      errors.get(page).push(e.text());
  });
});
test.afterEach(async ({ page }) => expect(errors.get(page)).toEqual([]));
test("우주선은 검색과 글 선택 중에만 텍스트 커서로 바뀐다", async ({ page, isMobile }) => {
  await page.goto("/archive/");
  const ship = /cursor-ship\.svg/;
  if (isMobile) {
    await expect(page.locator("#sort-toggle")).not.toHaveCSS("cursor", ship);
    return;
  }
  for (const selector of [".desktop-nav a", ".theme-toggle", "#sort-toggle", "#category-filter", ".row h3"]) {
    await expect(page.locator(selector).first()).toHaveCSS("cursor", ship);
  }
  for (const selector of ["#search", "#global-search"]) {
    await expect(page.locator(selector)).toHaveCSS("cursor", "text");
  }
  await page.goto("/eip/2/");
  const line = page.locator(".article-prose p").first();
  await line.scrollIntoViewIfNeeded();
  await expect(line).toHaveCSS("cursor", ship);
  const box = await line.boundingBox();
  await page.mouse.move(box.x + 2, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 90, box.y + 10, { steps: 8 });
  await expect(line).toHaveCSS("cursor", "text");
  await page.mouse.up();
  expect(await page.evaluate(() => window.getSelection().toString())).not.toBe("");
  await expect(line).toHaveCSS("cursor", ship);
});

test("첫 비행과 재생 및 건너뛰기", async ({ page: p }) => {
  await p.goto("/");
  const intro = p.locator(".intro");
  await expect(intro).toBeVisible();
  await expect(intro).toBeHidden({ timeout: 5000 });
  const duration = Number(await intro.getAttribute("data-intro-elapsed-ms"));
  expect(duration).toBeGreaterThan(2650);
  expect(duration).toBeLessThan(4000);
  await p.reload();
  await expect(p.locator(".ready")).toBeVisible();
  await expect(intro).toBeHidden();
  for (const key of ["Escape", "Enter"]) {
    await p.locator(".scene").press("r");
    await expect(intro).toBeVisible();
    await p.keyboard.press(key);
    await expect(intro).toBeHidden();
  }
});
test("3D 드래그, 감속, 휠, 키보드, 터치", async ({ page: p, isMobile }) => {
  for (const url of ["/", "/categories/"]) {
    await p.goto(url);
    await p.locator(".ready").waitFor();
    await p.keyboard.press("Escape");
    await p.locator(".scene").press("Space");
    const scene = p.locator(".scene"),
      b = await scene.boundingBox();
    const x = Math.round(b.x + b.width * 0.41),
      y = Math.round(b.y + b.height * 0.71);
    const coords = () =>
      p
        .locator(".planet,.star")
        .evaluateAll((nodes) =>
          nodes.map((n) => (n.hidden ? "" : n.style.transform)).join(),
        );
    await sleep(p);
    const original = await coords();
    const back = await p
      .locator(".star[hidden]")
      .evaluateAll((nodes) => nodes.map((n) => n.title));
    if (isMobile) {
      const c = await p.context().newCDPSession(p);
      const touch = (type, pts) =>
        c.send("Input.dispatchTouchEvent", {
          type,
          touchPoints: pts.map((x, id) => ({ x, y, id })),
        });
      await touch("touchStart", [x, x + 60]);
      await touch("touchMove", [x - 50, x + 95]);
      await touch("touchEnd", []);
      await sleep(p);
      expect(await coords()).not.toBe(original);
      await touch("touchStart", [x - 50, x + 95]);
      await touch("touchMove", [x, x + 60]);
      await touch("touchEnd", []);
      await sleep(p);
      await touch("touchStart", [x]);
      await touch("touchMove", [x + 100]);
      await touch("touchEnd", []);
    } else {
      await p.mouse.move(x, y);
      await p.mouse.down();
      await p.mouse.move(x + 151, y - 44, { steps: 9 });
      await sleep(p, 40);
      const during = await coords();
      await p.mouse.up();
      await sleep(p);
      expect(await coords()).not.toBe(during);
    }
    await sleep(p, 840);
    const end = await coords();
    expect(end).not.toBe(original);
    await sleep(p, 180);
    expect(await coords()).toEqual(end);
    if (back.length)
      expect(
        await p
          .locator(".star:visible")
          .evaluateAll(
            (nodes, back) => nodes.some((n) => back.includes(n.title)),
            back,
          ),
      ).toBeTruthy();
    expect(new URL(p.url()).pathname).toBe(url);
    await p.mouse.move(x, y);
    await p.mouse.wheel(0, 145);
    await sleep(p);
    expect(await coords()).not.toBe(end);
    await scene.focus();
    await p.keyboard.press("ArrowLeft");
    await p.keyboard.press("+");
    await p.keyboard.press("0");
    await expect(scene).toHaveAttribute("data-rotating", "true");
  }
});
test("별 선택, 글 읽기, 돌아오기, 묶음 펼치기", async ({
  page: p,
  isMobile,
}) => {
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.goto("/");
  await p.locator(".ready").waitFor();
  // Orbiting targets never settle for locator.click/tap's stability check.
  async function hitMovingTarget(target) {
    await expect(target).toBeVisible();
    let center;
    await expect.poll(async () => {
      center = await target.evaluate((node) => {
        const rect = node.getBoundingClientRect();
        const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
        return node.contains(document.elementFromPoint(x, y)) ? [x, y] : null;
      });
      return center;
    }).not.toBeNull();
    if (isMobile) await p.touchscreen.tap(...center);
    else await p.mouse.click(...center);
  }
  await hitMovingTarget(p.locator('[href="/categories/blog-docs/"].planet'));
  await expect(p.locator("#count")).toContainText("블로그/기술문서");
  await expect(p.locator(".row")).toHaveCount(
    data().filter((x) => x.categories.includes("블로그/기술문서")).length,
  );
  const star = p.locator(".star:visible").first();
  await hitMovingTarget(star);
  await expect(p.locator(".read")).toBeVisible();
  await sleep(p, 160);
  const url = p.url(),
    title = await p.locator("#preview h3").textContent();
  await p.locator(".theme-toggle").click();
  await p.locator(".read").click();
  await expect(p.locator(".article-header h1")).toHaveText(title);
  await expect(p.locator("html")).toHaveAttribute("data-theme", "light");
  await p.goBack();
  await expect(p.locator("#preview h3")).toHaveText(title);
  expect(p.url()).toBe(url);
  await p.keyboard.press("Escape");
  await expect(p.locator(".transport, #year, #play")).toHaveCount(0);
  await p.goto("/categories/ctf-wargame/");
  const cluster = p.locator(".cluster:visible").first();
  {
    await expect(cluster).toBeVisible();
    await hitMovingTarget(cluster);
    await expect(p.locator(".cluster").filter({ hasText: "−" })).toBeVisible();
    await hitMovingTarget(p.locator(".cluster").filter({ hasText: "−" }));
    await expect(p.locator(".cluster[aria-expanded=true]")).toHaveCount(0);
  }
});
test("아카이브 번호와 조합 검색, 달력 날짜, 본문 탐색", async ({
  page: p,
  isMobile,
}) => {
  await p.goto("/archive/");
  await expect(p.locator(".row b").first()).toHaveText(String(data().length));
  await p.locator("#sort-toggle").click();
  await expect(p.locator(".row b").first()).toHaveText("01");
  await p.selectOption("[name=category]", "블로그/기술문서");
  await p.selectOption("[name=tag]", "EIP");
  await expect(p.locator(".row")).toHaveCount(
    data().filter(
      (a) => a.tags.includes("EIP") && a.categories.includes("블로그/기술문서"),
    ).length,
  );
  await p.selectOption("[name=month]", "01");
  await expect(p.locator("#records")).toContainText("없습니다");
  await p.goBack();
  await expect(p.locator(".row").first()).toBeVisible();
  await p.goForward();
  await expect(p.locator(".row")).toHaveCount(0);
  await p.locator("#refine button[type=reset]").click();
  await expect(p.locator(".row b").first()).toHaveText(String(data().length));
  await p.locator("#pages button").filter({ hasText: "2" }).first().click();
  await expect(p.locator(".row b").first()).toHaveText(
    String(data().length - 6),
  );
  await p.goto("/about/");
  await p.locator("#year").selectOption(data()[0].date.slice(0, 4));
  await p.locator('#calendar a[title^="' + data()[0].date + '"]').click();
  await expect(p.locator(".row")).toHaveCount(
    data().filter((a) => a.date === data()[0].date).length,
  );
  await p.goto("/eip/5/");
  if (isMobile) await p.locator(".toc-panel summary").click();
  const link = p.locator(".toc-scroll a").nth(1);
  await link.click();
  await sleep(p);
  await expect(link).toHaveAttribute("aria-current", "location");
  await p.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await p.locator(".copy-button").first().click();
  await expect(p.locator(".copy-button").first()).toContainText("완료");
});
test("연결 경계와 대량 자료", async ({ page: p }) => {
  const item = data()[0];
  const fake = (n) =>
    Array.from({ length: n }, (_, i) => ({
      ...item,
      url: "/sample/" + i + "/",
      tags: ["topic"],
      date: "2024-02-29",
      id: i + 1,
      recordOrder: i + 1,
    }));
  const age = [30, 31, 90, 91, 91, 91];
  const samples = fake(6).map((p, i) => ({
    ...p,
    date: new Date(Date.UTC(2025, 0, 1 - age[i])).toISOString().slice(0, 10),
  }));
  const groups = group(samples, "2025-01-01");
  expect(groups.map((g) => g.posts.length)).toEqual([1, 5]);
  expect(groups[1].old.length).toBe(3);
  await p.emulateMedia({ reducedMotion: "reduce" });
  for (const n of [0, 1, 101, 300, 500]) {
    const records = fake(n);
    await p.route("**/search.json", (r) => r.fulfill({ json: records }));
    await p.goto("/categories/");
    await expect(p.locator("#count")).toContainText(n + "개의 기록");
    await expect(p.locator(".star")).toHaveCount(n);
    await expect(p.locator(".row")).toHaveCount(n);
    if (n > 0)
      await expect(p.locator(".row b").first()).toHaveText(
        String(n).padStart(2, "0"),
      );
    if (n > 2) await expect(p.locator(".cluster")).toHaveCount(1);
  }
});
test("검색 네트워크 장애와 정적 목록", async ({
  page: p,
  browser,
  baseURL,
}) => {
  await p.route("**/search.json", (r) => r.abort("failed"));
  await p.goto("/categories/");
  await expect(p.locator(".fallback")).toHaveCount(data().length);
  const plain = await browser.newPage({ javaScriptEnabled: false });
  await plain.goto(baseURL + "/");
  await expect(plain.locator(".planet")).toHaveCount(6);
  await plain.goto(baseURL + "/archive/");
  await expect(plain.locator(".fallback")).toHaveCount(data().length);
  await plain.close();
});

test("Archive 101개 페이지 경계와 윤년, 시리즈 없는 글", async ({
  page: p,
}) => {
  const seed = data()[0];
  const fixture = Array.from({ length: 101 }, (_, i) => ({
    ...seed,
    url: "/example/" + i + "/",
    recordOrder: i + 1,
    date: "2024-02-29",
    tags: ["Verification"],
    text: "test",
  }));
  await p.route("**/search.json", (r) => r.fulfill({ json: fixture }));
  await p.goto("/archive/");
  const seq = p.locator(".result-sequence");
  await expect(seq.first()).toHaveText("101");
  expect(
    await seq.first().evaluate((n) => n.scrollWidth <= n.clientWidth),
  ).toBeTruthy();
  await p.locator("#pages button").filter({ hasText: /^17$/ }).click();
  await expect(seq.last()).toHaveText("01");
  await p.goto("/about/");
  await p.locator("#year").selectOption("2024");
  await expect(p.locator("#calendar a")).toHaveCount(366);
  await expect(
    p.locator('#calendar a[title="2024-02-29 · 101개"]'),
  ).toHaveCount(1);
  await p.goto("/categories/?star=1");
  await expect(p.locator("#preview .read")).toBeVisible();
  await expect(p.locator("#preview .series")).toHaveCount(0);
});
test("시점과 접힘 복원 및 천구 정면 투영", async ({ page: p }) => {
  await p.goto("/categories/ctf-wargame/");
  await p.locator(".ready").waitFor();
  await p.locator(".scene").press("Space");
  await p.locator(".cluster:visible").first().click();
  await sleep(p, 860);
  await p.locator(".scene").press("+");
  await p.locator(".star:visible").first().click();
  await sleep(p, 750);
  const center = await p.locator(".scene").boundingBox();
  const id = +new URL(p.url()).searchParams.get("star");
  const title = data().find((x) => x.recordOrder === id).title;
  const active = p.locator(".star").filter({ visible: true });
  const pos = await active.evaluateAll(
    (nodes, title) =>
      nodes
        .find((n) => n.title.startsWith(title))
        .getBoundingClientRect()
        .toJSON(),
    title,
  );
  expect(
    Math.abs(pos.x + pos.width / 2 - center.x - center.width / 2),
  ).toBeLessThan(4);
  expect(
    Math.abs(pos.y + pos.height / 2 - center.y - center.height / 2),
  ).toBeLessThan(4);
  await p.locator("#preview .read").click();
  await p.goBack();
  await expect(p.locator("#preview h3")).toHaveText(title);
  await expect(p.locator(".cluster[aria-expanded=true]").first()).toBeVisible();
  await p.reload();
  await expect(p.locator("#preview h3")).toHaveText(title);
  expect(await p.evaluate(() => history.state.camera.zoom)).toBeGreaterThan(1);
});

test("조작 막대 없이 회전하고 선택과 해제에 맞춰 정지·재개한다", async ({
  page,
}) => {
  await page.addInitScript(() =>
    sessionStorage.setItem("somani-intro-seen-archive-v2", "1"),
  );
  for (const route of ["/", "/categories/"]) {
    await page.goto(route);
    await expect(
      page.locator(".tools,.flight,[data-intro-replay],[data-action]"),
    ).toHaveCount(0);
    const scene = page.locator(".scene.ready");
    await expect(scene).toHaveAttribute("data-rotating", "true");
    const coordinates = () =>
      scene
        .locator("a,button")
        .evaluateAll((nodes) => nodes.map((n) => n.style.transform).join());
    const first = await coordinates();
    await expect.poll(coordinates).not.toEqual(first);
    if (route === "/categories/") {
      const b = await page.locator(".star:visible").first().boundingBox();
      await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
      await expect(page.locator("#preview .read")).toBeVisible();
      await expect(scene).toHaveAttribute("data-rotating", "false");
      await page.waitForTimeout(750);
      const stopped = await coordinates();
      await page.waitForTimeout(240);
      expect(await coordinates()).toBe(stopped);
      await page.locator("#clear").click();
      await expect(scene).toHaveAttribute("data-rotating", "true");
      await expect.poll(coordinates).not.toBe(stopped);
    }
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(route);
    await expect(scene).toHaveAttribute("data-rotating", "true");
    await page.emulateMedia({ reducedMotion: "no-preference" });
  }
});

test("본문 복귀 후 천구와 미리보기가 겹치지 않는다", async ({
  page,
  isMobile,
}) => {
  const sizes = isMobile
    ? [
        [320, 568],
        [390, 844],
        [430, 932],
      ]
    : [[1344, 840]];
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    for (const theme of ["dark", "light"]) {
      await page.goto("/categories/blog-docs/?star=28");
      await page.evaluate((t) => {
        localStorage.setItem("somani-theme", t);
        document.documentElement.dataset.theme = t;
      }, theme);
      const preview = page.locator("#preview.chosen");
      const title = await preview.locator("h3").innerText();
      await preview.locator(".read").click();
      await expect(page.locator(".article-header h1")).toHaveText(title);
      await page.locator(".article-back").click();
      await expect(preview.locator("h3")).toHaveText(title);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(page.locator(".scene.ready")).toHaveAttribute(
        "data-rotating",
        "false",
      );
      const scope = await page.locator(".scope").boundingBox();
      const panel = await preview.boundingBox();
      if (!isMobile) {
        expect(panel.x).toBeGreaterThanOrEqual(scope.x + scope.width - 1);
        continue;
      }
      expect(panel.y).toBeGreaterThanOrEqual(scope.y + scope.height + 10);
      expect(panel.x + panel.width).toBeLessThanOrEqual(width);
      await expect(preview.locator(".read")).toBeInViewport();
      await preview.locator("#fold").tap();
      await expect(preview.locator("h3")).toBeHidden();
      await preview.locator("#fold").tap();
      await expect(preview.locator("h3")).toBeVisible();
    }
  }
});

test("선택을 바꾼 후 글에서 돌아오면 새 별이 선택된다", async ({
  page,
  isMobile,
}) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/categories/blog-docs/?star=28");
  const preview = page.locator("#preview h3");
  await expect(preview).toContainText("ERC-1967");
  const star = page.locator('.star:visible:not([title*="ERC-1967"])').first();
  const title = (await star.getAttribute("title")).replace(
    / · \d{4}-\d{2}-\d{2}$/,
    "",
  );
  await star.press("Enter");
  await expect(preview).toHaveText(title);
  const selected = page.url();
  expect(new URL(selected).searchParams.get("star")).toMatch(/^\d+$/);
  expect(selected).not.toContain("star=28");
  await page.locator("#preview .read").click();
  await expect(page.locator(".article-header h1")).toHaveText(title);
  await page.locator(".article-back").click();
  await expect(page).toHaveURL(selected);
  await expect(preview).toHaveText(title);
  await expect(page.locator(".scene")).toHaveAttribute(
    "data-rotating",
    "false",
  );
});

test("이전 인트로 기록과 정지된 카메라가 있어도 새 모션을 시작한다", async ({
  page,
}) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("somani-intro-seen-orbital-atlas-v20261125", "1");
    history.replaceState({ camera: { auto: false } }, "");
  });
  await page.goto("/");
  await expect(page.locator(".intro")).toBeVisible();
  await page.keyboard.press("Escape");
  for (const path of ["/", "/categories/"]) {
    await page.goto(path);
    const scene = page.locator(".scene.ready");
    await expect(scene).toHaveAttribute("data-rotating", "true");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(scene).toHaveAttribute("data-rotating", "true");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(scene).toHaveAttribute("data-rotating", "true");
    const assets = await page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .map((e) => new URL(e.name))
        .filter(
          (u) =>
            u.pathname.startsWith("/assets/") && /\.(js|css)$/.test(u.pathname),
        )
        .map((u) => u.searchParams.get("v")),
    );
    expect(assets.length).toBeGreaterThanOrEqual(8);
    expect(new Set(assets).size).toBe(1);
    expect(assets[0]).toMatch(/^[a-f0-9]{16}$/);
  }
});

test("활동 달력과 글 이동 영역이 다른 콘텐츠를 가리지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 1344, height: 720 });
  await page.goto("/about/");
  await page.locator("#calendar a").first().waitFor();
  expect(await page.locator("#calendar").evaluate((grid) =>
    [...grid.children].every((day) => day.getBoundingClientRect().bottom <= grid.getBoundingClientRect().bottom)
  )).toBe(true);
  await page.goto("/eip/2/");
  const toc = page.locator(".toc-scroll");
  await toc.locator("a").first().waitFor();
  expect((await toc.boundingBox()).height).toBeGreaterThan(260);
  await page.locator(".article-bottom-navigation").scrollIntoViewIfNeeded();
  const rail = await page.locator(".article-rail").boundingBox();
  const nav = await page.locator(".article-bottom-navigation").boundingBox();
  expect(nav.x + nav.width).toBeLessThan(rail.x);
});

test("작은 별자리의 두 별은 선택 전후 모두 보이고 각각 해당 글을 연다", async ({ page }) => {
  await page.goto("/categories/bug-bounty/");
  const stars = page.locator(".star:visible");
  await expect(stars).toHaveCount(2);
  for (const tag of ["CodeQL", "Fuzzing"]) {
    const post = data().find((p) => p.tags[0] === tag);
    const star = page.locator('.star[title^="' + tag + '"]');
    await expect(star).toHaveAttribute("data-label", tag);
    await star.click();
    await expect(page.locator("#preview .read")).toHaveAttribute("href", post.url);
    await sleep(page, 720);
    await expect(stars).toHaveCount(2);
    await page.mouse.move(0, 0);
  }
});
test("기본 주소에서 이전 설정 없이 회전하고 이전 정지 설정도 무시한다", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const path of ["/", "/categories/", "/categories/bug-bounty/", "/"]) {
    await page.goto(path);
    const scene = page.locator(".scene.ready");
    await expect(scene).toHaveAttribute("data-rotating", "true");
    await expect(page.locator(".motion-choice")).toHaveCount(0);
    const position = () => scene.locator(".planet, .star").evaluateAll(nodes =>
      nodes.map(n => n.style.transform).join()
    );
    const before = await position();
    await expect.poll(position).not.toBe(before);
    await scene.press("Space");
    await expect(scene).toHaveAttribute("data-rotating", "false");
    await page.evaluate(() => localStorage.setItem("somani-motion", "off"));
  }
});
test("전체 천구는 카테고리별로 연결하고 중복 글은 한 번만 표시한다", async ({page}) => {
  await page.goto("/categories/");
  await page.locator(".scene.ready").waitFor();
  const posts = data();
  const names = [...new Set(posts.flatMap((p) => p.categories))].sort();
  expect((await page.locator(".topic-label").allTextContents()).sort()).toEqual(names);
  await expect(page.locator(".star")).toHaveCount(posts.length);
  await expect(page.locator(".filters")).not.toContainText("기록 필터");
  await expect(page.locator(".topic-label:visible")).toHaveCount(names.length);
});
test("작은 화면에서도 네 카테고리 이름이 겹치지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/categories/");
  await page.waitForSelector(".topic-label");
  const boxes = await page.locator(".topic-label").evaluateAll(nodes =>
    nodes.map(n => n.getBoundingClientRect().toJSON())
  );
  for (const [i,a] of boxes.entries()) {
    for (const b of boxes.slice(i+1)) {
      expect(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top).toBe(true);
    }
  }
});
