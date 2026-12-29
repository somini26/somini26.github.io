const { PI, sin, cos, sqrt } = Math;
const textures = [],
  cache = [];
function loadTextures() {
  for (let i = 0; i < 8; i++) {
    const image = new Image();
    image.onload = () => {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 256;
      const ctx = c.getContext("2d");
      ctx.drawImage(image, 0, 0);
      textures[i] = ctx.getImageData(0, 0, 512, 256).data;
    };
    image.src = "/assets/world" + i + ".webp";
  }
}
export function halo(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + "00");
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}
// Orthographic ray/sphere intersections in local coordinates. Rotate longitude under a fixed light.
function ball(ctx, i, x, y, r, spin, light) {
  const size = i === 7 ? 24 : 128,
    tex = textures[i];
  if (!tex) {
    halo(ctx, x, y, r, "#c9acff");
    return;
  }
  let item = cache[i];
  const angle = Math.round(spin * 81);
  if (!item || item.angle !== angle) {
    const canvas = item?.canvas || document.createElement("canvas");
    canvas.width = canvas.height = size;
    const c = canvas.getContext("2d"),
      img = c.createImageData(size, size);
    for (let a = 0; a < size; a++)
      for (let b = 0; b < size; b++) {
        const u = ((a + 0.5) * 2) / size - 1,
          v = ((b + 0.5) * 2) / size - 1,
          z = sqrt(1 - u * u - v * v);
        if (!z) continue;
        const j = (b * size + a) * 4;
        const lon = (Math.floor(Math.atan2(u, z) * 81.49) + angle + 256) & 511;
        const lat = Math.floor(128 + Math.asin(v) * 81);
        const k = (lat * 512 + lon) * 4;
        const l =
          i === 6
            ? 1.12
            : 0.28 +
              Math.max(
                0,
                (i === 0 || i === 4 ? 0.61 : -0.58) * u - 0.74 * v + 0.31 * z,
              );
        for (let m = 0; m < 3; m++)
          img.data[j + m] =
            tex[k + m] * l + Math.pow(1 - z, 3) * 162 + (i === 6 ? 36 : 0);
        img.data[j + 3] = 255;
      }
    c.putImageData(img, 0, 0);
    cache[i] = item = { angle, canvas };
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(i === 5 ? -0.16 : -0.31);
  const rings = (start) => {
    for (let j = 0; j < 13; j++) {
      ctx.strokeStyle = "rgba(184,150,255," + (0.5 + 0.42 * sin(j * 1.7)) + ")";
      ctx.lineWidth = Math.max(0.65, r * 0.046);
      ctx.beginPath();
      ctx.ellipse(
        0,
        0,
        r * (1.34 + j * 0.058),
        r * (0.24 + j * 0.016),
        0,
        start,
        start + PI,
      );
      ctx.stroke();
    }
  };
  if (i === 3) rings(PI);
  if (i === 6) halo(ctx, 0, 0, 2.25 * r, light ? "#af67ff88" : "#bc76ff");
  ctx.shadowColor = i === 6 ? "#e1c4ff" : light ? "#37205388" : "#9c7df366";
  ctx.shadowBlur = r * 0.32;
  ctx.shadowOffsetY = i === 6 ? 0 : r * 0.13;
  ctx.drawImage(item.canvas, -r, -r, 2 * r, 2 * r);
  ctx.shadowBlur = 0;
  if (i === 3) rings(0);
  ctx.restore();
}
function ship(c, x, y, k, bank) {
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  c.rotate(bank);
  const jet = c.createLinearGradient(-200, 0, -20, 0);
  jet.addColorStop(0, "transparent");
  jet.addColorStop(0.78, "#ae54f7");
  jet.addColorStop(1, "#ffffff");
  c.shadowBlur = 13;
  c.shadowColor = "#a460ff";
  for (const j of [-4, 4]) {
    c.fillStyle = jet;
    c.beginPath();
    c.moveTo(-224, j * 0.35);
    c.lineTo(-21, j - 3);
    c.lineTo(-21, j + 3);
    c.fill();
  }
  const points = [
    [42, 0, 0],
    [-28, 0, 8],
    [-37, -30, 0],
    [-37, 30, 0],
    [-21, -6, 2],
    [-21, 6, 2],
    [-24, 0, -7],
    [13, 0, 7],
    [-6, 0, 11],
  ];
  const projected = points.map(([a, b, d]) => [
    a,
    b * cos(0.96 + bank) - d * sin(0.96 + bank),
  ]);
  c.shadowBlur = 0;
  for (const [color, ...face] of [
    ["#645779", 0, 2, 6],
    ["#28203c", 0, 6, 3],
    ["#d8cef4", 0, 2, 4],
    ["#544973", 4, 1, 0],
    ["#ebeaff", 1, 5, 0],
    ["#9c95b1", 0, 5, 3],
    ["#fafaff", 4, 1, 8, 7],
    ["#32244a", 7, 8, 5],
    ["#b6b3da", 7, 5, 0],
    ["#ffffff", 5, 3, 0],
  ]) {
    c.beginPath();
    for (const j of face) c.lineTo(...projected[j]);
    c.closePath();
    c.fillStyle = color;
    c.fill();
    c.strokeStyle = "#251c47";
    c.lineWidth = 0.6;
    c.stroke();
  }
  // Canopy, engine nacelles and structural ribs follow the bank of the hull.
  for (const side of [-1, 1]) {
    const y = side * 6;
    const shade = c.createLinearGradient(0, y - 4, 0, y + 4);
    shade.addColorStop(0, "#342945");
    shade.addColorStop(0.32, "#f7f1ff");
    shade.addColorStop(0.56, "#827797");
    shade.addColorStop(1, "#251c38");
    c.fillStyle = shade;
    c.fillRect(-34, y - 3.5, 23, 7);
    for (let j = 0; j < 3; j++) c.fillRect(-32 + 4 * j, y - 4, 2, 8);
    halo(c, -34, y, 9, "#bd68ff");
    halo(c, -34, y, 4, "#ffffff");
  }
  c.beginPath();
  c.ellipse(8, -7, 11, 4, 0.23, 0, 2 * PI);
  c.fillStyle = "#2a2047";
  c.fill();
  c.strokeStyle = "#e8dcff";
  c.stroke();
  c.fillStyle = "#ab92ff";
  c.fillRect(4, -10, 7, 0.9);
  c.restore();
}
export function solar(box) {
  loadTextures();
  const labels = [...box.querySelectorAll("a")];
  const coords = [
    [-362, -49, 23],
    [106, -30, 14],
    [324, 11, 25],
    [554, 70, 34],
    [-430, 150, 29],
    [294, 209, 31],
  ];
  let hover = -1,
    points = [],
    pending = 0;
  const phases = coords.map(() => 0);
  let previous = 0;
  labels.forEach((a, i) => {
    a.onfocus = a.onpointerenter = () => (hover = i);
    a.onblur = a.onpointerleave = () => (hover = -1);
    a.addEventListener("click", (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const origin = points[i].x + "px " + points[i].y + "px";
      box.style.transformOrigin = origin;
      document.documentElement.style.setProperty("--origin", origin);
      box.classList.add("approach");
    });
  });
  function find(x, y) {
    return points.findIndex((p) => Math.hypot(p.x - x, p.y - y) < p.r + 7);
  }
  return {
    active: () =>
      (textures.filter(Boolean).length < 8 && performance.now() < 4000) ||
      pending > 0,
    hover(x, y) {
      hover = find(x, y);
      box.style.cursor = hover >= 0 ? "pointer" : "";
      pending = 2;
    },
    click(x, y, e) {
      const a = labels[find(x, y)];
      if (a)
        e.ctrlKey || e.metaKey
          ? window.open(a.href, "_blank", "noopener")
          : a.click();
    },
    paint(c, w, h, s, light) {
      pending--;
      const mobile = w < 700,
        k = Math.min(w / 1585, h / 635) * s.zoom * (mobile ? 1.07 : 1);
      const centerX = w * 0.483,
        centerY = h * (mobile ? 0.495 : 0.43);
      const tilt = mobile ? Math.max(0.6, s.pitch) : s.pitch;
      const project = (r, a) => {
        const z = r * sin(a),
          scale = k / (1 - z / 2770);
        return {
          x: centerX + r * cos(a) * scale,
          y: centerY + z * sin(tilt) * scale,
          z,
          scale,
        };
      };
      for (let i = 0; i < 210; i++) {
        const x =
            ((sin(i * 8) * 0.5 + 0.5) * w + s.yaw * (13 + (i % 70)) + w * 100) %
            w,
          y = (cos(i * 3) * 0.5 + 0.5) * h;
        halo(c, x, y, i % 13 === 0 ? 3 : 1.3, light ? "#7963be" : "#ece7ff");
      }
      const items = [];
      points = coords.map(([x, y, r], i) => {
        const z = y / sin(0.255),
          radius = Math.hypot(x, z) / (1 + z / 2770);
        if (s.time < previous) phases[i] = 0;
        if (hover === i)
          phases[i] +=
            (s.time - previous) * (0.000008 + 0.000012 * (1 + i * 0.14));
        const angle =
          Math.atan2(z, x) +
          s.yaw +
          s.time * 0.000012 * (1 + i * 0.14) -
          phases[i];
        const p = project(radius, angle);
        p.r = Math.max(mobile ? 10 + i : 12, r * k ** 0.75);
        p.i = i;
        items.push(p);
        return { ...p, radius };
      });
      previous = s.time;
      for (const p of [
        ...points,
        { radius: 94 },
        { radius: 246 },
        { radius: 716 },
      ]) {
        c.beginPath();
        for (let j = 0; j <= 160; j++) {
          const v = project(p.radius, (j * PI) / 80);
          c.lineTo(v.x, v.y);
        }
        c.lineWidth = p.i === hover ? 2.5 : 0.98;
        c.strokeStyle = light ? "#7743c6ad" : "#b19ae891";
        c.stroke();
      }
      items.push({
        i: 6,
        x: centerX,
        y: centerY,
        z: 0,
        r: Math.max(17, k * 35),
      });
      for (let i = 0; i < 70; i++) {
        const a = (i < 35 ? 0.68 : 2.11) + 0.01 * (i % 35) + s.yaw * 0.42;
        const p = project(814 + sin(i * 117) * 50, a);
        items.push({
          ...p,
          i: 7,
          r: p.scale * (1.2 + 4 * Math.pow(cos(i * 2), 8)),
        });
      }
      const path = project(670, 1.65 - s.time * 0.000052 + s.yaw);
      items.push({ ...path, i: 8 });
      for (const p of items.sort((a, b) => a.z - b.z)) {
        if (p.i === 8)
          ship(
            c,
            p.x,
            p.y,
            Math.max(0.55, k),
            -0.26 * cos(1.65 - s.time * 0.000052 + s.yaw),
          );
        else
          ball(
            c,
            p.i,
            p.x,
            p.y,
            p.r,
            p.i === 7 ? 0 : s.time * 0.00019 * (p.i + 1),
            light,
          );
      }
      const used = [];
      for (const [i, p] of points.entries()) {
        const a = labels[i],
          width = a.offsetWidth,
          height = a.offsetHeight;
        const left = Math.max(
          6,
          Math.min(w - width - 6, p.x + (mobile ? 10 : 50)),
        );
        let top = Math.max(
          mobile ? 75 : 97,
          Math.min(h - height - (mobile ? 72 : 3), p.y - (mobile ? 47 : 84)),
        );
        const free = (t) =>
          !used.some(
            (b) =>
              left < b.right + 6 &&
              left + width + 6 > b.left &&
              t < b.bottom + 4 &&
              t + height + 4 > b.top,
          );
        const allowed = (t) =>
          free(t) &&
          ![...points, { x: centerX, y: centerY, r: k * 36 }].some(
            (b) =>
              b.x + b.r > left - 3 &&
              b.x - b.r < left + width + 3 &&
              b.y + b.r > t - 3 &&
              b.y - b.r < t + height + 3,
          );
        const base = top;
        for (let j = 1; !allowed(top) && j < 40; j++) {
          const t = base + (j % 2 ? -1 : 1) * Math.ceil(j / 2) * (height + 6);
          if (t > 72 && t < h - height - (mobile ? 72 : 4) && allowed(t))
            top = t;
        }
        if (!free(top))
          for (let t = 76; t < h - height; t += height + 6)
            if (free(t)) {
              top = t;
              break;
            }
        used.push({ left, right: left + width, top, bottom: top + height });
        a.style.transform = `translate(${left}px,${top}px)`;
        a.classList.toggle("hot", i === hover);
        a.classList.toggle("edge", left > w - 310);
        c.strokeStyle = light ? "#39234d" : "#eadeff";
        c.lineWidth = 1.25;
        c.beginPath();
        const u = p.x + p.r * 0.6,
          v = p.y - p.r * 0.65;
        c.arc(u, v, 3, 0, 2 * PI);
        c.moveTo(u, v);
        c.lineTo(left - 12, top + height / 2);
        c.lineTo(left, top + height / 2);
        c.stroke();
      }
    },
  };
}
export function flight(reduced) {
  const intro = document.querySelector(".intro"),
    c = intro.querySelector("canvas").getContext("2d");
  const key = "somani-intro-seen-orbital-atlas-v20261125";
  let seen = false,
    raf,
    timer,
    started = 0;
  try {
    seen = sessionStorage.getItem(key);
    sessionStorage.setItem(key, "1");
  } catch {}
  function end() {
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    intro.hidden = true;
    intro.classList.remove("is-visible", "is-playing");
    intro.ariaHidden = "true";
    intro.dataset.introElapsedMs = String(
      Math.round(performance.now() - started),
    );
  }
  function start() {
    if (reduced) return;
    end();
    const t = performance.now(),
      w = (c.canvas.width = innerWidth),
      h = (c.canvas.height = innerHeight);
    started = t;
    intro.hidden = false;
    intro.classList.add("is-visible", "is-playing");
    intro.ariaHidden = "false";
    intro.style.opacity = 1;
    function paint(now) {
      const f = Math.max(0, (now - t) / 3200);
      if (f >= 1) return end();
      intro.style.opacity = Math.min(1, 4 * (1 - f));
      c.clearRect(0, 0, w, h);
      for (let i = 0; i < 490; i++) {
        const z = 0.1 + ((i * 0.319 + 2 - f * 1.9) % 1),
          x = w * 0.48 + (w * 0.34 * sin(i * 6)) / z,
          y = h * 0.41 + (h * 0.31 * cos(i)) / z;
        c.strokeStyle = "rgba(216,192,255," + (0.9 - z * 0.6) + ")";
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(
          x + ((x - w * 0.48) * 0.026) / z,
          y + ((y - h * 0.41) * 0.026) / z,
        );
        c.stroke();
      }
      ship(
        c,
        w * (0.04 + 0.65 * f),
        h * (0.86 - 0.52 * f - 0.17 * sin(f * 4)),
        Math.min(5, w / 150) * (1 - 0.91 * f),
        -0.65 + 0.85 * f,
      );
      raf = requestAnimationFrame(paint);
    }
    timer = setTimeout(end, 3300);
    raf = requestAnimationFrame(paint);
  }
  intro.onpointerdown = end;
  intro.querySelector("button").onclick = end;
  addEventListener("keydown", (e) => {
    if (!intro.hidden && ["Enter", "Escape"].includes(e.key)) {
      e.preventDefault();
      end();
    }
  });
  addEventListener("pagehide", end);
  document
    .querySelectorAll("[data-intro-replay]")
    .forEach((a) => (a.onclick = start));
  const replay = new URLSearchParams(location.search).get("intro") === "1";
  if (replay) history.replaceState(history.state, "", "/");
  if (
    replay ||
    (!seen &&
      !document.referrer.startsWith(location.origin + "/") &&
      performance.getEntriesByType("navigation")[0]?.type !== "back_forward")
  )
    start();
}
