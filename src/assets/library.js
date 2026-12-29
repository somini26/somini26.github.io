import { group, today, seriesOf } from "./relations.js";
const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)];
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
const pad = (n) => String(n).padStart(2, "0");
const { room } = document.body.dataset;
const params = new URLSearchParams(location.search);
function mini(el, n = 5, current = -1) {
  const seed = +el.dataset.seed;
  const points = Array.from({ length: n }, (_, i) => [
    15 + (i * 170) / Math.max(1, n - 1),
    75 - (i * 47) / n + Math.sin(i * 7.8 + seed) * 17,
  ]);
  el.innerHTML = `<svg viewBox="0 0 200 108" aria-hidden="true"><polyline points="${points.join(" ")}"/>${points.map(([x, y], i) => `<path transform="translate(${x} ${y}) scale(${i == current ? 1.65 : i % 4 == 0 ? 1 : 0.54})" d="M0 -10 Q1 -1 9 0 Q1 1 0 10 Q-1 1 -9 0 Q-1 -1 0 -10"/>`).join("")}</svg>`;
}
all(".mini").forEach((el) => mini(el));
if (room === "home") import("./space.js").then((m) => m.space());
else if (room !== "lost")
  fetch("/search.json")
    .then((r) => r.json())
    .then((posts) => {
      posts.forEach((p) => {
        p.id = p.recordOrder;
        p.slug = p.categoryLinks[0].slug;
        p.series = seriesOf(p);
      });
      const years = [...new Set(posts.map((p) => p.date.slice(0, 4)))]
        .sort()
        .reverse();
      if (room === "about") calendar(posts, years);
      if (room === "archive") archive(posts, years);
      if (room === "categories") return scope(posts, years);
      if (room === "reading") {
        const p = posts.find((p) => p.url === location.pathname);
        if (!p) return;
        const related = posts
          .filter((x) => (p.series ? x.series === p.series : x.slug === p.slug))
          .sort((a, b) => (a.sequence ?? a.id) - (b.sequence ?? b.id));
        if (p.series) {
          $("#series").textContent = $(".map b").textContent =
            `${p.series} 시리즈 ${related.indexOf(p) + 1} / ${related.length}　`;
          mini($(".map .mini"), related.length, related.indexOf(p));
        }
        if (document.referrer.startsWith(location.origin + "/")) {
          const u = new URL(document.referrer);
          if (
            /^\/(categories|archive)\//.test(u.pathname) ||
            u.pathname === "/"
          ) {
            const link = $(".article-back");
            link.href = u;
            link.textContent = u.pathname.startsWith("/categories")
              ? "← 별자리로 돌아가기"
              : u.pathname === "/"
                ? "← 홈으로 돌아가기"
                : "← 전체 기록";
            link.onclick = (e) => {
              if (
                !e.metaKey &&
                !e.ctrlKey &&
                !e.shiftKey &&
                history.length > 1
              ) {
                e.preventDefault();
                history.back();
              }
            };
          }
        }
      }
    })
    .catch(() => {
      if ($("#records"))
        $("#records").insertAdjacentHTML(
          "beforebegin",
          "<p>기록 데이터를 불러오지 못했습니다. 아래 목록에서 글을 읽을 수 있습니다.</p>",
        );
    });

