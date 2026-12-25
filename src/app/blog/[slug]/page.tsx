import type { Metadata } from "next";
import { isValidElement } from "react";
import { notFound } from "next/navigation";
import { MDXRemote } from "next-mdx-remote/rsc";
import {
  articleSections,
  blogPlate,
  getAllSlugs,
  getAllPosts,
  getPostBySlug,
  headingId,
  openWithText,
  readingMinutes,
  slugifyCaption,
  resolveBlogImage,
  resolvePostCover,
  resolveBlogSocialImage,
} from "@/lib/blog";
import { AssemblyOfThree, ConstitutionsAdopted, VotesAndSeats } from "@/components/blog/figures";
import { Table } from "@/components/editorial/DataTable";
import { LinkRows } from "@/components/editorial/LinkRows";
import { MethodologyLayout } from "@/components/editorial/MethodologyLayout";
import { Plate } from "@/components/Plate";
import { ShareButtons } from "@/components/blog/ShareButtons";
import { withOg } from "@/lib/og";
import { JsonLd } from "@/lib/seo/json-ld";
import { buildArticle } from "@/lib/seo/jsonld";
import { formatPublicDate } from "@/lib/i18n/presentation";
import "@/app/styles/routes/record.css";

const SITE_URL = "https://civicaatlas.org";

export function generateStaticParams() {
  return getAllSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) return {};
  // The OG/social image must be the SAME cover the page renders (resolved from
  // dedicated cover → first-placeholder engraving → frontmatter), not the raw
  // frontmatter coverImage (usually null). withOg falls back to the site
  // default social image when there is no resolvable cover file.
  const social = resolveBlogSocialImage(post);
  return {
    title: post.title,
    description: post.description,
    alternates: { canonical: `${SITE_URL}/blog/${post.slug}` },
    openGraph: withOg({
      type: "article",
      title: `${post.title} · Civica Atlas`,
      description: post.description,
      url: `${SITE_URL}/blog/${post.slug}`,
      publishedTime: post.date,
      authors: [post.author],
      tags: post.tags,
      images: social ? [{ url: social.url, alt: social.alt }] : undefined,
    }),
  };
}

/** Flatten React children to plain text (for detecting placeholder blockquotes). */
function nodeText(node: React.ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join(" ");
  if (isValidElement(node))
    return nodeText((node.props as { children?: React.ReactNode }).children);
  return "";
}

function makeMdxComponents(slug: string, coverSlug: string | null) {
  return {
    // The page's own title is its only <h1>.
    h1: (props: React.ComponentProps<"h2">) => <h2 {...props} />,
    h2: ({ children }: React.ComponentProps<"h2">) => <h2 id={headingId(nodeText(children))}>{children}</h2>,
    blockquote: ({ children }: React.ComponentProps<"blockquote">) => {
      const text = nodeText(children);
      if (!/image placeholder|codex prompt/i.test(text)) return <blockquote>{children}</blockquote>;
      // An "Image placeholder" block holds the prompt and the caption of one
      // picture. The picture is found by its caption; until the file exists,
      // or when it already opens the page, nothing is shown here.
      const at = text.toLowerCase().lastIndexOf("caption:");
      const caption = at >= 0 ? text.slice(at + "caption:".length).trim() : "";
      const picture = coverSlug && slugifyCaption(caption) === coverSlug ? null : blogPlate(resolveBlogImage(slug, caption));
      return picture ? <Plate {...picture} caption={caption} /> : null;
    },
    Table,
    AssemblyOfThree,
    ConstitutionsAdopted,
    VotesAndSeats,
  };
}

function parsePipeTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

function isPipeTableSeparator(line: string): boolean {
  const cells = parsePipeTableRow(line);
  return (
    cells.length > 1 &&
    cells.every((cell) => /^:?-{3,}:?$/.test(cell))
  );
}

function escapeMdxText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/{/g, "&#x7B;")
    .replace(/}/g, "&#x7D;");
}

