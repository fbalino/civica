import test from "node:test";
import assert from "node:assert/strict";
import {
  articleSections,
  getAllPosts,
  headingId,
  openWithText,
  readingMinutes,
  resolveBlogSocialImage,
  getPostBySlug,
  type BlogPost,
} from "./blog";

function fixturePost(overrides: Partial<BlogPost>): BlogPost {
  return {
    slug: "zz-social-image-fixture",
    title: "Fixture Title",
    date: "2026-01-01",
    author: "Fixture Author",
    description: "desc",
    tags: [],
    coverImage: null,
    coverAlt: null,
    coverCaption: null,
    draft: false,
    content: "No placeholder here.",
    ...overrides,
  };
}

test("dedicated cover: resolves a real post's cover.webp to an absolute URL", () => {
  // backsliding-without-tanks ships a dedicated public/blog/<slug>/cover.webp.
  const post = getPostBySlug("backsliding-without-tanks");
  assert.ok(post, "expected the fixture blog post to exist");
  const social = resolveBlogSocialImage(post);
  assert.ok(social, "expected a resolved social image");
  assert.match(
    social.url,
    /^https:\/\/civicaatlas\.org\/blog\/backsliding-without-tanks\/cover\.webp$/,
  );
  assert.ok(social.alt.length > 0);
});

test("frontmatter fallback: coverImage becomes an absolute URL with its alt", () => {
  const social = resolveBlogSocialImage(
    fixturePost({
      coverImage: "/blog/somewhere/cover.webp",
      coverAlt: "A described cover",
    }),
  );
  assert.deepEqual(social, {
    url: "https://civicaatlas.org/blog/somewhere/cover.webp",
    alt: "A described cover",
  });
});

test("no resolvable cover: returns null (the page has no picture)", () => {
  const social = resolveBlogSocialImage(
    fixturePost({ coverImage: null, content: "Body with no image placeholder." }),
  );
  assert.equal(social, null);
});

test("alt falls back to the post title when no coverAlt/caption exists", () => {
  const social = resolveBlogSocialImage(
    fixturePost({ coverImage: "/blog/x/cover.webp", title: "My Post" }),
  );
  assert.equal(social?.alt, "My Post");
});

test("the contents of an article name its headings, with the anchors the article uses", () => {
  const sections = articleSections("Intro\n\n## The hybrid: *France* and [cohabitation](/x)\n\nText\n\n### Detail\n\n## Why");
  assert.deepEqual(sections, [
    { id: "the-hybrid-france-and-cohabitation", label: "The hybrid: France and cohabitation" },
    { id: "why", label: "Why" },
  ]);
  assert.equal(headingId("The hybrid: France and cohabitation"), sections[0].id);
});

test("every published article has its own anchors, none twice", () => {
  for (const post of getAllPosts()) {
    const ids = articleSections(post.content).map(({ id }) => id);
    assert.equal(new Set(ids).size, ids.length, post.slug);
    assert.ok(ids.every(Boolean), post.slug);
  }
});

test("an article opens with words when its first block is a picture", () => {
  const picture = "> **Image placeholder**\n> **Caption:** A seat.";
  assert.equal(openWithText([picture, "One.", "Two.", "Three."].join("\n\n")), ["One.", "Two.", picture, "Three."].join("\n\n"));
  const plain = "One.\n\n" + picture + "\n\nTwo.\n\nThree.";
  assert.equal(openWithText(plain), plain);
});

test("the prompts behind the pictures are not counted as reading time", () => {
  assert.equal(readingMinutes(Array(250).fill("word").join(" ")), 1);
  assert.equal(readingMinutes(`Short.\n\n> ${Array(900).fill("prompt").join(" ")}`), 1);
});
