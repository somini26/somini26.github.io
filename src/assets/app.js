const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

const themeButtons = $$(".theme-toggle");
themeButtons.forEach((button) => (button.hidden = false));
function updateThemeControls() {
  const dark = document.documentElement.dataset.theme !== "light";
  themeButtons.forEach((button) => {
    button.setAttribute("aria-label", dark ? "라이트 모드로 전환" : "다크 모드로 전환");
    $(".theme-icon", button).textContent = dark ? "☼" : "☾";
    $(".theme-label", button).textContent = dark ? "Light" : "Dark";
  });
}
updateThemeControls();
themeButtons.forEach((button) =>
  button.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("somani-theme", next); } catch {}
    updateThemeControls();
  }),
);

document.addEventListener("keydown", (event) => {
  if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey || ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
  const search = $("#global-search");
  if (!search || !matchMedia("(min-width: 901px)").matches) return;
  event.preventDefault();
  search.focus();
});

function initMobileMenu() {
  const menu = $("[data-mobile-menu]");
  if (!menu) return;
  const summary = $("summary", menu);
  menu.addEventListener("toggle", () => {
    document.body.classList.toggle("menu-open", menu.open);
    summary.setAttribute("aria-label", menu.open ? "메뉴 닫기" : "메뉴 열기");
    if (menu.open) requestAnimationFrame(() => $("a", menu)?.focus({ preventScroll: true }));
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !menu.open) return;
    menu.open = false;
    summary.focus({ preventScroll: true });
  });
  $$("a", menu).forEach((link) => link.addEventListener("click", () => { menu.open = false; }));
}
initMobileMenu();

