export default {
  layout: "post.njk",
  eleventyComputed: {
    permalink: (data) =>
      data.draft ? false : data.permalink || `/posts/${data.page.fileSlug}/`,
  },
};
