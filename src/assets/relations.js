export const today = () =>
  new Date(Date.now() + 32400000).toISOString().slice(0, 10);
export function seriesOf(p) {
  if (p.series) return p.series;
  if (/^\/eip\/\d+\/$/.test(p.url)) return "EIP";
  if (/^\/posts\/incident-\d+\/$/.test(p.url)) return "침해사고";
  if (p.tags.some((tag) => tag === "연합CTF" || tag === "연합 CTF")) return "연합 CTF";
  return p.tags.includes("SECTOR") ? "SECTOR" : "";
}
const generic =
  /^(security|보안|CTF|Web|Write-up|Learning|AI|개발|회고|\d{4}|Python|JavaScript|Reversing|Wargame|대회후기)$/i;
export function group(list, now = today()) {
  const groups = new Map(),
    freq = new Map();
  for (const p of list)
    for (const t of p.tags) freq.set(t, (freq.get(t) || 0) + 1);
  for (const p of list) {
    p.age = Math.floor((Date.parse(now) - Date.parse(p.date)) / 86400000);
    const tag = p.tags
      .filter((t) => !generic.test(t) && freq.get(t) > 1)
      .sort((a, b) => freq.get(b) - freq.get(a))[0];
    const name = p.series || (p.age > 30 && tag);
    const key = p.series
      ? "series:" + p.series
      : name
        ? p.slug + ":" + tag
        : p.url;
    if (!groups.has(key)) groups.set(key, { key, name, posts: [] });
    groups.get(key).posts.push(p);
  }
  for (const g of groups.values()) {
    g.posts.sort((a, b) => (a.sequence ?? a.id) - (b.sequence ?? b.id));
    g.old = g.posts.filter((p) => p.age > 90);
  }
  return [...groups.values()];
}

// A multi-category post owns one selectable star. Other paths end at that star.
export function categoryGroups(list, now = today()) {
  const topics = new Map();
  for (const post of list) {
    post.age = Math.floor((Date.parse(now) - Date.parse(post.date)) / 86400000);
    for (const [i, { slug, name }] of post.categoryLinks.entries()) {
      if (!topics.has(slug))
        topics.set(slug, { key: "category:" + slug, slug, name, posts: [], shared: [] });
      topics.get(slug)[i ? "shared" : "posts"].push(post);
    }
  }
  return [...topics.values()].map((g) => ({
    ...g,
    old: g.posts.length > 32 ? g.posts.filter((p) => p.age > 90) : [],
  }));
}