function renderBlogTable(lines: string[]): string {
  const [headerLine, , ...bodyLines] = lines;
  const headers = parsePipeTableRow(headerLine);
  const rows = bodyLines.map(parsePipeTableRow);

  return [
    "<Table>",
    "<thead>",
    "<tr>",
    ...headers.map((header) => `<th scope="col">${escapeMdxText(header)}</th>`),
    "</tr>",
    "</thead>",
    "<tbody>",
    ...rows.flatMap((row) => [
      "<tr>",
      ...headers.map(
        (_, index) => {
          const cell = escapeMdxText(row[index] ?? "");
          return index === 0 ? `<th scope="row">${cell}</th>` : `<td>${cell}</td>`;
        }
      ),
      "</tr>",
    ]),
    "</tbody>",
    "</Table>",
  ].join("\n");
}

function renderBlogPipeTables(content: string): string {
  const lines = content.split(/\r?\n/);
  const out: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const current = lines[i];
    const next = lines[i + 1];
    if (
      current?.trim().startsWith("|") &&
      next &&
      isPipeTableSeparator(next)
    ) {
      const tableLines = [current, next];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        tableLines.push(lines[i]);
        i++;
      }
      i--;
      out.push(renderBlogTable(tableLines));
      continue;
    }
    out.push(current);
  }

  return out.join("\n");
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) notFound();

  const others = getAllPosts().filter((p) => p.slug !== post.slug).slice(0, 3);

  // Skip the first picture in the text only when it already opens the page.
  const cover = resolvePostCover(post);
  const picture = blogPlate(cover.image);
  const coverSlug = cover.firstPlaceholderIsCover && cover.caption ? slugifyCaption(cover.caption) : null;

  // Article structured data. Author + publisher are the Civica Atlas
  // Organization (built by the shared helper). The image is the RESOLVED cover
  // (dedicated cover → first-placeholder engraving → frontmatter), made
  // absolute — not the raw frontmatter coverImage, which is often null.
  const articleJsonLd = buildArticle({
    headline: post.title,
    description: post.description,
    datePublished: post.date,
    // No separate modified date in frontmatter; buildArticle falls back to the
    // published date (i.e. "unchanged since publication"), not a fabricated one.
    url: `${SITE_URL}/blog/${post.slug}`,
    keywords: post.tags,
    image: cover.image ? `${SITE_URL}${cover.image}` : undefined,
  });

  return (
    <MethodologyLayout
      header={{
        title: post.title,
        description: post.description,
        breadcrumbs: [{ label: "The Record", href: "/blog" }, { label: post.title }],
        plate: picture ? { ...picture, caption: coverSubject(cover.caption) } : undefined,
        largePlate: true,
      }}
      facts={[<>By {post.author}</>, formatPublicDate(post.date, "long"), `${readingMinutes(post.content)} min read`]}
      items={articleSections(post.content)}
    >
      <JsonLd data={articleJsonLd} />
      <article className="record-prose">
        <MDXRemote source={renderBlogPipeTables(cover.firstPlaceholderIsCover ? post.content : openWithText(post.content))} components={makeMdxComponents(post.slug, coverSlug)} />
      </article>

      <footer className="record-end">
        <p>
          {post.author} contributes to The Record at Civica, covering governance, political systems, and the architecture
          of public life.
        </p>
        <ShareButtons url={`${SITE_URL}/blog/${post.slug}`} title={post.title} />
      </footer>

      {others.length > 0 ? (
        <section className="editorial-section">
          <h2>More from The Record</h2>
          <LinkRows
            rows={others.map((p) => ({ href: `/blog/${p.slug}`, title: p.title, text: p.description, meta: `${readingMinutes(p.content)} min` }))}
          />
        </section>
      ) : null}
    </MethodologyLayout>
  );
}

/** "Engraving · Civica Desk · The vacant seat" names its subject last. The plate itself says what kind of picture it is. */
const coverSubject = (caption: string | null) => caption?.split("·").at(-1)?.trim() || undefined;
