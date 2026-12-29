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
// Longitude, latitude and line colour for each category in the overview.
const regions = {
  "ctf-wargame": [-0.58, 0.36, "#97dcff"],
  "blog-docs": [0.58, 0.36, "#e2b3ff"],
  "bug-bounty": [0.59, -0.39, "#ffd099"],
  "papers-conferences": [-0.59, -0.39, "#a7f5d6"],
  development: [0, 0.97, "#ffa8ce"],
  "competitions-certifications": [0, -0.97, "#ffdf79"],
};
function layoutTopic(g) {
  const [lon, lat, color] = regions[g.slug] || [0, 0, "#e2b3ff"];
  g.color = color;
  g.center = { lon, lat };
  g.anchor = { lon, lat: lat + Math.sign(lat) * 0.46 };
  const cols = Math.max(1, Math.ceil(Math.sqrt(g.posts.length)));
  const rows = Math.ceil(g.posts.length / cols);
  g.posts.forEach((p, i) => {
    const row = Math.floor(i / cols), col = i % cols;
    const u = (row % 2 ? cols - 1 - col : col) - (cols - 1) / 2;
    p.pos = {
      lon: lon + u * Math.min(0.39, 0.88 / cols) + 0.06 * sin(5 * i),
      lat: lat + (row - (rows - 1) / 2) * Math.min(0.26, 0.62 / rows) + 0.052 * cos(4 * i),
    };
  });
}
export function sphere(box, select) {
  const dust = new Image(),
    ring = new Image();
  dust.src = "/assets/milky-way.webp";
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
    const posts = groups.flatMap((g) => g.posts);
    // One or two records should be discoverable without turning the globe.
    const compact = posts.length <= 2;
    let index = 0;
    for (const g of groups) {
      for (const p of g.posts) {
        p.pos = compact
          ? { lon: index ? 0.48 : -0.48, lat: index ? 0.28 : -0.28 }
          : position(p);
        index++;
        p.caption = p.tags.find((t) => /^(ERC|EIP)-/.test(t)) ||
          (compact && p.tags[0]) || p.title;
        if (!births.has(p.id)) births.set(p.id, grow ? now : -1000);
        p.button = button(
          p.id,
          p.title + " · " + p.date,
          () => select(p),
          "star",
        );
      }
      if (g.slug) {
        layoutTopic(g);
        const label = document.createElement("a");
        label.className = "topic-label";
        label.textContent = g.name;
        label.href = "/categories/" + g.slug + "/";
        label.style.setProperty("--topic", g.color);
        g.label = label;
        labels.set("label:" + g.slug, label);
        box.append(label);
      }
      if (g.old.length >= 3) {
        g.pos = g.center || position({ url: g.key });
        if (g.name === "SECTOR") g.pos = { lon: 0.51, lat: -0.43 };
        if (g.name === "연합 CTF") g.pos = { lon: -0.59, lat: -0.36 };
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
      r =
        Math.max(1, Math.min(h * 0.442, w * 0.408, h / 2 - 31, w / 2 - 43)) *
        s.zoom;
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
    // The rear grid sits behind the dust. Sample each arc on both sides
    // of the limb instead of drawing two coincident, equally bright grids.
    const meridians = [];
    for (let j = 0; j < 24; j++) {
      const lon = (j * PI) / 12;
      meridians.push((t) => project({ lon, lat: (t - 0.5) * PI }));
    }
    for (let j = -6; j <= 6; j++) {
      const lat = j * 0.23;
      meridians.push((t) => project({ lat, lon: 2 * PI * t }));
    }
    function grid(front) {
      c.beginPath();
      for (const line of meridians) {
        let move = true;
        for (let j = 0; j <= 88; j++) {
          const [u, v, z] = line(j / 88);
          if (z >= 0 !== front) {
            move = true;
            continue;
          }
          if (move) c.moveTo(x + u * r, y + v * r);
          else c.lineTo(x + u * r, y + v * r);
          move = false;
        }
      }
      c.lineWidth = front ? 0.83 : 0.58;
      c.strokeStyle = front
        ? light
          ? "#eeeaff94"
          : "#c2aeff66"
        : light
          ? "#e9dfff44"
          : "#a48cf730";
      c.stroke();
    }
    c.save();
    c.setLineDash([1.4, 5]);
    c.lineCap = "round";
    for (const dir of [-1, 1]) {
      curve(
        (t) => [
          1.39 * cos(2 * PI * t),
          0.39 * sin(2 * PI * t) + dir * 0.38 * cos(2 * PI * t),
        ],
        160,
        light ? "#ffffffdf" : "#e0d3ffb8",
        1.4,
      );
    }
    circle(x, y, r + 8, light ? "#ffffffcf" : "#d4c1ffbb", 1.5);
    c.restore();
    c.save();
    c.shadowColor = light ? "#695996aa" : "#8d6ee8aa";
    c.shadowBlur = 18;
    circle(x, y, r, "#f4edff", 1.45);
    c.clip();
    c.shadowBlur = 0;
    const gradient = c.createRadialGradient(
      x - r * 0.13,
      y - r * 0.06,
      0,
      x,
      y,
      r,
    );
    for (const [d, dark, day] of [
      [0, "#07071beb", "#4b477ad9"],
      [0.7, "#0b0a23e8", "#676397df"],
      [0.91, "#241c47eb", "#807cb7e6"],
      [0.98, "#51457bec", "#9690c9f5"],
      [1, "#8b77bf", "#d3c8f8"],
    ])
      gradient.addColorStop(d, light ? day : dark);
    c.fillStyle = gradient;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
    grid(false);
    // Separate parallax for the luminous band and suspended dust.
    if (dust.naturalWidth) {
      c.save();
      c.translate(x + r * 0.064 * sin(s.yaw), y + r * 0.045 * sin(s.pitch));
      c.rotate(0.08 * sin(s.yaw * 0.5));
      c.globalCompositeOperation = "screen";
      c.globalAlpha = groups[0]?.slug ? 0.38 : 0.68;
      // Brighter grains follow the band at a slightly different depth.
      for (let i = 1; i <= 480; i++) {
        const u = (((i * 0.618033989) % 1) - 0.5) * 1.48;
        const v =
          -0.86 * u +
          0.075 * (sin(i * 82.3) + sin(i * 6.21) + cos(i * 14.51)) +
          0.035 * cos(s.yaw);
        const size = i % 11 === 0 ? 2.4 : 1.3;
        if (u * u + v * v > 0.97) continue;
        c.fillStyle = i % 3 ? "#d7bcff8a" : "#ffffffda";
        c.fillRect(u * r, v * r, size, size);
        if (i % 11 === 0) halo(c, u * r, v * r, 6, "#b084ffbc");
      }
      c.drawImage(dust, -1.14 * r, -1.14 * r, 2.28 * r, 2.28 * r);
      c.restore();
    }
    grid(true);
    for (let i = 1; i <= 640; i += groups[0]?.slug ? 3 : 1) {
      const [u, v, z] = project({
        lon: i * 2.39996,
        lat: Math.asin((i - 0.5) / 320 - 1),
      });
      const a = x + r * u,
        b = y + r * v;
      c.fillStyle = z > 0 ? "#f2efffc7" : "#c5c1ff58";
      const size = z > 0 ? 0.85 + (i % 11) * 0.12 : 0.7;
      c.fillRect(a, b, size, size);
      if (z > 0 && i % 9 === 0) halo(c, a, b, 5, "#dacbffda");
    }
    // Thin Fresnel highlights and two reflected arcs on the glass.
    const rim = c.createRadialGradient(x, y, 0.76 * r, x, y, r);
    for (const [t, a] of [
      [0, 0],
      [0.58, 0.04],
      [0.82, 0.12],
      [0.95, 0.31],
      [1, 0.79],
    ])
      rim.addColorStop(t, "rgba(222,206,255," + a + ")");
    c.fillStyle = rim;
    c.fillRect(x - r, y - r, r * 2, r * 2);
    for (const [start, end] of [
      [3.43, 4.74],
      [0.52, 1.5],
      [5.2, 5.82],
    ]) {
      c.beginPath();
      c.arc(x, y, r * 0.979, start, end);
      c.lineWidth = 1.4;
      c.strokeStyle = "#faf1ff9c";
      c.stroke();
      const a = start * 0.57 + end * 0.43;
      halo(
        c,
        x + r * 0.958 * cos(a),
        y + r * 0.958 * sin(a),
        r * 0.15,
        "#e3d6ffb8",
      );
    }
    c.restore();
    circle(x, y, r - 3, line, 1);
    c.save();
    c.setLineDash([2, 5]);
    curve((t) => [(2 * t - 1) * 1.06, 0], 4, light ? "#f5efffc9" : "#e2d8ff91");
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
      c.fillText(t, x + (r + 25) * u, y + (r + 20) * v + 4);
    for (let i = -18; i <= 18; i++)
      c.fillRect(x + (r * i) / 18, y, 1, i % 3 ? 3 : 7);
    if (ring.naturalWidth) {
      c.save();
      c.globalAlpha = light ? 0.69 : 1;
      c.drawImage(ring, x + r * 0.55, y + r * 0.66, r * 0.405, r * 0.243);
      c.restore();
    }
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
        (0.77 + 0.34 * z) *
        (active ? 8 : cluster ? 6 : p.age <= 30 ? 4.6 : 3.5) *
        (w < 500 ? 0.75 : 1);
      halo(c, a, b, d * 4.5, light ? "#9a5fffbe" : "#be8affaa");
      halo(c, a, b, d * 2.5, "#e6caff");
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
    let prev;
    const overview = !!groups[0]?.slug;
    const pair = !overview && groups.length === 2 && groups.every((g) => g.posts.length === 1);
    for (const g of groups) {
      if (!pair) prev = null;
      if (g.label) {
        const [u, v, z] = project(g.anchor);
        g.label.hidden = z < 0.05 || !!chosen;
        // Separate neighbouring captions even on narrow phones at the turn.
        const side = Math.sign(g.center.lon);
        const offset = side * Math.max(56, side * r * u);
        const left = Math.max(56, Math.min(w - 56, x + (side ? offset : u*r)));
        const top = Math.max(16, Math.min(h - 16, y + r * v));
        g.label.style.transform = `translate(${left}px,${top}px) translate(-50%,-50%)`;
      }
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
      for (const p of g.slug ? [...g.posts, ...g.shared] : g.posts) {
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
          c.strokeStyle = g.color || "#f6dbff";
          c.lineWidth = overview ? 1.65 : 2.65;
          c.stroke();
          c.shadowBlur = 0;
        }
        prev = v;
        if (!g.shared?.includes(p)) show(p, v, Math.max(0.01, t));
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
        (!overview && used.length < Math.min(10, (w / 115) * s.zoom) &&
          used.every(
            ([u, v]) => Math.abs(a - u) > 113 || Math.abs(b - v) > 42,
          ));
      const text =
        b < 48 || (Math.abs(a - x) < 110 && b < 74)
          ? ""
          : hover === p.id && !active
            ? p.title + " · " + p.date
            : display
              ? p.caption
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