function calendar(posts, years) {
  const select = $("#year"),
    date = today();
  const counts = new Map();
  for (const p of posts) counts.set(p.date, (counts.get(p.date) || 0) + 1);
  for (const year of new Set([date.slice(0, 4), ...years]))
    select.add(new Option(year, year));
  select.onchange = () => {
    const year = +select.value,
      first = Date.UTC(year, 0, 1),
      offset = (new Date(first).getUTCDay() + 6) % 7;
    const grid = $("#calendar");
    $("#day").textContent = "";
    grid.style.setProperty(
      "--weeks",
      Math.ceil(((Date.UTC(year + 1, 0, 1) - first) / 86400000 + offset) / 7),
    );
    grid.replaceChildren();
    for (let i = 0; i < 7; i++)
      grid.insertAdjacentHTML(
        "beforeend",
        `<b style="grid-area:${i + 2}/1">${"월화수목금토일"[i]}</b>`,
      );
    for (let i = 0; first + i * 86400000 < Date.UTC(year + 1, 0, 1); i++) {
      const day = new Date(first + i * 86400000).toISOString().slice(0, 10),
        n = counts.get(day) || 0;
      const col = 2 + Math.floor((offset + i) / 7);
      if (day.endsWith("-01"))
        grid.insertAdjacentHTML(
          "beforeend",
          `<b style="grid-area:1/${col}">${+day.slice(5, 7)}월</b>`,
        );
      const a = document.createElement("a");
      a.style.gridArea = `${2 + ((offset + i) % 7)}/${col}`;
      a.href = "/archive/?date=" + day;
      a.title = `${day} · ${n}개`;
      a.ariaLabel = a.title;
      a.style.setProperty(
        "--power",
        Math.min(100, 22 + 35 * Math.sqrt(n)) + "%",
      );
      a.onfocus = a.onpointerenter = () => ($("#day").textContent = a.title);
      a.onpointerdown = (e) => {
        if (e.pointerType === "touch") $("#day").textContent = a.title;
      };
      grid.append(a);
    }
  };
  select.onchange();
}
function rows(list, timeline = false) {
  let last = "",
    html = "";
  for (const p of list) {
    const month = p.date.slice(0, 7);
    if (timeline && month !== last) {
      html += `${last ? "</div></section>" : ""}<section class="month"><h2>${month.replace("-", ". ")}</h2><div>`;
      last = month;
    }
    html += `<a class="row post-card" data-record-order="${p.id}" href="${p.url}" data-id="${p.id}">
   <b class="result-sequence">${pad(p.number)}</b><time>${p.date}</time><h3>${esc(p.title)}</h3>
   <small>${p.tags
     .slice(0, 3)
     .map((t) => `<span>#${esc(t)}</span>`)
     .join("")}${timeline ? "　◷ " + p.readingTime + "분 읽기" : ""}</small>
   <span>◈　${esc(p.categories.join(", "))}</span><i>→</i></a>`;
  }
  $("#records").innerHTML = html
    ? html + (last ? "</div></section>" : "")
    : "<p>조건에 맞는 기록이 없습니다.</p>";
}
function numbered(list) {
  return list
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        b.id - a.id ||
        b.url.localeCompare(a.url),
    )
    .map((p, i) => ({ ...p, number: list.length - i }));
}
function archive(posts, years) {
  const form = $("#refine"),
    f = form.elements;
  for (const t of [...new Set(posts.flatMap((p) => p.tags))].sort())
    f.tag.add(new Option("#" + t, t));
  for (const y of years) f.year.add(new Option(y, y));
  for (let i = 1; i <= 12; i++) f.month.add(new Option(i + "월", pad(i)));
  function draw() {
    const q = new URLSearchParams(location.search);
    for (const el of f)
      if (el.name) {
        const value = q.get(el.name) || "";
        el.value =
          el.name === "category"
            ? [...el.options].find((c) => c.dataset.slug === value)?.value ||
              value
            : value;
        if (el.selectedIndex === -1) {
          if (el.name === "tag" && value)
            el.add(new Option("#" + value, value, true, true));
          else el.selectedIndex = 0;
        }
      }
    let list = numbered(
      posts.filter(
        (p) =>
          (!q.get("date") || p.date === q.get("date")) &&
          p.date.startsWith(f.year.value) &&
          (!f.month.value || p.date.slice(5, 7) === f.month.value) &&
          (!f.tag.value || p.tags.includes(f.tag.value)) &&
          (!f.category.value || p.categories.includes(f.category.value)) &&
          [p.title, p.text, p.description, ...p.tags, ...p.categories]
            .join(" ")
            .toLowerCase()
            .includes(f.q.value.trim().toLowerCase()),
      ),
    );
    const oldest = f.sort.value === "oldest";
    if (oldest) list.reverse();
    $("#sort-toggle").textContent = oldest ? "↑↓ 오래된순" : "↑↓ 최신순";
    $("#sort-toggle").ariaLabel = oldest
      ? "현재 오래된순, 최신순으로 전환"
      : "현재 최신순, 오래된순으로 전환";
    for (const a of all(".category-shortcuts a")) {
      const active = a.dataset.name === f.category.value;
      if (active) {
        a.setAttribute("aria-current", "page");
        a.parentNode.scrollLeft = a.offsetLeft - a.parentNode.offsetLeft;
      } else a.removeAttribute("aria-current");
      const next = new URLSearchParams(q);
      if (a.dataset.name) next.set("category", a.dataset.name);
      else next.delete("category");
      next.delete("page");
      a.href = "/archive/" + (next.size ? "?" + next : "");
      a.onclick = (e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        f.category.value = a.dataset.name;
        update();
      };
    }
    const max = Math.max(1, Math.ceil(list.length / 6)),
      page = Math.min(max, Math.max(1, parseInt(q.get("page")) || 1));
    $("#count").innerHTML =
      '<span id="archive-list-title"></span> · <span id="result-count"></span>';
    $("#archive-list-title").textContent =
      (q.get("date") || f.category.value || "전체") + " 기록";
    $("#result-count").textContent = list.length + "개의 기록";
    rows(list.slice(6 * page - 6, 6 * page), true);
    $("#pages").replaceChildren();
    if (max > 1)
      for (const n of [
        "‹",
        ...Array.from({ length: max }, (_, i) => i + 1),
        "›",
      ]) {
        const a = document.createElement("button");
        a.textContent = n;
        if (n === page) a.setAttribute("aria-current", "page");
        const next = n === "‹" ? page - 1 : n === "›" ? page + 1 : n;
        a.disabled = next < 1 || next > max;
        a.onclick = () => {
          update(next);
          scrollTo(0, 0);
        };
        $("#pages").append(a);
      }
  }
  function update(page = 1, replace = false) {
    const q = new URLSearchParams(location.search);
    for (const [name, value] of new FormData(form))
      value ? q.set(name, value) : q.delete(name);
    if (page > 1) q.set("page", page);
    else q.delete("page");
    history[replace ? "replaceState" : "pushState"](
      {},
      "",
      location.pathname + (q.size ? "?" + q : ""),
    );
    draw();
  }
  $("#sort-toggle").onclick = () => {
    f.sort.value = f.sort.value === "oldest" ? "" : "oldest";
    update();
  };
  form.onchange = (e) => {
    if (e.target !== f.q) update();
  };
  f.q.oninput = () => update(1, true);
  form.onsubmit = (e) => {
    e.preventDefault();
    update();
  };
  form.onreset = (e) => {
    e.preventDefault();
    history.pushState({}, "", location.pathname);
    draw();
  };
  addEventListener("popstate", draw);
  draw();
}

async function scope(posts, years) {
  const slug = location.pathname.split("/")[2],
    year = $("#year"),
    preview = $("#preview");
  const main = $(".filters [aria-current]");
  main.parentNode.scrollLeft =
    main.offsetLeft - main.parentNode.offsetLeft - 12;
  const name = slug ? main.textContent.replace(/\d+\s*$/, "").trim() : "전체";
  year.add(new Option("전체 기간", ""));
  for (const y of years) year.add(new Option(y, y));
  if (years.includes(params.get("year"))) year.value = params.get("year");
  const subset = posts.filter(
    (p) => !slug || p.categoryLinks.some((c) => c.slug === slug),
  );
  const { space } = await import("./space.js");
  const globe = space(select);
  let list,
    selected,
    timer,
    index = 0,
    saved,
    playing = false;
  function load(id, instant = true) {
    list = numbered(subset.filter((p) => p.date.startsWith(year.value)));
    rows(list);
    if (!list.length)
      $("#records").innerHTML =
        "<p class='empty-state'>아직 공개된 기록이 없습니다.</p>";
    const indexed = new Map(list.map((p) => [p.id, p]));
    for (const a of all(".row")) {
      const p = indexed.get(+a.dataset.id);
      const pin = document.createElement("button");
      pin.className = "locate";
      pin.textContent = "✧";
      pin.ariaLabel = p.title + " 별 찾기";
      pin.onclick = () => {
        select(p);
        document.querySelector(".scope").scrollIntoView({ block: "center" });
      };
      a.after(pin);
    }
    $("#count").textContent = `${name} · ${list.length}개의 기록`;
    $("#play").disabled = !list.length;
    globe.set(group(list));
    select(
      list.find((p) => p.id === +id),
      instant,
    );
    for (const a of all(".filters a"))
      a.setAttribute(
        "href",
        a.pathname + (year.value ? "?year=" + year.value : ""),
      );
  }
  function select(p, initial = false) {
    if (playing && p) {
      // A deliberate selection supersedes the pre-playback selection.
      stopPlayback();
      load(p.id, false);
      return;
    }
    selected = p;
    const url = new URL(location.href);
    if (!playing) {
      for (const [k, v] of [
        ["year", year.value],
        ["star", p?.id],
      ])
        v ? url.searchParams.set(k, v) : url.searchParams.delete(k);
      history.replaceState(history.state, "", url);
    }
    globe.focus(p, initial);
    all(".row").forEach((a) =>
      a.classList.toggle("selected", a.dataset.id == p?.id),
    );
    preview.scrollTop = 0;
    preview.classList.remove("folded");
    preview.classList.toggle("chosen", !!p);
    preview.innerHTML = "<h2>선택한 기록</h2>";
    if (!p) {
      preview.insertAdjacentText(
        "beforeend",
        list.length
          ? "별을 선택하면 기록을 미리 볼 수 있습니다."
          : "아직 공개된 기록이 없습니다.",
      );
      return;
    }
    const related = posts
      .filter((x) =>
        p.series
          ? x.series === p.series
          : x.slug === p.slug && x.tags.some((t) => p.tags.includes(t)),
      )
      .sort((a, b) => (a.sequence ?? a.id) - (b.sequence ?? b.id));
    preview.innerHTML += `<button id="fold" aria-label="미리보기 접기" aria-expanded="true">⌄</button><button id="clear" aria-label="선택 해제">×</button><h3>${esc(p.title)}</h3>
  <small>${p.date}　│　${esc(p.categories.join(", "))} · ${p.readingTime}분 읽기</small>
  <div class="tags">${p.tags.map((t) => `<span>#${esc(t)}</span>`).join("")}</div>
  ${p.series ? `<div class="series">${esc(p.series)} 시리즈 ${related.findIndex((x) => x.id === p.id) + 1} / ${related.length}<div>${related.map((x) => `<a href="${x.url}" title="${esc(x.title)}" class="${x.id === p.id ? "lit" : ""}"></a>`).join("")}</div></div>` : ""}
  <p>${esc(p.description)}</p><a class="read" href="${p.url}">글 읽기 →</a>
  ${
    related.length > 1
      ? `<details><summary>관련 기록</summary>${related
          .filter((x) => x.id !== p.id)
          .map((x) => `<a class="fallback" href="${x.url}">${esc(x.title)}</a>`)
          .join("")}</details>`
      : ""
  }`;
    $("#fold").onclick = () => {
      const folded = preview.classList.toggle("folded");
      $("#fold").ariaExpanded = String(!folded);
      $("#fold").ariaLabel = folded ? "미리보기 펼치기" : "미리보기 접기";
      $("#fold").textContent = folded ? "⌃" : "⌄";
    };
    $("#clear").onclick = () => select();
  }
  year.onchange = () => {
    globe.save();
    history.pushState({ camera: globe.snapshot() }, "", location.href);
    load();
  };
  addEventListener("popstate", () => {
    const q = new URLSearchParams(location.search);
    if (playing) stopPlayback();
    year.value = q.get("year") || "";
    if (history.state?.camera) globe.restore(history.state.camera);
    load(q.get("star"));
  });
  load(params.get("star"));
  const play = $("#play"),
    stamp = $("#stamp");
  function stopPlayback() {
    clearInterval(timer);
    timer = null;
    index = 0;
    playing = false;
    $("#restart").hidden = $("#stop").hidden = true;
    year.disabled = false;
    play.textContent = "▷　성장 과정 재생";
    stamp.textContent = "";
  }
  function finish() {
    stopPlayback();
    load(saved.id);
    globe.restore(saved.view);
    globe.save();
  }
  function tick() {
    if (index >= list.length) {
      finish();
      return;
    }
    index = Math.min(list.length, index + Math.ceil(list.length / 65));
    const visible = list.slice(-index);
    stamp.textContent = visible[0].date;
    $("#count").textContent = name + " · " + visible.length + "개의 기록";
    rows(visible);
    globe.set(
      group(visible, index === list.length ? today() : visible[0].date),
      true,
    );
  }
  play.onclick = () => {
    if (timer) {
      clearInterval(timer);
      timer = null;
      play.textContent = "▷　재개";
      return;
    }
    if (!playing) {
      saved = { id: selected?.id, view: globe.snapshot() };
      playing = true;
      select();
      year.disabled = true;
      globe.restore({ ...saved.view, opened: [] });
    }
    $("#restart").hidden = $("#stop").hidden = false;
    play.textContent = "Ⅱ　일시정지";
    timer = setInterval(tick, 650);
    tick();
  };
  $("#restart").onclick = () => {
    clearInterval(timer);
    timer = null;
    index = 0;
    globe.set([]);
    play.click();
  };
  $("#stop").onclick = finish;
  addEventListener("pagehide", () => {
    if (playing) finish();
  });
}
