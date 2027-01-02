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
  if (r > 50) {
    const alpha = parseInt(color.slice(7) || "ff", 16);
    for (const [t, k] of [
      [0.42, 0.65],
      [0.7, 0.14],
    ])
      g.addColorStop(
        t,
        color.slice(0, 7) +
          Math.round(alpha * k)
            .toString(16)
            .padStart(2, "0"),
      );
  }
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
  if (!item || item.angle !== angle || item.light !== light) {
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
        // The key light grazes the hemisphere facing the centre. Keep the
        // terminator soft and weight atmospheric scattering towards the lit edge.
        const east = i === 0 || i === 4,
          gas = i === 3 || i === 5;
        const incidence =
          (east ? 0.84 : -0.56) * u - (east ? 0.51 : 0.78) * v + 0.16 * z;
        const diffuse = Math.max(0, incidence + 0.08);
        const rim = (1 - z) ** 3;
        const specular =
          Math.max(
            0,
            (east ? 0.6 : -0.38) * u - (east ? 0.34 : 0.5) * v + 0.76 * z,
          ) ** 22;
        const shadow =
          i === 3 && Math.abs(v - 0.31) < 0.063 && u > -0.38 ? 0.6 : 1;
        for (let m = 0; m < 3; m++) {
          const albedo = tex[k + m];
          const scatter =
            (35 + Math.max(0, incidence) * 154) * (m === 2 ? 1.23 : 1);
          const reflection = specular * (gas ? 48 : 22);
          img.data[j + m] =
            i === 6
              ? albedo * (light ? 0.93 : 1.04) + (light ? 6 : 29) + rim * 60
              : (albedo * ((light ? 0.24 : 0.12) + diffuse * 1.06) +
                  reflection) *
                  shadow +
                rim * scatter +
                (m === 2 ? 9 : 3);
        }
        img.data[j + 3] = 255;
      }
    c.putImageData(img, 0, 0);
    cache[i] = item = { angle, canvas, light };
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(i === 5 ? -0.16 : -0.31);
  const rings = (start) => {
    for (let j = 0; j < 13; j++) {
      ctx.strokeStyle = "rgba(184,150,255," + (0.4 + 0.38 * sin(j * 1.7)) + ")";
      ctx.lineWidth = Math.max(0.65, r * 0.039);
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
  if (i === 6) {
    halo(ctx, 0, 0, 2.5 * r, light ? "#ab74eb44" : "#b472ff9e");
    for (let ray = 0; ray < 18; ray++) {
      ctx.rotate((2 * PI) / 18);
      const reach = (1.13 + 0.19 * cos(ray * 11 + spin)) * r;
      ctx.beginPath();
      ctx.moveTo(-2, -r * 0.93);
      ctx.lineTo(0, -reach);
      ctx.lineTo(2, -r * 0.93);
      ctx.fillStyle = light ? "#fff9" : "#efd8ffbc";
      ctx.fill();
    }
  }
  ctx.shadowColor = i === 6 ? "#e1c4ff" : light ? "#37205388" : "#9c7df32b";
  ctx.shadowBlur = r * 0.32;
  ctx.shadowOffsetY = i === 6 ? 0 : r * 0.13;
  ctx.drawImage(item.canvas, -r, -r, 2 * r, 2 * r);
  ctx.shadowBlur = 0;
  if (i === 6) {
    ctx.beginPath();
    ctx.arc(0, 0, r - 0.5, 0, PI * 2);
    ctx.lineWidth = Math.max(1.3, r * 0.058);
    ctx.strokeStyle = "#fff6ff";
    ctx.shadowColor = "#ead2ff";
    ctx.shadowBlur = r * 0.22;
    ctx.stroke();
  }
  if (i === 3) rings(0);
  ctx.restore();
}
// Tapered lofts in ship-local space. Sort individual panels after banking.
function ship(c, x, y, k, bank, plume = 1) {
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  c.rotate(bank);
  const roll = 0.98 + bank * 0.44;
  const project = ([u, v, z]) => [
    u,
    v * cos(roll) - z * sin(roll),
    v * sin(roll) + z * cos(roll),
  ];
  const panels = [];
  const panel = (vertices, color) => {
    const p = vertices.map(project);
    panels.push({
      p,
      color,
      depth: p.reduce((a, v) => a + v[2], 0) / p.length,
    });
  };
  const titanium = [
    "#242037",
    "#504862",
    "#bcb6d1",
    "#fbf8ff",
    "#a99fb9",
    "#625873",
    "#393049",
    "#160f25",
    "#433459",
    "#251e34",
    "#191527",
    "#312642",
  ];
  function loft(stations, offset, height, palette = titanium) {
    const ring = ([u, w, h, z = 0]) =>
      palette.map((_, i) => {
        const a = (2 * PI * i) / palette.length;
        return [u, offset + cos(a) * w, height + z + sin(a) * h];
      });
    let prev = ring(stations[0]);
    for (const station of stations.slice(1)) {
      const current = ring(station);
      palette.forEach((color, i) => {
        const j = (i + 1) % palette.length;
        // Near faces only. Shared edges get the same stroke to suppress seams.
        if (
          sin(roll) * cos(((i + 0.5) * 2 * PI) / palette.length) +
            cos(roll) * sin(((i + 0.5) * 2 * PI) / palette.length) >
          0
        )
          panel([prev[i], prev[j], current[j], current[i]], color);
      });
      prev = current;
    }
  }
  loft(
    [
      [-31, 5, 4],
      [-21, 9, 8],
      [-6, 10, 8],
      [11, 7, 6],
      [24, 5, 4],
      [36, 1, 0.8],
    ],
    0,
    0,
  );
  for (const side of [-1, 1]) {
    const a = side * 9;
    // Swept fins and leading-edge strips.
    panel(
      [
        [-34, side * 23, 1],
        [-21, side * 22, 2],
        [4, side * 6, 3],
        [-21, side * 5, 0],
      ],
      "#645979",
    );
    panel(
      [
        [-32, side * 22, 2],
        [-20, side * 22, 2],
        [4, side * 6, 3],
        [-18, side * 19, 3],
      ],
      "#d7d1ee",
    );
    panel(
      [
        [-31, a, 5],
        [-35, a, 12],
        [-25, a, 11],
        [-13, a, 4],
      ],
      "#9992b2",
    );
    panel(
      [
        [-35, a, 12],
        [-25, a, 11],
        [-14, a, 5],
        [-24, a, 10],
      ],
      "#ffffff",
    );
    loft(
      [
        [-34, 3, 3],
        [-29, 4, 4],
        [-23, 4.4, 4.4],
        [-7, 4, 4],
        [5, 2, 2],
        [10, 0.25, 0.25],
      ],
      a,
      0,
    );
    const [u, v] = project([-34, a, 0]);
    const tail = -34 - 167 * plume;
    const jet = c.createLinearGradient(tail, 0, -31, 0);
    jet.addColorStop(0, "#995cff00");
    jet.addColorStop(0.75, "#9846ec77");
    jet.addColorStop(0.96, "#e4baff");
    jet.addColorStop(1, "#fff");
    c.shadowColor = "#aa53ff";
    c.shadowBlur = 9;
    c.beginPath();
    c.moveTo(tail - 17 * plume, 0);
    c.quadraticCurveTo(-34 - 47 * plume, v * 0.48, u + 4, v - 3);
    c.lineTo(u + 4, v + 3);
    c.closePath();
    c.fillStyle = jet;
    c.fill();
    c.shadowBlur = 0;
  }
  loft(
    [
      [-10, 2, 1],
      [-4, 5, 3, 1],
      [3, 5, 3, 1],
      [12, 1, 0.7, -1],
    ],
    0,
    7,
    [
      "#27223d",
      "#564878",
      "#c0c4ff",
      "#7164ab",
      "#392c66",
      "#241c47",
      "#0e0b20",
      "#131025",
    ],
  );
  for (const { p, color } of panels.sort((a, b) => a.depth - b.depth)) {
    c.beginPath();
    for (const v of p) c.lineTo(v[0], v[1]);
    c.closePath();
    c.fillStyle = c.strokeStyle = color;
    c.lineWidth = 0.42;
    c.fill();
    c.stroke();
  }
  for (const side of [-1, 1]) {
    const [u, v] = project([-34, side * 9, 0]);
    for (const offset of [0, 2, 4, 9]) {
      c.fillStyle = offset === 9 ? "#302743" : "#171028";
      c.fillRect(u + offset, v - 3, 0.92, 6);
    }
    halo(c, u, v, 10, "#b46dff");
    halo(c, u, v, 4, "#ffffff");
  }
  c.fillStyle = "#3d3257";
  for (let i = 0; i < 4; i++) c.fillRect(14 + i * 2.6, -2, 1.4, 1.6);
  c.restore();
}
// Keep the foreground flyby below the planet orbits on narrow screens.
// A shorter exhaust follows the ship through the two banked turns.
function mobileFlyby(c, w, h, time) {
  const phase = time * 0.000083 - 0.76;
  const forward = cos(phase);
  const size = 0.58 + 0.08 * forward;
  c.save();
  c.translate(w / 2 + (w / 2 - 37) * sin(phase), h - 63 + 21 * forward);
  c.rotate(Math.atan2(-0.34 * sin(phase), forward));
  ship(c, 0, 0, size, -0.22 * sin(phase), 0.12 + 0.82 * forward ** 2);
  c.restore();
}

export function solar(box, { bodyScale = 1 } = {}) {
  loadTextures();
  const touchScreen = matchMedia("(pointer: coarse)");
  const labels = [...box.querySelectorAll("a")];
  const coords = [
    [-362, -49, 23],
    [106, -30, 14],
    [-310, 22, 25],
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
    a.onfocus = a.onpointerenter = () => {
      hover = i;
      pending = 2;
    };
    a.onblur = a.onpointerleave = () => {
      hover = -1;
      pending = 2;
    };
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
      const mobile = w < 700 || (touchScreen.matches && w <= 960),
        k = Math.min(w / 1585, h / 635) * s.zoom * (mobile ? 1.07 : 1);
      const centerX = w * 0.483,
        centerY = h * (mobile ? 0.46 : 0.43);
      // Limit projected depth using the front edge of the outer orbit.
      const maxDepth = (730 * k) / (1 - 730 / 2770);
      const labelInset = mobile
        ? 122 + Math.max(0, Math.min(24, (w - 460) * 0.1))
        : 3;
      const slope = mobile
        ? Math.min(
            sin(Math.max(0.6, s.pitch)),
            (h - labelInset - centerY - Math.max(16, 34 * k ** 0.75)) /
              maxDepth,
          )
        : sin(s.pitch);
      const project = (r, a) => {
        const z = r * sin(a),
          scale = k / (1 - z / 2770);
        return {
          x: centerX + r * cos(a) * scale + k * 25 * (r / 730) ** 2,
          y: centerY + z * slope * scale,
          z,
          scale,
        };
      };
      const items = [];
      points = coords.map(([x, y, r], i) => {
        const z = y / sin(0.255),
          radius = Math.hypot(x, z) / (1 + z / 2770);
        if (s.time < previous) phases[i] = 0;
        if (hover === i)
          phases[i] +=
            (s.time - previous) * (0.000035 + 0.000021 * (1 + i * 0.14));
        const angle =
          Math.atan2(z, x) +
          s.yaw +
          s.time * 0.000021 * (1 + i * 0.14) -
          phases[i];
        const p = project(radius, angle);
        p.r = Math.max(mobile ? 10 + i : 12, r * k ** 0.75);
        p.i = i;
        items.push(p);
        return { ...p, radius };
      });
      previous = s.time;
      for (const p of [...points, { radius: 94 }, { radius: 730 }]) {
        c.beginPath();
        for (let j = 0; j <= 160; j++) {
          const v = project(p.radius, (j * PI) / 80);
          c.lineTo(v.x, v.y);
        }
        c.lineWidth = p.i === hover ? 2.5 : 1.1;
        c.strokeStyle = light ? "#7743c6da" : "#b19ae8a2";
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
        const a = (i < 35 ? 0.76 : 2.07) + 0.012 * (i % 35) + s.yaw * 0.42;
        const p = project((i < 35 ? 903 : 807) + sin(i * 117) * 31, a);
        items.push({
          ...p,
          i: 7,
          r: p.scale * (i === 17 ? 10 : 0.65 + 4.1 * Math.pow(cos(i * 2), 14)),
          rock: i,
        });
      }
      const path = project(670, 1.67 - s.time * 0.000096 + s.yaw);
      if (!mobile) items.push({ ...path, i: 8 });
      for (const p of items.sort((a, b) => a.z - b.z)) {
        if (p.i === 8)
          ship(
            c,
            p.x,
            p.y,
            Math.max(0.55, k) * bodyScale,
            -0.26 * cos(1.65 - s.time * 0.000096 + s.yaw),
          );
        else if (p.i === 7) {
          c.save();
          c.translate(p.x, p.y);
          c.rotate((p.rock < 35 ? -0.55 : 0.45) + 0.36 * cos(p.rock));
          c.scale(1.34, 0.84);
          c.beginPath();
          for (let j = 0; j < 11; j++) {
            const a = (2 * PI * j) / 11,
              rad = p.r * (0.91 + 0.17 * cos(47 * j + p.rock));
            c.lineTo(cos(a) * rad, sin(a) * rad);
          }
          c.closePath();
          c.clip();
          ball(c, 7, 0, 0, p.r, 0, light);
          c.restore();
        } else
          ball(
            c,
            p.i,
            p.x,
            p.y,
            p.r * bodyScale,
            s.time * (p.i === 6 ? 0.00031 : 0.00012 * (p.i + 1)),
            light,
          );
      }
      if (mobile) mobileFlyby(c, w, h, s.time);
      if (!labels.length) return;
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
          Math.min(h - height - labelInset, p.y - (mobile ? 47 : 84)),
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
          if (
            t > 72 &&
            t < h - height - (mobile ? labelInset : 4) &&
            allowed(t)
          )
            top = t;
        }
        if (!free(top))
          for (
            let t = 76;
            t < h - height - (mobile ? labelInset : 0);
            t += height + 6
          )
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
export function flight(motion) {
  const intro = document.querySelector(".intro"),
    c = intro.querySelector("canvas").getContext("2d");
  const key = "somani-intro-seen-archive-v2";
  let seen = false,
    raf,
    timer,
    started = 0;
  try {
    seen = sessionStorage.getItem(key);
    sessionStorage.setItem(key, "1");
  } catch {}
  function end() {
    if (intro.hidden) return;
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
    if (motion.matches) return;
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
      const light = document.documentElement.dataset.theme === "light";
      for (let i = 0; i < 490; i++) {
        const z = 0.1 + ((i * 0.319 + 2 - f * 1.9) % 1),
          x = w * 0.48 + (w * 0.34 * sin(i * 6)) / z,
          y = h * 0.41 + (h * 0.31 * cos(i)) / z;
        c.strokeStyle = light
          ? i % 3 === 0
            ? "rgba(255,255,255,0.94)"
            : "rgba(90,51,169," + (0.74 - z * 0.5) + ")"
          : "rgba(216,192,255," + (0.9 - z * 0.6) + ")";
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
  addEventListener(
    "keydown",
    (e) => {
      if (!intro.hidden && ["Enter", "Escape"].includes(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        end();
      }
    },
    true,
  );
  addEventListener("pagehide", end);
  motion.addEventListener("change", end);
  document.querySelector(".scene").addEventListener("keydown", (e) => {
    if (
      e.target === e.currentTarget &&
      e.key.toLowerCase() === "r" &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      !e.repeat
    )
      start();
  });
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
