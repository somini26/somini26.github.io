import { solar, flight } from "./solar.js";
import { sphere } from "./sphere.js";
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export function space(select) {
  const box = document.querySelector(".scene"),
    canvas = box.querySelector("canvas"),
    ctx = canvas.getContext("2d");
  if (!ctx) return;
  const motion = matchMedia("(prefers-reduced-motion:reduce)");
  let reduced = motion.matches;
  const initial = {
    yaw: 0,
    pitch: select ? 0 : 0.255,
    zoom: 1,
    auto: !reduced,
    time: 0,
    opened: [],
  };
  let state = { ...initial, ...history.state?.camera },
    w,
    h,
    dx = 0,
    dy = 0,
    frame,
    last = 0,
    visible = true,
    drag = false,
    start,
    pinch,
    target,
    released = 0,
    dirty = true;
  let focusing = false, bounded = false, direction = 1;
  const optIn = document.createElement("button");
  optIn.className = "motion-choice";
  optIn.type = "button";
  box.after(optIn);
  function toggleMotion() {
    state.auto = !state.auto;
    state.paused = !state.auto;
    if (reduced) {
      try {
        localStorage.setItem("somani-motion", state.auto ? "on" : "off");
      } catch {}
    }
    update();
    save();
  }
  optIn.onclick = toggleMotion;
  // Old snapshots could persist an OS preference as a manual pause.
  const syncMotion = () => {
    reduced = motion.matches;
    initial.auto = !reduced;
    state.auto = !reduced && !state.paused;
    try {
      if (reduced) state.auto = localStorage.getItem("somani-motion") === "on";
      else localStorage.removeItem("somani-motion");
    } catch {}
    dx = dy = 0;
    update();
  };
  if (new URLSearchParams(location.search).get("motion") === "on") {
    state.paused = false;
    try { localStorage.setItem("somani-motion", "on"); } catch {}
  }
  syncMotion();
  motion.addEventListener("change", syncMotion);
  const scene = select ? sphere(box, select) : solar(box);
  const pointers = new Map();
  const current = () => structuredClone(state);
  function save() {
    history.replaceState({ ...history.state, camera: current() }, "");
  }
  function update() {
    optIn.hidden = focusing || (!reduced && state.auto);
    optIn.textContent = state.auto ? "회전 멈추기" : "자동 회전 켜기";
    box.dataset.rotating = String(state.auto && !focusing);
    dirty = true;
  }
  function pause() {
    state.auto = false;
    target = null;
    dx = dy = 0;
    update();
  }
  function turn(x, y) {
    state.yaw += x;
    const range = select ? [-1.571, 1.571] : [0.07, 1.25];
    state.pitch = clamp(state.pitch + y, ...range);
    dirty = true;
  }
  function zoom(k) {
    state.zoom = clamp(state.zoom * k, 0.6, select ? 3 : 2.1);
    dirty = true;
  }
  function reset() {
    pause();
    state = { ...initial };
    focusing = false;
    update();
    scene.reset?.();
  }
  box.addEventListener(
    "wheel",
    (e) => {
      if (!e.ctrlKey) {
        e.preventDefault();
        zoom(Math.exp(-e.deltaY * 0.001));
      }
    },
    { passive: false },
  );
  function distance() {
    const [a, b] = pointers.values();
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  }
  box.ondragstart = (e) => e.preventDefault();
  box.addEventListener(
    "click",
    (e) => {
      if (drag && e.detail) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  box.onpointerdown = (e) => {
    if (e.button) return;
    e.target.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, e);
    dx = dy = 0;
    target = null;
    if (pointers.size === 1) {
      start = e;
      drag = false;
    } else {
      drag = true;
      pinch = distance();
      for (const id of pointers.keys()) box.setPointerCapture(id);
    }
  };
  function local(e) {
    const r = box.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }
  box.onpointermove = (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) {
      if (!e.target.closest("a")) scene.hover?.(...local(e));
      dirty = true;
      return;
    }
    pointers.set(e.pointerId, e);
    if (pointers.size > 1) {
      const d = distance();
      zoom(d / Math.max(1, pinch));
      pinch = d;
      return;
    }
    if (
      !drag &&
      Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) < 6
    )
      return;
    if (!drag) box.setPointerCapture(e.pointerId);
    drag = true;
    const k = select ? 3 / Math.min(w, h) : 5 / w;
    dx = (e.clientX - prev.clientX) * k;
    dy = (e.clientY - prev.clientY) * (select ? k : 0.003);
    turn(dx, dy);
  };
  box.onpointerup = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    released = performance.now();
    if (!drag && !start.target.closest("a,button"))
      scene.click?.(...local(e), e);
    if (reduced || e.timeStamp - (scene.moveTime || e.timeStamp) > 100)
      dx = dy = 0;
  };
  box.addEventListener("pointermove", (e) => (scene.moveTime = e.timeStamp));
  box.onlostpointercapture = box.onpointercancel = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    dx = dy = 0;
    drag = true;
  };
  box.onpointerleave = () => scene.hover?.(-500, -500);
  box.onkeydown = (e) => {
    const { key } = e;
    if (key.startsWith("Arrow"))
      turn(
        { ArrowRight: 0.13, ArrowLeft: -0.13 }[key] || 0,
        { ArrowDown: 0.08, ArrowUp: -0.08 }[key] || 0,
      );
    else if ("+-=".includes(key)) zoom(key === "-" ? 0.88 : 1.14);
    else if (key === "0") reset();
    else if (key === " " && e.target === box && !e.repeat) {
      toggleMotion();
    } else if (key === "Enter" && e.target === box)
      box.querySelector("button:not([hidden]),a")?.click();
    else return;
    e.preventDefault();
  };
  if (select)
    addEventListener("keydown", (e) => {
      if (e.key === "Escape") select();
    });
  function size() {
    w = box.clientWidth;
    h = box.clientHeight;
    const dpr = Math.min(devicePixelRatio, 1.6);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    dirty = true;
  }
  new ResizeObserver(size).observe(box);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    run();
  }).observe(box);
  function run() {
    cancelAnimationFrame(frame);
    if (visible && !document.hidden) frame = requestAnimationFrame(draw);
  }
  let cost = 0;
  function draw(now) {
    const dt = Math.min(150, now - last);
    if (dt < (cost > 18 ? 40 : 28) && !dirty) return run();
    last = now;
    if (target) {
      const f = Math.min(1, (now - target.start) / 600),
        t = f * f * (3 - 2 * f);
      state.yaw = target.y + target.dy * t;
      state.pitch = target.p + target.dp * t;
      if (f === 1) target = null;
      dirty = true;
    } else if (!pointers.size) {
      if (now - released > 480) dx = dy = 0;
      if (Math.abs(dx) + Math.abs(dy) > 0.0002) {
        const k = Math.exp(-dt / 94);
        turn(dx * (1 - k) * 5, dy * (1 - k) * 5);
        dx *= k;
        dy *= k;
      }
      if (state.auto && !focusing) {
        state.time += dt;
        if (bounded) {
          // Keep the overview and small constellations on the near hemisphere.
          if (state.yaw > 0.52) direction = -1;
          if (state.yaw < -0.52) direction = 1;
          state.yaw += direction * dt * 0.000065;
        } else state.yaw += dt * (select ? 0.000083 : 0.000035);
        dirty = true;
      }
    }
    if (dirty || scene.active?.()) {
      const before = performance.now();
      ctx.clearRect(0, 0, w, h);
      scene.paint(
        ctx,
        w,
        h,
        state,
        document.documentElement.dataset.theme === "light",
        now,
        reduced,
      );
      cost = 0.9 * cost + 0.1 * (performance.now() - before);
      dirty = false;
    }
    run();
  }
  new MutationObserver(() => (dirty = true)).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  function releasePointers() {
    pointers.clear();
    dx = dy = 0;
    drag = false;
  }
  window.addEventListener("blur", releasePointers);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) releasePointers();
    run();
  });
  addEventListener("pageswap", save);
  // Persist only after an interaction. Camera frames never append history entries.
  let saveTimer;
  function afterMotion() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 660);
  }
  box.addEventListener("keydown", afterMotion);

  box.addEventListener("click", afterMotion);
  box.addEventListener("pointerup", () => setTimeout(save, 520));
  box.addEventListener("wheel", () => requestAnimationFrame(save), {
    passive: true,
  });
  addEventListener("pagehide", () => {
    clearTimeout(saveTimer);
    cancelAnimationFrame(frame);
    save();
  });
  addEventListener("pageshow", () => {
    box.classList.remove("approach");
    run();
  });
  document.addEventListener(
    "click",
    (e) => {
      if (e.target.closest("a")) save();
    },
    true,
  );
  canvas.addEventListener("contextrestored", () => {
    box.classList.add("ready");
    size();
  });
  canvas.addEventListener("contextlost", () => box.classList.remove("ready"));
  size();
  update();
  box.classList.add("ready");
  draw(performance.now());
  if (!select) {
    flight(motion, () => state.auto);
    return;
  }
  return {
    snapshot: current,
    save,
    restore: (s) => {
      state = s;
      target = null;
      update();
    },
    set(groups, grow) {
      const count = groups.reduce((sum, g) => sum + g.posts.length, 0);
      if (count <= 2 && !bounded && !history.state?.camera) {
        state.yaw = state.pitch = 0;
      }
      bounded = count <= 2 || !!groups[0]?.slug;
      scene.set(groups, grow && !reduced);
      dirty = true;
    },
    focus(p, instant) {
      const pos = scene.choose(p, state);
      dirty = true;
      focusing = !!pos;
      update();
      if (!pos) {
        target = null;
        return;
      }
      if (instant && history.state?.camera) return;
      dx = dy = 0;
      const angle = -pos.lon - state.yaw;
      target = {
        start: performance.now() - (instant || reduced ? 650 : 0),
        y: state.yaw,
        p: state.pitch,
        dy: Math.atan2(Math.sin(angle), Math.cos(angle)),
        dp: pos.lat - state.pitch,
      };
    },
  };
}
