const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

// A highlighted passage can outlive the drag. Restore the ship on release.
function showSelectionCursor() {
  document.documentElement.classList.toggle(
    "selecting-text",
    document.getSelection()?.type === "Range",
  );
}
function endSelectionDrag() {
  document.removeEventListener("selectionchange", showSelectionCursor);
  document.documentElement.classList.remove("selecting-text");
}
document.addEventListener("pointerdown", (event) => {
  if (event.pointerType !== "mouse" || event.button !== 0) return;
  if (event.target.closest(".scene, input, button, select, summary")) return;
  document.addEventListener("selectionchange", showSelectionCursor);
}, true);
for (const event of ["pointerup", "pointercancel", "blur", "pagehide"]) {
  window.addEventListener(event, endSelectionDrag);
}

const themeButtons = $$(".theme-toggle");
themeButtons.forEach((button) => (button.hidden = false));
function updateThemeControls() {
  const dark = document.documentElement.dataset.theme !== "light";
  themeButtons.forEach((button) => {
    button.setAttribute(
      "aria-label",
      dark ? "라이트 모드로 전환" : "다크 모드로 전환",
    );
    $(".theme-icon", button).textContent = dark ? "☼" : "☾";
    $(".theme-label", button).textContent = dark ? "Light" : "Dark";
  });
}
updateThemeControls();
themeButtons.forEach((button) =>
  button.addEventListener("click", () => {
    const next =
      document.documentElement.dataset.theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("somani-theme", next);
    } catch {}
    updateThemeControls();
  }),
);

document.addEventListener("keydown", (event) => {
  if (
    event.key !== "/" ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)
  )
    return;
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
    if (menu.open)
      requestAnimationFrame(() => $("a", menu)?.focus({ preventScroll: true }));
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !menu.open) return;
    menu.open = false;
    summary.focus({ preventScroll: true });
  });
  $$("a", menu).forEach((link) =>
    link.addEventListener("click", () => {
      menu.open = false;
    }),
  );
}
initMobileMenu();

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
        if (navigator.clipboard?.writeText)
          await navigator.clipboard.writeText(code.textContent);
        else {
          const area = document.createElement("textarea");
          area.value = code.textContent;
          area.style.position = "fixed";
          area.style.opacity = "0";
          document.body.append(area);
          area.select();
          if (!document.execCommand("copy")) throw new Error("copy failed");
          area.remove();
        }
        button.textContent = "복사 완료 ✓";
        button.setAttribute("aria-label", "복사 완료");
      } catch {
        button.textContent = "복사 실패";
      }
      setTimeout(() => {
        button.textContent = "코드 복사";
        button.setAttribute("aria-label", `${index + 1}번째 코드 복사`);
      }, 2000);
    });
    pre.prepend(button);
  });
  $$("table", content).forEach((table) => {
    const wrap = document.createElement("div");
    wrap.className = "table-scroll";
    wrap.tabIndex = 0;
    wrap.setAttribute("role", "region");
    wrap.setAttribute("aria-label", "표 · 가로 스크롤 가능");
    table.before(wrap);
    wrap.append(table);
  });
  const headings = $$("h2, h3", content);
  const navs = $$("[data-article-toc]");
  const tocDetails = $(".toc-panel");
  if (tocDetails && matchMedia("(max-width: 900px)").matches)
    tocDetails.removeAttribute("open");
  navs.forEach((nav) =>
    headings.forEach((heading) => {
      const link = document.createElement("a");
      link.href = `#${heading.id}`;
      link.textContent = heading.textContent;
      link.ariaLabel = heading.textContent;
      link.dataset.level = heading.tagName.slice(1);
      link.addEventListener("click", () => setCurrentHeading(heading));
      nav.append(link);
    }),
  );
  const setCurrentHeading = (heading) =>
    navs.forEach((nav) => {
      $$("a", nav).forEach((link) => link.removeAttribute("aria-current"));
      $$("a", nav)
        .find((link) => decodeURIComponent(link.hash) === `#${heading.id}`)
        ?.setAttribute("aria-current", "location");
    });
  if (headings.length && navs.length) {
    let tocFrame = 0;
    const updateCurrentHeading = () => {
      const header =
        Number.parseFloat(
          getComputedStyle(document.documentElement).getPropertyValue(
            "--header",
          ),
        ) || 0;
      // The document scroll padding and heading scroll margin are both applied at hash targets.
      const threshold = (header + 24) * 2 + 4;
      let current = headings[0];
      for (const heading of headings) {
        if (heading.getBoundingClientRect().top > threshold) break;
        current = heading;
      }
      setCurrentHeading(current);
      const active = navs[0].querySelector("[aria-current]");
      if (active)
        navs[0].scrollTop = active.offsetTop - navs[0].clientHeight / 2;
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
    const article = $("[data-article]");
    if (!article || !progress) return;
    const distance = article.offsetHeight - innerHeight;
    const value =
      distance > 0 ? ((scrollY - article.offsetTop) / distance) * 100 : 100;
    progress.style.width = `${Math.min(100, Math.max(0, value))}%`;
  };
  addEventListener("scroll", updateProgress, { passive: true });
  addEventListener("resize", updateProgress);
  updateProgress();
}