function initLaunchIntro() {
  const intro = $("[data-launch-intro]");
  if (!intro) return;
  document.body.classList.add("atlas-ready");
  const enter = $("[data-launch-enter]", intro);
  const skip = $("[data-launch-skip]", intro);
  const replays = $$("[data-intro-replay]");
  const key = "somani-intro-seen-orbital-atlas-v20261125";
  const readDuration = (name, fallback) => {
    const value = Number(intro.dataset[name]);
    return Number.isFinite(value) && value >= 0 ? value : fallback;
  };
  const flightMs = readDuration("introFlightMs", 2800);
  const exitMs = readDuration("introExitMs", 400);
  const assetWaitMs = readDuration("introAssetWaitMs", 1500);
  intro.style.setProperty("--intro-flight-duration", `${flightMs}ms`);
  intro.style.setProperty("--intro-exit-duration", `${exitMs}ms`);
  intro.style.setProperty("--intro-pulse-delay", `${Math.max(0, flightMs - 600)}ms`);
  intro.style.setProperty("--intro-pulse-duration", `${Math.min(800, exitMs + 400)}ms`);
  document.body.style.setProperty("--intro-arrival-duration", `${exitMs}ms`);
  let open = false;
  let closing = false;
  let replayRequested = false;
  let autoTimer = 0;
  let exitTimer = 0;
  let assetTimer = 0;
  let playback = 0;
  let flightStartedAt = 0;
  const clearTimers = () => {
    clearTimeout(autoTimer);
    clearTimeout(exitTimer);
    clearTimeout(assetTimer);
    autoTimer = 0;
    exitTimer = 0;
    assetTimer = 0;
  };
  const focusReplay = () => replays.find((item) => item.offsetParent !== null)?.focus({ preventScroll: true });
  const finish = (arrived = false) => {
    const restoreFocus = open && replayRequested;
    if (arrived && flightStartedAt) {
      intro.dataset.introElapsedMs = String(Math.round(performance.now() - flightStartedAt));
    } else {
      delete intro.dataset.introElapsedMs;
    }
    flightStartedAt = 0;
    playback += 1;
    open = false;
    closing = false;
    clearTimers();
    intro.classList.remove("is-visible", "is-playing", "is-entering");
    intro.setAttribute("aria-hidden", "true");
    document.body.classList.remove("intro-open");
    if (!arrived) document.body.classList.remove("atlas-intro-arrived");
    if (restoreFocus) focusReplay();
    replayRequested = false;
  };
  const close = (travel = false) => {
    if (!open) return;
    if (closing) {
      if (!travel) finish(false);
      return;
    }
    closing = true;
    playback += 1;
    clearTimers();
    try { sessionStorage.setItem(key, "1"); } catch {}
    if (travel && !reducedMotion.matches) {
      intro.classList.add("is-entering");
      document.body.classList.add("atlas-intro-arrived");
      exitTimer = setTimeout(() => finish(true), exitMs);
    } else finish(false);
  };
  const waitForCriticalAssets = () => {
    const pending = $$('[data-intro-critical]', intro).filter((image) => !image.complete);
    if (!pending.length) return Promise.resolve();
    const settled = Promise.all(pending.map((image) => new Promise((resolve) => {
      image.addEventListener("load", resolve, { once: true });
      image.addEventListener("error", resolve, { once: true });
    })));
    const timeout = new Promise((resolve) => { assetTimer = setTimeout(resolve, assetWaitMs); });
    return Promise.race([settled, timeout]);
  };
  const show = async (replay = false) => {
    delete intro.dataset.introElapsedMs;
    if (reducedMotion.matches) {
      try { sessionStorage.setItem(key, "1"); } catch {}
      finish(false);
      return;
    }
    const currentPlayback = playback + 1;
    playback = currentPlayback;
    clearTimers();
    document.body.classList.remove("atlas-intro-arrived");
    replayRequested = replay;
    open = true;
    closing = false;
    intro.classList.remove("is-playing", "is-entering");
    intro.classList.add("is-visible");
    intro.setAttribute("aria-hidden", "false");
    document.body.classList.add("intro-open");
    requestAnimationFrame(() => enter?.focus({ preventScroll: true }));
    await waitForCriticalAssets();
    if (!open || closing || currentPlayback !== playback) return;
    clearTimeout(assetTimer);
    assetTimer = 0;
    intro.classList.add("is-playing");
    flightStartedAt = performance.now();
    autoTimer = setTimeout(() => close(true), flightMs);
  };
  enter?.addEventListener("click", () => close(true));
  skip?.addEventListener("click", () => close(false));
  replays.forEach((button) => button.addEventListener("click", () => show(true)));
  intro.addEventListener("pointerdown", (event) => { if (!event.target.closest("button, a")) close(true); });
  document.addEventListener("keydown", (event) => {
    if (!open) {
      if (event.key === "Escape") document.body.classList.remove("atlas-intro-arrived");
      return;
    }
    if (!["Enter", "Escape"].includes(event.key)) return;
    event.preventDefault();
    close(event.key === "Enter");
  });
  const params = new URLSearchParams(location.search);
  let seen = false;
  try { seen = sessionStorage.getItem(key) === "1"; } catch {}
  if (params.get("intro") === "1") {
    params.delete("intro");
    history.replaceState(null, "", `${location.pathname}${params.size ? `?${params}` : ""}${location.hash}`);
    show(true);
  } else if (!seen) show(false);
  else finish(false);
}
initLaunchIntro();

function initAtlasSelection() {
  const map = $("[data-atlas-map]");
  if (!map) return;
  const setActive = (route, active) => {
    $$("[data-orbit]", map).forEach((path) => path.classList.toggle("is-active", active && path.dataset.orbit === route));
  };
  $$('[data-category-trigger][data-route]', map).forEach((link) => {
    const activate = () => setActive(link.dataset.route, true);
    const deactivate = () => setActive(link.dataset.route, false);
    link.addEventListener("pointerenter", activate);
    link.addEventListener("pointerleave", deactivate);
    link.addEventListener("focus", activate);
    link.addEventListener("blur", deactivate);
  });
}
initAtlasSelection();

document.addEventListener("visibilitychange", () => document.body.classList.toggle("is-paused", document.hidden));

