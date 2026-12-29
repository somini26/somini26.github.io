import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    sessionStorage.setItem("somani-intro-seen-orbital-atlas-v20261125", "1"),
  );
});

test("navigation, six category pages, empty states and accessibility", async ({
  page,
}, testInfo) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto("/");
  await expect(page.locator(".atlas-greeting h1")).toContainText("안녕하세요");
  await expect(page.locator(".atlas-greeting h1")).toContainText("somani");
  const topics=page.locator(".solar .planet")
  await expect(page.locator(".solar .scene.ready canvas")).toBeVisible()
  await expect(topics).toHaveCount(6)
  await expect(topics).toHaveText(["개발","CTF/Wargame","Bug Bounty","블로그/기술문서","논문/컨퍼런스","공모전/자격증"])
  await expect(page.locator(".site-wordmark")).toContainText("somani’s archive")
  const profile = await page.request.get('/assets/images/profile-hachiware.jpg')
  expect(profile.ok()).toBe(true)
  expect(profile.headers()['content-type']).toContain('image/jpeg')
  await expect(page.locator(".recent a")).toHaveCount(3)
  await expect(page.locator('.rule a')).toHaveAttribute('href','/archive/')
  await expect(
    page.getByRole("button", { name: "라이트 모드로 전환" }),
  ).toContainText("Light");
  if (testInfo.project.name === "mobile") {
    await page.locator("[data-mobile-menu] summary").click();
    const mobileNavigation = page.getByRole("navigation", {
      name: "모바일 주 메뉴",
    });
    await expect(mobileNavigation).toBeVisible();
    await expect(mobileNavigation.getByRole("link")).toHaveCount(4);
  }
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(accessibility.violations).toEqual([]);
  await page.goto("/about/");
  const profileImage = page.locator(
    '.avatar img[src="/assets/images/profile-hachiware-about.jpg"]',
  );
  await expect(profileImage).toHaveAttribute(
    "alt",
    "컴퓨터 앞에 앉아 커피를 마시는 파란 귀의 하치와레 캐릭터",
  );
  await expect
    .poll(() =>
      profileImage.evaluate(
        (image) =>
          image.complete &&
          image.naturalWidth === 736 &&
          image.naturalHeight === 736,
      ),
    )
    .toBeTruthy();
  await page.goto("/categories/");
  const cards = page.locator('.topic-directory a:not([href="/categories/"])');
  await expect(cards).toHaveCount(6);
  for (const url of await cards.evaluateAll((nodes) =>
    nodes.map((n) => n.getAttribute("href")),
  )) {
    await page.goto(url);
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.locator(".filters [aria-current]")).toHaveAttribute("href",url)
    const count=Number(await page.locator(".filters [aria-current] small").innerText())
    await expect(page.locator("#count")).toContainText(count+"개의 기록")
    await expect(page.locator("#records .row")).toHaveCount(count)
    await expect(page.locator(".star")).toHaveCount(count)
    if (!count)
      await expect(page.locator(".empty-state")).toContainText(
        "아직 공개된 기록이 없습니다",
      );
    else await expect(page.locator(".post-card").first()).toBeVisible();
  }
  expect(errors).toEqual([]);
});
test("search, tags, URL restoration and safe search input", async ({
  page,
}) => {
  await page.goto("/archive/");
  for (const tag of ["모든 태그", "#Eleventy", "#GitHub", "#CTF", "#SECTOR"])
    await expect(page.locator("#tag-filter")).toContainText(tag);
  await page.getByRole("searchbox", { name: "게시글 검색" }).fill("GitHub Pages 블로그 구축 기록");
  await expect(page.locator("#archive-results .post-card")).toHaveCount(1);
  await page.getByRole("searchbox", { name: "게시글 검색" }).fill("없는검색어");
  await expect(page.locator("#archive-results")).toContainText(
    "조건에 맞는 기록이 없습니다",
  );
  await page.getByRole("button", { name: "필터 초기화" }).click();
  await page.locator("#tag-filter").selectOption("Eleventy");
  await expect(page).toHaveURL(/tag=Eleventy/);
  await page.reload();
  await expect(page.locator("#tag-filter")).toHaveValue("Eleventy");
  await expect(page.locator("#archive-results .post-card")).toHaveCount(1);
  await page.getByRole("searchbox", { name: "게시글 검색" }).fill("<img src=x onerror=alert(1)>");
  await expect(page.locator("#archive-results img")).toHaveCount(0);
  await page.goto("/archive/?tag=Unknown");
  await expect(page.locator("#archive-results")).toContainText(
    "조건에 맞는 기록이 없습니다",
  );
});
test("published-date sorting preserves filters and URL state", async ({ page }) => {
  await page.goto("/archive/?tag=SECTOR");
  const sequences = page.locator("#archive-results .result-sequence");
  await expect(sequences).toHaveText(["05", "04", "03", "02", "01"]);
  await page.getByRole("button", { name: "현재 최신순, 오래된순으로 전환" }).click();
  await expect(page).toHaveURL(/tag=SECTOR/);
  await expect(page).toHaveURL(/sort=oldest/);
  await expect(page.locator("#tag-filter")).toHaveValue("SECTOR");
  await expect(sequences).toHaveText(["01", "02", "03", "04", "05"]);
  await page.evaluate(() => history.back());
  await expect(sequences.first()).toHaveText("05");
  await page.evaluate(() => history.forward());
  await expect(sequences.first()).toHaveText("01");
  await page.reload();
  await expect(page.getByRole("button", { name: "현재 오래된순, 최신순으로 전환" })).toBeVisible();
  await expect(sequences.first()).toHaveText("01");
  await page.getByRole("button", { name: "현재 오래된순, 최신순으로 전환" }).press("Enter");
  await expect(sequences.first()).toHaveText("05");
  await expect(page).not.toHaveURL(/sort=oldest/);
});

