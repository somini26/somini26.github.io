import { createHash } from "node:crypto";
import fs from "node:fs";
import MarkdownIt from "markdown-it";
import anchor from "markdown-it-anchor";
import Prism from "prismjs";
import loadLanguages from "prismjs/components/index.js";
loadLanguages([
  "python",
  "java",
  "bash",
  "yaml",
  "json",
  "markup",
  "css",
  "javascript",
  "c",
  "solidity",
]);
const categories = JSON.parse(fs.readFileSync("src/_data/topics.json", "utf8"));
const strip = (value) =>
  String(value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const recordNumber = (post) => {
  const value = Number(post?.data?.recordOrder ?? post?.recordOrder);
  return Number.isFinite(value) ? value : Number.MAX_SAFE_INTEGER;
};
const postDate = (post) => {
  const value = new Date(post?.date).getTime();
  return Number.isFinite(value) ? value : 0;
};
const postUrl = (post) => String(post?.url || "");
const comparePostsAscending = (a, b) =>
  postDate(a) - postDate(b) ||
  recordNumber(a) - recordNumber(b) ||
  postUrl(a).localeCompare(postUrl(b));
export default function (config) {
  config.setNunjucksEnvironmentOptions({ autoescape: true });
  config.addPassthroughCopy("src/assets");
  // Every entry point and its ES module dependencies share one cache key.
  let version;
  config.on("eleventy.before", () => {
    const hash = createHash("sha256");
    for (const file of fs.readdirSync("src/assets").sort()) {
      if (/\.(js|css)$/.test(file)) {
        hash.update(file).update(fs.readFileSync("src/assets/" + file));
      }
    }
    version = hash.digest("hex").slice(0, 16);
  });
  config.addFilter("assetUrl", (file) => "/assets/" + file + "?v=" + version);
  config.addPassthroughCopy({ "src/robots.txt": "robots.txt" });
  config.addPassthroughCopy({ "src/.nojekyll": ".nojekyll" });
  config.addPassthroughCopy({ "src/favicon.ico": "favicon.ico" });
  config.addPassthroughCopy({
    "src/favicon-v20261125.ico": "favicon-v20261125.ico",
  });
  config.addPassthroughCopy({
    "src/favicon-atlas-v20261125.ico": "favicon-atlas-v20261125.ico",
  });
  config.addPassthroughCopy({
    "src/site-v20261125.webmanifest": "site-v20261125.webmanifest",
  });
  config.addPassthroughCopy({
    "src/site-atlas-v20261125.webmanifest":
      "site-atlas-v20261125.webmanifest",
  });
  const md = new MarkdownIt({
    html: false,
    linkify: true,
    highlight(code, lang) {
      return lang && Prism.languages[lang]
        ? Prism.highlight(code, Prism.languages[lang], lang)
        : md.utils.escapeHtml(code);
    },
  }).use(anchor, {
    permalink: false,
    slugify: (value) =>
      value
        .trim()
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, "-")
        .replace(/^-|-$/g, ""),
  });
  const fence = md.renderer.rules.fence;
  md.renderer.rules.fence = (...args) =>
    fence(...args).replace("<code", '<code tabindex="0"');
  const inlineText = (value) => {
    const flatten = (token) => {
      if (token.type === "text" || token.type === "code_inline")
        return token.content;
      if (token.type === "softbreak" || token.type === "hardbreak") return " ";
      if (token.type === "image") return token.content || "";
      return token.children?.map(flatten).join("") || "";
    };
    return md
      .parseInline(String(value || ""), {})
      .map(flatten)
      .join("")
      .replace(/\s+/g, " ")
      .trim();
  };
  config.setLibrary("md", md);
  config.addCollection("posts", (api) =>
    api
      .getFilteredByGlob("src/posts/*.md")
      .filter((p) => !p.data.draft)
      .sort((a, b) => comparePostsAscending(b, a)),
  );
  config.addFilter("dateISO", (d) => new Date(d).toISOString().slice(0, 10));
  config.addFilter("dateRSS", (d) => new Date(d).toUTCString());
  config.addFilter("plain", strip);
  config.addFilter("displayText", inlineText);
  config.addFilter("absoluteUrl", (value) => {
    const url = String(value || "");
    if (/^https:\/\//i.test(url)) return url;
    return `https://somini26.github.io${url.startsWith("/") ? url : `/${url}`}`;
  });
  config.addFilter("readingTime", (content) =>
    Math.max(1, Math.ceil(strip(content).length / 700)),
  );
  config.addFilter("inCategory", (posts, name) =>
    posts.filter((p) => p.data.categories?.includes(name)),
  );
  config.addFilter(
    "categorySlug",
    (name) => categories.find((c) => c.name === name)?.slug || "",
  );
  config.addFilter("take", (items, count) => items.slice(0, count));
  config.addFilter("recordLabel", (value) =>
    String(Number(value) || 0).padStart(3, "0"),
  );
  config.addFilter("sequenceLabel", (value) =>
    String(Math.max(1, Number(value) || 1)).padStart(2, "0"),
  );
  config.addFilter("previousRecord", (posts, currentUrl) => {
    const ordered = [...posts].sort(comparePostsAscending);
    const index = ordered.findIndex((post) => post.url === currentUrl);
    return index > 0 ? ordered[index - 1] : undefined;
  });
  config.addFilter("nextRecord", (posts, currentUrl) => {
    const ordered = [...posts].sort(comparePostsAscending);
    const index = ordered.findIndex((post) => post.url === currentUrl);
    return index >= 0 && index < ordered.length - 1
      ? ordered[index + 1]
      : undefined;
  });
  config.addFilter(
    "relatedPosts",
    (posts, currentCategories, currentUrl, previousUrl, nextUrl) => {
      const categories = new Set(currentCategories || []);
      const candidates = [...posts]
        .filter(
          (post) =>
            post.url !== currentUrl &&
            (post.data.categories || []).some((name) => categories.has(name)),
        )
        .sort((a, b) => comparePostsAscending(b, a));
      const adjacent = new Set([previousUrl, nextUrl].filter(Boolean));
      return [
        ...candidates.filter((post) => !adjacent.has(post.url)),
        ...candidates.filter((post) => adjacent.has(post.url)),
      ].slice(0, 3);
    },
  );
  config.addFilter("json", (value) =>
    JSON.stringify(value).replace(/</g, "\\u003c"),
  );
  config.addFilter("searchData", (posts) =>
    posts.map((p) => ({
      title: inlineText(p.data.title),
      description: inlineText(p.data.description),
      ...(p.data.series ? { series: p.data.series, sequence: p.data.sequence } : {}),
      recordOrder: Number(p.data.recordOrder),
      url: p.url,
      date: new Date(p.date).toISOString().slice(0, 10),
      categories: p.data.categories || [],
      tags: p.data.tags || [],
      readingTime: Math.max(
        1,
        Math.ceil(strip(p.templateContent).length / 700),
      ),
      categoryLinks: (p.data.categories || []).map((name) => ({
        name,
        slug: categories.find((c) => c.name === name)?.slug,
      })),
      text: strip(p.templateContent),
    })),
  );
  config.on("eleventy.before", async () => {
    // Fail early on invalid metadata instead of silently losing posts from category pages.
    const { default: matter } = await import("gray-matter");
    const seenOrders = new Map();
    for (const file of fs
      .readdirSync("src/posts")
      .filter((f) => f.endsWith(".md"))) {
      const { data } = matter(fs.readFileSync(`src/posts/${file}`, "utf8"));
      if (
        !data.title ||
        !data.description ||
        !data.date ||
        Number.isNaN(new Date(data.date).getTime())
      )
        throw new Error(`${file}: title, description, date가 필요합니다.`);
      if (
        !Array.isArray(data.categories) ||
        !data.categories.length ||
        data.categories.some((c) => !categories.some((item) => item.name === c))
      )
        throw new Error(`${file}: categories를 확인하세요.`);
      if (
        !Array.isArray(data.tags) ||
        data.tags.some((t) => typeof t !== "string")
      )
        throw new Error(`${file}: tags 배열을 확인하세요.`);
      if (!data.draft) {
        if (!Number.isInteger(data.recordOrder) || data.recordOrder < 1)
          throw new Error(`${file}: 공개 글에는 양의 정수 recordOrder가 필요합니다.`);
        if (seenOrders.has(data.recordOrder))
          throw new Error(
            `${file}: recordOrder ${data.recordOrder}가 ${seenOrders.get(data.recordOrder)}와 중복됩니다.`,
          );
        seenOrders.set(data.recordOrder, file);
      }
    }
  });
  return {
    dir: {
      input: "src",
      output: "_site",
      includes: "_includes",
      data: "_data",
    },
    markdownTemplateEngine: false,
    htmlTemplateEngine: "njk",
    templateFormats: ["md", "njk"],
  };
}