const articleContent = $("[data-article-prose]");
if (articleContent) initArticle(articleContent);
function initArticle(content) {
  $$("pre", content).forEach((pre, index) => {
    const code = $("code", pre);
    if (!code) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "copy-button";
    button.textContent = "코드 복사";
    button.setAttribute("aria-label", `${index + 1}번째 코드 복사`);
    button.addEventListener("click", async () => {
      try {
        if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(code.textContent);
        else {
          const area = document.createElement("textarea"); area.value = code.textContent; area.style.position = "fixed"; area.style.opacity = "0"; document.body.append(area); area.select(); if (!document.execCommand("copy")) throw new Error("copy failed"); area.remove();
        }
        button.textContent = "복사 완료 ✓";
        button.setAttribute("aria-label", "복사 완료");
      } catch { button.textContent = "복사 실패"; }
      setTimeout(() => { button.textContent = "코드 복사"; button.setAttribute("aria-label", `${index + 1}번째 코드 복사`); }, 2000);
    });
    pre.prepend(button);
  });
  $$("table", content).forEach((table) => {
    const wrap = document.createElement("div"); wrap.className = "table-scroll"; wrap.tabIndex = 0; wrap.setAttribute("role", "region"); wrap.setAttribute("aria-label", "표 · 가로 스크롤 가능"); table.before(wrap); wrap.append(table);
  });
  const headings = $$("h2, h3", content);
  const navs = $$("[data-article-toc]");
  const tocDetails = $(".toc-panel");
  if (tocDetails && matchMedia("(max-width: 800px)").matches) tocDetails.removeAttribute("open");
  navs.forEach((nav) => headings.forEach((heading) => {
    const link = document.createElement("a"); link.href = `#${heading.id}`; link.textContent = heading.textContent; link.dataset.level = heading.tagName.slice(1); link.addEventListener("click", () => setCurrentHeading(heading)); nav.append(link);
  }));
  const setCurrentHeading = (heading) => navs.forEach((nav) => {
    $$("a", nav).forEach((link) => link.removeAttribute("aria-current"));
    $$("a", nav).find((link) => decodeURIComponent(link.hash) === `#${heading.id}`)?.setAttribute("aria-current", "location");
  });
  if (headings.length && navs.length) {
    let tocFrame = 0;
    const updateCurrentHeading = () => {
      const header = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header")) || 0;
      // The document scroll padding and heading scroll margin are both applied at hash targets.
      const threshold = (header + 24) * 2 + 4;
      let current = headings[0];
      for (const heading of headings) {
        if (heading.getBoundingClientRect().top > threshold) break;
        current = heading;
      }
      setCurrentHeading(current);
    };
    const scheduleCurrentHeading = () => {
      if (tocFrame) return;
      tocFrame = requestAnimationFrame(() => {
        tocFrame = 0;
        updateCurrentHeading();
      });
    };
    addEventListener("scroll", scheduleCurrentHeading, { passive: true });
    addEventListener("resize", scheduleCurrentHeading);
    updateCurrentHeading();
  }
  const progress = $(".reading-progress");
  const updateProgress = () => {
    const article = $("[data-article]"); if (!article || !progress) return;
    const distance = article.offsetHeight - innerHeight;
    const value = distance > 0 ? ((scrollY - article.offsetTop) / distance) * 100 : 100;
    progress.style.width = `${Math.min(100, Math.max(0, value))}%`;
  };
  addEventListener("scroll", updateProgress, { passive: true }); addEventListener("resize", updateProgress); updateProgress();
}