test("category selection synchronizes controls, heading, results, URL and history", async ({ page }) => {
  const category = "블로그/기술문서";
  await page.goto("/archive/?q=EIP&tag=Ethereum");
  await page.locator("#category-filter").selectOption(category);
  await expect(page.locator("#category-filter")).toHaveValue(category);
  await expect(page.locator(".category-shortcuts [aria-current=page]")).toHaveText(category);
  await expect.poll(() => page.locator(".category-shortcuts [aria-current=page]").evaluate((link) => {
    const linkRect = link.getBoundingClientRect();
    const navRect = link.parentElement.getBoundingClientRect();
    return linkRect.left >= navRect.left && linkRect.right <= navRect.right;
  })).toBeTruthy();
  await expect(page.locator("#archive-list-title")).toHaveText(`${category} 기록`);
  await expect(page).toHaveURL(/q=EIP/);
  await expect(page).toHaveURL(/tag=Ethereum/);
  await expect(page).toHaveURL(/category=/);
  const filteredCount = await page.locator("#archive-results .post-card").count();
  expect(filteredCount).toBeGreaterThan(0);
  await expect(page.locator("#result-count")).toHaveText(`${filteredCount}개의 기록`);
  await expect(page.locator("#archive-results .result-sequence")).toHaveText(
    Array.from({ length: filteredCount }, (_, index) =>
      String(filteredCount - index).padStart(2, "0"),
    ),
  );

  await page.getByRole("navigation", { name: "카테고리 바로가기" })
    .getByRole("link", { name: "CTF/Wargame", exact: true })
    .click();
  await expect(page.locator("#category-filter")).toHaveValue("CTF/Wargame");
  await expect(page.locator("#archive-list-title")).toHaveText("CTF/Wargame 기록");
  await expect(page.locator("#result-count")).toHaveText("0개의 기록");
  await expect(page.locator("#archive-results")).toContainText("조건에 맞는 기록이 없습니다.");
  await expect(page).toHaveURL(/q=EIP/);
  await expect(page).toHaveURL(/tag=Ethereum/);

  await page.goBack();
  await expect(page.locator("#category-filter")).toHaveValue(category);
  await expect(page.locator("#archive-list-title")).toHaveText(`${category} 기록`);
  await page.goForward();
  await expect(page.locator("#category-filter")).toHaveValue("CTF/Wargame");
  await page.getByRole("button", { name: "필터 초기화" }).click();
  await expect(page.locator("#category-filter")).toHaveValue("");
  await expect(page.locator(".category-shortcuts [aria-current=page]")).toHaveText("전체");
  await expect(page.locator("#archive-list-title")).toHaveText("전체 기록");
  await expect(page).not.toHaveURL(/category=|q=|tag=|sort=/);

  await page.goto("/categories/")
  await page.locator('.topic-directory a[href="/categories/blog-docs/"]').click()
  await expect(page).toHaveURL(/categories\/blog-docs\//)
  await expect(page.locator('.category-switcher [aria-current=page]')).toContainText(category)
  const count=Number(await page.locator('.category-switcher [aria-current=page] small').innerText())
  await expect(page.locator('#count')).toHaveText(category+' · '+count+'개의 기록')
  await expect(page.locator('#records .row')).toHaveCount(count)
  await page.goto("/categories/competitions-certifications/")
  await expect(page.locator('#count')).toHaveText("공모전/자격증 · 0개의 기록")
  await expect(page.locator('#records')).toContainText("아직 공개된 기록이 없습니다.")
  await expect(page.locator("#play")).toBeDisabled()
});

test("gapped fixture keeps record data while recalculating display sequences", async ({ page }) => {
  const fixture = [3, 8, 12].map((recordOrder) => ({
    title: `기록 ${recordOrder}`,
    description: "격리된 정렬 검사",
    url: `/fixture/${recordOrder}/`,
    date: "2026-01-01",
    recordOrder,
    categories: ["개발"],
    tags: ["fixture"],
    readingTime: 1,
    categoryLinks: [{ name: "개발", slug: "development" }],
    text: "fixture",
  }));
  await page.route("**/search.json", (route) => route.fulfill({ json: fixture }));
  await page.goto("/archive/?sort=oldest");
  await expect(page.locator("#archive-results .result-sequence")).toHaveText(["01", "02", "03"]);
  expect(await page.locator("#archive-results .post-card").evaluateAll((nodes) => nodes.map((node) => node.dataset.recordOrder))).toEqual(["3", "8", "12"]);
  await page.getByRole("button", { name: "현재 오래된순, 최신순으로 전환" }).click();
  await expect(page.locator("#archive-results .result-sequence")).toHaveText(["03", "02", "01"]);
  expect(await page.locator("#archive-results .post-card").evaluateAll((nodes) => nodes.map((node) => node.dataset.recordOrder))).toEqual(["12", "8", "3"]);
});

test("display sequences keep three or more digits visible", async ({ page }) => {
  const fixture = Array.from({ length: 101 }, (_, index) => ({
    title: `기록 ${index + 1}`,
    description: "세 자리 순번 검사",
    url: `/fixture/${index + 1}/`,
    date: `2026-01-${String((index % 28) + 1).padStart(2, "0")}`,
    recordOrder: index + 1,
    categories: ["개발"],
    tags: ["fixture"],
    readingTime: 1,
    categoryLinks: [{ name: "개발", slug: "development" }],
    text: "fixture",
  }));
  await page.route("**/search.json", (route) => route.fulfill({ json: fixture }));
  await page.goto("/archive/");
  const sequences = page.locator("#archive-results .result-sequence");
  await expect(sequences.first()).toHaveText("101");
  const seen=[]
  for(let n=1;n<=Math.ceil(fixture.length/6);n++){
    if(n>1)await page.locator('#pages button').filter({hasText:new RegExp('^'+n+'$')}).click()
    await expect(page.locator('#pages [aria-current]')).toHaveText(String(n))
    await expect(sequences).toHaveCount(Math.min(6,101-(n-1)*6))
    expect(await sequences.evaluateAll(nodes=>nodes.every(node=>node.scrollWidth<=node.clientWidth))).toBe(true)
    seen.push(...await sequences.allTextContents())
  }
  expect(seen).toEqual(Array.from({length:101},(_,i)=>String(101-i).padStart(2,'0')))
  await expect(sequences.last()).toHaveText('01')
});

test("archive sorting uses published date before the stable record number", async ({ page }) => {
  const fixture = [
    { title: "번호는 크지만 오래된 글", date: "2025-01-01", recordOrder: 30 },
    { title: "번호는 작지만 최신 글", date: "2026-02-01", recordOrder: 4 },
    { title: "같은 날짜의 앞 번호", date: "2026-01-01", recordOrder: 8 },
    { title: "같은 날짜의 뒤 번호", date: "2026-01-01", recordOrder: 12 },
  ].map((post) => ({
    ...post,
    description: "날짜 정렬 검사",
    url: `/fixture/${post.recordOrder}/`,
    categories: ["개발"],
    tags: ["fixture"],
    readingTime: 1,
    categoryLinks: [{ name: "개발", slug: "development" }],
    text: "fixture",
  }));
  await page.route("**/search.json", (route) => route.fulfill({ json: fixture }));
  await page.goto("/archive/");
  await expect(page.locator("#archive-results h3")).toHaveText([
    "번호는 작지만 최신 글",
    "같은 날짜의 뒤 번호",
    "같은 날짜의 앞 번호",
    "번호는 크지만 오래된 글",
  ]);
  await expect(page.locator("#archive-results .result-sequence")).toHaveText(["04", "03", "02", "01"]);
  await page.getByRole("button", { name: "현재 최신순, 오래된순으로 전환" }).click();
  await expect(page.locator("#archive-results h3")).toHaveText([
    "번호는 크지만 오래된 글",
    "같은 날짜의 앞 번호",
    "같은 날짜의 뒤 번호",
    "번호는 작지만 최신 글",
  ]);
  await expect(page.locator("#archive-results .result-sequence")).toHaveText(["01", "02", "03", "04"]);
});
test("post, TOC, code copy, theme persistence, overflow and accessibility", async ({
  page,
  context,
}, testInfo) => {
  test.setTimeout(60_000);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/posts/github-pages-blog/");
  await expect(page.locator(".article-prose .token").first()).toBeVisible();
  if (testInfo.project.name === "mobile")
    await page.locator(".toc-panel summary").click();
  await expect(
    page.getByRole("navigation", { name: "게시글 목차" }),
  ).toBeVisible();
  if (testInfo.project.name === "desktop")
    await expect(page.getByRole("navigation", { name: "글 탐색" })).toContainText(
      "현재 글 · 001",
    );
  await page
    .getByRole("navigation", { name: "게시글 목차" })
    .getByRole("link", { name: "Markdown 글이 공개되기까지" })
    .click();
  await expect(page).toHaveURL(/#5-markdown-/);
  await expect(
    page.getByRole("heading", { name: "Markdown 글이 공개되기까지" }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator(".reading-progress")
        .evaluate((node) => parseFloat(node.style.width)),
    )
    .toBeGreaterThan(0);
  await page.getByRole("button", { name: "코드 복사" }).first().click();
  await expect(page.getByRole("button", { name: "복사 완료" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    "git clone",
  );
  await page.getByRole("button", { name: "라이트 모드로 전환" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(
    page.getByRole("button", { name: "다크 모드로 전환" }),
  ).toContainText("Dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  for (const theme of ["light", "dark"]) {
    if (theme === "dark")
      await page.getByRole("button", { name: "다크 모드로 전환" }).click();
    await page.waitForTimeout(250);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(results.violations).toEqual([]);
  }
  for (const url of [
    "/",
    "/archive/",
    "/categories/",
    "/about/",
    "/posts/github-pages-blog/",
    "/posts/sector-2026-overview/",
    "/404.html",
  ]) {
    await page.goto(url);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBeTruthy();
    await page.screenshot({
      path: `test-results/${testInfo.project.name}-${url === "/" ? "home" : url.split("/").filter(Boolean)[0]}.png`,
      fullPage: true,
      animations: "disabled",
    });
  }
});
test("Markdown emphasis renders and TOC state stays plain and linked", async ({
  page,
}, testInfo) => {
  await page.goto("/posts/my-values-and-next-seven-months/");
  const paragraph = page
    .locator(".article-prose > p")
    .filter({ hasText: "나에 대해 기록하기" });
  await expect(paragraph).toHaveCount(1);
  await expect(paragraph.locator("strong")).toHaveText("나에 대해 기록하기");
  await expect(paragraph).not.toContainText("**");

  if (testInfo.project.name === "mobile")
    await page.locator(".toc-panel summary").click();
  const toc = page.getByRole("navigation", { name: "게시글 목차" });
  const tocLink = toc.getByRole("link", {
    name: "2. 나의 기준을 나이츠프론티어에서 어떻게 실천하고 싶은가?",
    exact: true,
  });
  const heading = page.getByRole("heading", {
    name: "2. 나의 기준을 나이츠프론티어에서 어떻게 실천하고 싶은가?",
    exact: true,
  });
  const headingId = await heading.getAttribute("id");
  await expect(tocLink).toHaveAttribute("href", `#${headingId}`);
  await tocLink.click();
  await expect
    .poll(() => page.evaluate(() => decodeURIComponent(location.hash.slice(1))))
    .toBe(headingId);
  await expect.poll(() => heading.evaluate((node) => {
    const header = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header")) || 0;
    return Math.abs(node.getBoundingClientRect().top - ((header + 24) * 2));
  })).toBeLessThan(3);
  await expect.poll(() => tocLink.getAttribute("aria-current")).toBe("location");

  for (const selector of [
    "[data-article-toc]",
    ".record-navigation",
    ".related-posts",
    ".article-bottom-navigation",
  ]) {
    const text = await page.locator(selector).textContent();
    expect(text).not.toMatch(/\*\*|__|\x60|!?\[[^\]]+\]\([^\)]+\)/);
  }
  const visibleLeak = await page.locator("main").evaluate((main) => {
    const clone = main.cloneNode(true);
    clone.querySelectorAll("pre, code, script, style").forEach((node) =>
      node.remove(),
    );
    return clone.textContent.match(
      /\*\*[^*\n]+\*\*|__[^_\n]+__|\x60[^\x60\n]+\x60|!?\[[^\]\n]+\]\([^\)\n]+\)/,
    )?.[0] || null;
  });
  expect(visibleLeak).toBeNull();

  await page.goto("/archive/?q=나를%20움직이는%20기준");
  await expect(page.locator("#archive-results .post-card")).toHaveCount(1);
  await expect(page.locator("#archive-results h3")).toHaveText(
    "나를 움직이는 기준, 그리고 앞으로의 7개월",
  );
});
test("light theme uses the muted lavender palette and keeps a clear focus ring", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem("somani-theme", "light");
    document.documentElement.dataset.theme = "light";
  });
  const toggle = page.locator(".theme-toggle:visible").first();
  await expect(toggle).toBeVisible();
  expect(await toggle.evaluate((node) => {
    const style = getComputedStyle(node);
    return { borderWidth: style.borderWidth, borderColor: style.borderColor };
  })).toEqual({ borderWidth: "1px", borderColor: "rgba(130, 101, 187, 0.68)" });
  await toggle.focus();
  expect(await toggle.evaluate((node) => {
    const style = getComputedStyle(node);
    return {
      outlineWidth: style.outlineWidth,
      outlineColor: style.outlineColor,
      boxShadow: style.boxShadow,
    };
  })).toEqual({
    outlineWidth: "3px",
    outlineColor: "rgb(82, 38, 152)",
    boxShadow: "none",
  });
});
test("static navigation works without JavaScript", async ({ browser }, testInfo) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("http://127.0.0.1:8080/");
  if (testInfo.project.name === "mobile") {
    await expect(page.locator('a[href="/archive/"]').first()).toHaveCount(1);
    await page.goto("http://127.0.0.1:8080/archive/");
  } else {
    const navigation = page.getByRole("navigation", { name: "주 메뉴" });
    await expect(navigation).toBeVisible();
    await navigation.getByRole("link", { name: "Archive", exact: true }).click();
  }
  const staticCards = page.locator("#archive-results .post-card");
  const staticCount = await staticCards.count();
  expect(staticCount).toBeGreaterThan(0);
  await expect(page.locator("#archive-results .result-sequence").first()).toHaveText(String(staticCount).padStart(2, "0"));
  await expect(page.locator("#archive-results .result-sequence").last()).toHaveText("01");
  await page.locator('.post-card h3 a[href="/posts/github-pages-blog/"]').click();
  await expect(page.locator(".article-prose")).toContainText(
    "블로그를 만든 이유",
  );
  await context.close();
});

test("all primary pages remain accessible in both themes and narrow layouts", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  for (const theme of ["dark", "light"]) {
    await page.goto("/");
    await page.evaluate((theme) => {
      localStorage.setItem("somani-theme", theme);
      document.documentElement.dataset.theme = theme;
    }, theme);
    for (const url of [
      "/",
      "/archive/",
      "/categories/",
      "/about/",
      "/posts/joint-ctf-overview/",
      "/posts/apeows/",
      "/posts/my-values-and-next-seven-months/",
      "/404.html",
    ]) {
      await page.goto(url);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect(results.violations).toEqual([]);
    }
  }
  for (const width of [320, 768]) {
    await page.setViewportSize({ width, height: 900 });
    for (const url of [
      "/",
      "/archive/",
      "/categories/",
      "/about/",
      "/posts/github-pages-blog/",
      "/posts/bomblab-gdb-binary-patch/",
      "/posts/apeows/",
      "/posts/zigzag/",
      "/posts/my-values-and-next-seven-months/",
    ]) {
      await page.goto(url);
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            document.documentElement.clientWidth,
        ),
      ).toBeTruthy();
    }
  }
  expect(errors).toEqual([]);
});
