import { halo } from "./solar.js";
const { PI, sin, cos } = Math;
function hash(text) {
  let n = 2166136261;
  for (const c of text) n = Math.imul(n ^ c.charCodeAt(), 16777619);
  return (n >>> 0) / 4294967296;
}
function position(p) {
  const fixed = {
    "/eip/1/": [-0.47, 0.56],
    "/eip/2/": [0.12, 0.41],
    "/eip/3/": [-0.64, 0.21],
    "/eip/4/": [-0.29, -0.02],
    "/eip/5/": [0.4, -0.06],
  };
  const [lon, lat] = fixed[p.url] || [
    (hash(p.url) - 0.5) * PI * 2,
    Math.asin(hash(p.url + "lat") * 1.92 - 0.96),
  ];
  return { lon, lat };
}
export function sphere(box, select) {
  const dust = new Image(),
    ring = new Image();
  dust.src = "/assets/dust.webp";
  ring.src = "/assets/ring.webp";
  let groups = [],
    chosen,
    hover,
    view,
    animate = 0,
    births = new Map(),
    transition;
  const labels = new Map();
  function button(id, title, fn, cls) {
    const a = document.createElement("button");
    a.className = cls;
    a.ariaLabel = title;
    a.title = title;
    a.hidden = true;
    a.onclick = fn;
    a.onfocus = a.onpointerenter = () => {
      hover = id;
      animate = performance.now() + 80;
    };
    a.onblur = a.onpointerleave = () => {
      hover = null;
      animate = performance.now() + 80;
    };
    labels.set(id, a);
    box.append(a);
    return a;
  }
  function toggle(g) {
    const was = view.opened.includes(g.key);
    view.opened = was
      ? view.opened.filter((x) => x !== g.key)
      : [...view.opened, g.key];
    if (was && g.old.includes(chosen)) select();
    transition = { g, was, start: performance.now() };
    animate = transition.start + 830;
  }
  function set(data, grow) {
    const now = performance.now();
    for (const a of labels.values()) a.remove();
    labels.clear();
    if (!grow) births.clear();
    groups = data;
    for (const g of groups) {
      for (const p of g.posts) {
        p.pos = position(p);
        if (!births.has(p.id)) births.set(p.id, grow ? now : -1000);
        p.button = button(
          p.id,
          p.title + " · " + p.date,
          () => select(p),
          "star",
        );
      }
      if (g.old.length >= 3) {
        g.pos = position({ url: g.key });
        if (g.name === "SECTOR") g.pos = { lon: 0.51, lat: -0.43 };
        if (g.name === "HSPACE") g.pos = { lon: -0.59, lat: -0.36 };
        g.button = button(g.key, g.name + " 묶음", () => toggle(g), "cluster");
      }
    }
    transition = null;
    animate = now + 680;
  }
  function choose(p, s) {
    chosen = p;
    if (!p) return;
    const g = groups.find((g) => g.button && g.old.includes(p));
    if (g && !s.opened.includes(g.key)) s.opened.push(g.key);
    return p.pos;
  }
  function paint(c, w, h, s, light, now, reduced) {
    view = s;
    const x = w * 0.5,
      y = h * 0.502,
      r = Math.min(h * 0.447, w * 0.408) * s.zoom;
    const ink = light ? "#332050" : "#ede5ff",
      line = light ? "#ffffff78" : "#d6b8ff62";
    const project = ({ lon, lat }) => {
      const a = lon + s.yaw,
        b = cos(lat) * cos(a);
      return [
        cos(lat) * sin(a),
        b * sin(s.pitch) - sin(lat) * cos(s.pitch),
        b * cos(s.pitch) + sin(lat) * sin(s.pitch),
      ];
    };
    function curve(fn, n, color, width = 1) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      for (let j = 0; j <= n; j++) {
        const [u, v] = fn(j / n);
        c.lineTo(x + r * u, y + r * v);
      }
      c.stroke();
    }
    function circle(a, b, d, color, width = 1) {
      c.beginPath();
      c.arc(a, b, d, 0, 2 * PI);
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke();
    }
    c.save();
    c.setLineDash([2, 5]);
    for (const dir of [-1, 1])
      curve(
        (t) => [
          1.4 * cos(2 * PI * t),
          0.35 * sin(2 * PI * t) + dir * 0.36 * cos(2 * PI * t),
        ],
        128,
        ink,
      );
    c.restore();
    c.save();
    c.shadowBlur = 24;
    c.shadowColor = "#ae76ff";
    circle(x, y, r, "#e5c9ff", 2);
    circle(x, y, r + 4, line);
    c.clip();
    const gradient = c.createRadialGradient(x, y, 0, x, y, r);
    for (const [d, a, b] of [
      [0, "#100d27", "#514c82"],
      [0.75, "#171435", "#6f6da3"],
      [0.92, "#312761", "#908bc3"],
      [0.975, "#856cbb", "#beb8e8"],
      [1, "#dfd1ff", "#efeaff"],
    ])
      gradient.addColorStop(d, light ? b : a);
    c.fillStyle = gradient;
    c.fillRect(x - r, y - r, r * 2, r * 2);
    c.shadowBlur = 0;
    if (dust.naturalWidth) {
      c.globalCompositeOperation = "screen";
      c.globalAlpha = 1;
      c.filter = "brightness(4) saturate(.58)";
      c.drawImage(dust, x - r * 1.3, y - r * 0.87, r * 2.6, r * 2);
      c.globalCompositeOperation = "source-over";
      c.globalAlpha = 1;
      c.filter = "none";
    }
    for (let j = 0; j < 12; j++)
      curve(
        (t) =>
          project({
            lon: (j * PI) / 12 + (t > 0.5 ? PI : 0),
            lat: Math.asin(sin(2 * PI * t - PI / 2)),
          }),
        100,
        line,
        0.68,
      );
    for (let j = -6; j <= 6; j++)
      curve(
        (t) => project({ lon: 2 * PI * t, lat: j * 0.23 }),
        100,
        line,
        0.65,
      );
    for (let i = 1; i <= 540; i++) {
      const [u, v, z] = project({
        lon: sin(i * 11) * PI,
        lat: Math.asin(cos(i * 47)),
      });
      if (z > 0) halo(c, x + r * u, y + r * v, 1 + (i % 6) * 0.49, "#f6ecff");
    }
    c.restore();
    c.font = "500 13px Pretendard";
    c.fillStyle = ink;
    c.textAlign = "center";
    for (const [u, v, t] of [
      [0, -1, "+90°"],
      [0, 1, "−90°"],
      [-1, 0, "180°"],
      [1, 0, "0°"],
    ])
      c.fillText(t, x + (r + 25) * u, y + (r + 13) * v + 4);
    for (let i = -18; i <= 18; i++)
      c.fillRect(x + (r * i) / 18, y, 1, i % 3 ? 3 : 7);
    if (ring.naturalWidth)
      c.drawImage(ring, x + r * 0.62, y + r * 0.67, r * 0.45, r * 0.27);
    const visible = [];
    function show(p, vec, scale, cluster = false) {
      const [u, v, z] = vec,
        a = x + r * u,
        b = y + r * v;
      const btn = p.button,
        active = p === chosen;
      btn.hidden = z < 0.025 || a < 12 || a > w - 12 || b < 12 || b > h - 12;
      if (z <= 0 || scale <= 0.05) {
        halo(c, a, b, 3, "#ac9fe888");
        return;
      }
      const d =
        scale *
        (active ? 8 : cluster ? 6 : p.age <= 30 ? 4.6 : 3.5) *
        (w < 500 ? 0.75 : 1);
      halo(c, a, b, d * 4.5, "#bc72ff");
      c.fillStyle = "#fffaff";
      c.beginPath();
      c.arc(a, b, d, 0, PI * 2);
      c.fill();
      if (active) {
        circle(a, b, d + 6, "white", 1.6);
        circle(a, b, d + 12, "#d6acff", 2);
        c.beginPath();
        c.moveTo(a + 18, b);
        c.lineTo(w * 0.85, b);
        c.lineTo(w - 44, b - 45);
        c.lineTo(w, b - 45);
        c.strokeStyle = ink;
        c.stroke();
      }
      if (cluster) {
        c.beginPath();
        for (let j = 0; j < 5; j++) {
          const u = a + 22 * cos(j * 2.5),
            v = b + 16 * sin(j * 2.5);
          c.lineTo(u, v);
          halo(c, u, v, 6, "#ffffff");
        }
        c.strokeStyle = "#e8ceff";
        c.lineWidth = 0.9;
        c.stroke();
      }
      if (btn.hidden) return;
      btn.style.transform = `translate(${a}px,${b}px)`;
      visible.push({
        p,
        a,
        b,
        active,
        cluster,
        priority: active
          ? 8
          : hover === p.id
            ? 7
            : cluster
              ? 6
              : p.series
                ? 4
                : 1,
      });
    }
    for (const g of groups) {
      let prev;
      const open = s.opened.includes(g.key),
        moving =
          transition?.g === g && !reduced && now - transition.start < 800;
      const progress = moving ? (now - transition.start) / 800 : 1;
      const spread = open ? progress : 1 - progress;
      if (g.button) {
        const text = open ? "− " + g.name : g.name + " · " + g.old.length;
        if (g.button.textContent !== text) {
          g.button.textContent = text;
          g.button.ariaExpanded = String(open);
        }
        show(g, project(g.pos), 1, true);
        if (open && g.button.hidden) {
          g.button.hidden = false;
          g.button.style.transform = "translate(65px,45px)";
        }
      }
      for (const p of g.posts) {
        let v = project(p.pos);
        if (g.button && g.old.includes(p)) {
          if (!open && !moving) {
            p.button.hidden = true;
            continue;
          }
          const from = project(g.pos);
          v = v.map((n, i) => n * spread + from[i] * (1 - spread));
        }
        const t = Math.min(1, (now - births.get(p.id)) / 490);
        if (prev) {
          const dot = prev.reduce((a, b, i) => a + b * v[i], 0);
          const theta = Math.acos(Math.min(0.99999, Math.max(-0.99999, dot)));
          // Interpolate along the unit sphere, clipping the hidden hemisphere.
          for (let j = 1; j <= 32; j++) {
            const f = (t * j) / 32;
            const point = prev.map(
              (n, i) =>
                (n * sin((1 - f) * theta) + v[i] * sin(f * theta)) / sin(theta),
            );
            if (j === 1) {
              c.beginPath();
              c.moveTo(x + r * prev[0], y + r * prev[1]);
            }
            if (point[2] < 0) c.moveTo(x + r * point[0], y + r * point[1]);
            else c.lineTo(x + r * point[0], y + r * point[1]);
          }
          c.shadowBlur = 8;
          c.shadowColor = "#ba69ff";
          c.strokeStyle = "#f6dbff";
          c.lineWidth = 2;
          c.stroke();
          c.shadowBlur = 0;
        }
        prev = v;
        show(p, v, Math.max(0.01, t));
      }
    }
    const used = [];
    for (const { p, a, b, active, cluster, priority } of visible.sort(
      (a, b) => b.priority - a.priority,
    )) {
      const btn = p.button;
      if (cluster) {
        used.push([a, b]);
        continue;
      }
      const display =
        priority >= 7 ||
        (used.length < Math.min(10, (w / 115) * s.zoom) &&
          used.every(
            ([u, v]) => Math.abs(a - u) > 113 || Math.abs(b - v) > 42,
          ));
      const text =
        b < 48 || (Math.abs(a - x) < 110 && b < 74)
          ? ""
          : hover === p.id
            ? p.title + " · " + p.date
            : display
              ? p.tags.find((t) => /^(ERC|EIP)-/.test(t)) ||
                p.title.slice(0, 11)
              : "";
      if (btn.dataset.label !== text) btn.dataset.label = text;
      btn.classList.toggle("left", a > w - 166);
      if (display) used.push([a, b]);
    }
  }
  return {
    set,
    choose,
    paint,
    active: () =>
      performance.now() < animate ||
      (!dust.complete && performance.now() < 3000),
    click: () => select(),
    reset: () => select(),
  };
}