const archive = $("[data-archive]");
if (archive) initArchive(archive);
async function initArchive(root) {
  const search = $("#search", root);
  const tags = $("#tag-filter", root);
  const categories = $("#category-filter", root);
  const results = $("#archive-results", root);
  const count = $("#result-count", root);
  const listTitle = $("#archive-list-title", root);
  const reset = $(".reset-button", root);
  const sortToggle = $("#sort-toggle", root);
  const form = $(".search-form", root);
  const categoryLinks = $$("[data-category-nav]");
  const fixedCategory = root.dataset.category || "";
  const categorySlugs = new Map(
    $$("option[data-slug]", categories).map((option) => [option.value, option.dataset.slug]),
  );
  let sort = "latest";
  let posts = [];
  let searchTimer = 0;
  let displayedCategory = null;
  try {
    const response = await fetch("/search.json");
    if (!response.ok) throw new Error();
    posts = await response.json();
  } catch {
    form?.classList.add("search-unavailable");
    [search, tags, categories, sortToggle].forEach((control) => {
      if (control) control.disabled = true;
    });
    search.placeholder = "검색 인덱스를 불러오지 못했습니다";
    return;
  }
  [...new Set(posts.flatMap((post) => post.tags))]
    .sort((a, b) => a.localeCompare(b, "ko"))
    .forEach((name) => {
      const option = document.createElement("option");
      option.value = name;
      option.textContent = `#${name}`;
      tags.append(option);
    });
  const compareAscending = (a, b) => {
    const aDate = Number.isFinite(new Date(a.date).getTime()) ? new Date(a.date).getTime() : 0;
    const bDate = Number.isFinite(new Date(b.date).getTime()) ? new Date(b.date).getTime() : 0;
    const aOrder = Number.isFinite(Number(a.recordOrder)) ? Number(a.recordOrder) : Number.MAX_SAFE_INTEGER;
    const bOrder = Number.isFinite(Number(b.recordOrder)) ? Number(b.recordOrder) : Number.MAX_SAFE_INTEGER;
    return aDate - bDate || aOrder - bOrder || String(a.url).localeCompare(String(b.url));
  };
  const sequenceLabel = (value) => String(value).padStart(2, "0");
  function updateSort() {
    const latest = sort === "latest";
    sortToggle.textContent = latest ? "최신순 ↓" : "오래된순 ↑";
    sortToggle.setAttribute(
      "aria-label",
      latest ? "현재 최신순, 오래된순으로 전환" : "현재 오래된순, 최신순으로 전환",
    );
  }
  function updateCategoryUI(category) {
    const categoryChanged = category !== displayedCategory;
    categories.value = category;
    listTitle.textContent = category ? `${category} 기록` : "전체 기록";
    let activeLink;
    categoryLinks.forEach((link) => {
      if ((link.dataset.categoryName || "") === category) {
        link.setAttribute("aria-current", "page");
        activeLink = link;
      }
      else link.removeAttribute("aria-current");
    });
    if (categoryChanged && activeLink?.closest(".category-shortcuts")) {
      requestAnimationFrame(() => activeLink.scrollIntoView({ block: "nearest", inline: "center" }));
    }
    displayedCategory = category;
  }
  function readURL() {
    const params = new URLSearchParams(location.search);
    search.value = params.get("q") || "";
    const selectedTag = params.get("tag") || "";
    if (selectedTag && !$$('option', tags).some((option) => option.value === selectedTag)) {
      const option = document.createElement("option");
      option.value = selectedTag;
      option.textContent = `#${selectedTag}`;
      tags.append(option);
    }
    tags.value = selectedTag;
    const requestedCategory = fixedCategory || params.get("category") || "";
    const validCategory = !requestedCategory || categorySlugs.has(requestedCategory);
    updateCategoryUI(validCategory ? requestedCategory : "");
    sort = params.get("sort") === "oldest" ? "oldest" : "latest";
    updateSort();
    return !validCategory;
  }
  function applyCommonParams(url) {
    const q = search.value.trim();
    q ? url.searchParams.set("q", q) : url.searchParams.delete("q");
    tags.value ? url.searchParams.set("tag", tags.value) : url.searchParams.delete("tag");
    sort === "oldest" ? url.searchParams.set("sort", "oldest") : url.searchParams.delete("sort");
  }
  function syncURL(push) {
    const url = new URL(location.href);
    applyCommonParams(url);
    if (!fixedCategory && categories.value) url.searchParams.set("category", categories.value);
    else url.searchParams.delete("category");
    history[push ? "pushState" : "replaceState"](null, "", url);
  }
  function navigateCategory(category, href) {
    const slug = categorySlugs.get(category);
    const url = new URL(href || (slug ? `/categories/${slug}/` : "/archive/"), location.origin);
    url.searchParams.delete("category");
    applyCommonParams(url);
    location.assign(`${url.pathname}${url.search}${url.hash}`);
  }
  const create = (tag, className, text) => { const element = document.createElement(tag); if (className) element.className = className; if (text !== undefined) element.textContent = text; return element; };
  function draw(sync = true, push = false) {
    const q = search.value.trim().toLocaleLowerCase("ko");
    const tag = tags.value;
    const category = categories.value;
    const categoryPosts = posts.filter((post) => !category || post.categories.includes(category));
    const chronological = categoryPosts
      .filter((post) =>
        (!tag || post.tags.includes(tag)) &&
        (!q || [post.title, post.description, post.text, ...post.tags, ...post.categories]
          .join(" ")
          .toLocaleLowerCase("ko")
          .includes(q)),
      )
      .sort(compareAscending);
    const sequenceByUrl = new Map(
      chronological.map((post, index) => [post.url, index + 1]),
    );
    const found = sort === "latest" ? [...chronological].reverse() : chronological;
    if (sync) syncURL(push);
    updateSort();
    updateCategoryUI(category);
    results.replaceChildren();
    count.textContent = `${found.length}개의 기록`;
    reset.hidden = !q && !tag && !category && sort === "latest";
    if (!found.length) {
      const empty = create("div", "empty-state");
      const hasRefinement = Boolean(q || tag || (!category && posts.length));
      empty.append(
        create("span", "", "◇"),
        create("h2", "", hasRefinement || categoryPosts.length
          ? "조건에 맞는 기록이 없습니다."
          : "아직 공개된 기록이 없습니다."),
      );
      results.append(empty);
      return;
    }
    found.forEach((post) => {
      const card = create("article", "post-card"); card.dataset.recordOrder = post.recordOrder;
      const time = create("time", "", post.date); time.dateTime = post.date;
      const copy = create("div", "post-row-copy"); const heading = create("h3"); const titleLink = create("a", "", post.title); titleLink.href = post.url; heading.append(titleLink);
      const sequenceText = sequenceLabel(sequenceByUrl.get(post.url));
      const meta = create("div", "post-meta"); const sequence = create("span", "result-sequence", sequenceText); sequence.setAttribute("aria-label", `목록 순번 ${sequenceText}`); meta.append(sequence, create("span", "", `${post.readingTime}분 읽기`)); post.tags.slice(0, 3).forEach((name) => { const link = create("a", "", `#${name}`); link.href = `/archive/?tag=${encodeURIComponent(name)}`; meta.append(link); }); copy.append(heading, meta);
      const categoryLinks = create("div", "category-links"); post.categoryLinks.forEach((item) => { const link = create("a", "", item.name); link.href = `/categories/${item.slug}/`; categoryLinks.append(link); });
      const arrow = create("a", "post-row-arrow", "→"); arrow.href = post.url; arrow.setAttribute("aria-label", `${post.title} 읽기`); card.append(time, copy, categoryLinks, arrow); results.append(card);
    });
  }
  if (readURL()) syncURL(false);
  draw(false);
  form.addEventListener("submit", (event) => { event.preventDefault(); draw(true, true); });
  search.addEventListener("input", () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => draw(true), 120); });
  tags.addEventListener("change", () => draw(true, true));
  categories.addEventListener("change", () => {
    if (fixedCategory) navigateCategory(categories.value);
    else draw(true, true);
  });
  categoryLinks.forEach((link) => link.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const category = link.dataset.categoryName || "";
    if (fixedCategory) navigateCategory(category, link.href);
    else {
      categories.value = category;
      draw(true, true);
    }
  }));
  sortToggle.addEventListener("click", () => { sort = sort === "latest" ? "oldest" : "latest"; draw(true, true); });
  reset.addEventListener("click", () => {
    if (fixedCategory) {
      location.assign("/archive/");
      return;
    }
    search.value = "";
    tags.value = "";
    categories.value = "";
    sort = "latest";
    draw(true, true);
    search.focus();
  });
  addEventListener("popstate", () => {
    if (readURL()) syncURL(false);
    draw(false);
  });
}
