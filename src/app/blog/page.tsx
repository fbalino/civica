import type { Metadata } from "next";
import Link from "next/link";
import { blogPlate, getAllPosts, readingMinutes, resolvePostCover, type BlogPost } from "@/lib/blog";
import { LinkRows } from "@/components/editorial/LinkRows";
import { PageHeader } from "@/components/PageHeader";
import { Plate } from "@/components/Plate";
import { withOg } from "@/lib/og";
import { formatPublicDate } from "@/lib/i18n/presentation";
import { EmptyState } from "@/components/editorial/Notice";
import "@/app/styles/routes/record.css";

const SITE_URL = "https://civicaatlas.org";

export const metadata: Metadata = {
  title: "The Record",
  description:
    "Notes from the chambers — articles on governance, political systems, and the architecture of public life from the Civica desk.",
  alternates: { canonical: `${SITE_URL}/blog` },
  openGraph: withOg({
    title: "The Record · Civica Atlas",
    description:
      "Notes from the chambers — articles on governance, political systems, and the architecture of public life from the Civica desk.",
    url: `${SITE_URL}/blog`,
  }),
};

const LEDE = "Articles on governance, political systems, and the architecture of public life.";

/** Articles that keep their picture here. The older ones are a list; their pictures wait inside. */
const PICTURED = 4;

const when = (post: BlogPost, style: "long" | "short" = "short") => `${formatPublicDate(post.date, style)}, ${readingMinutes(post.content)} min`;

function Entry({ post, lead = false }: { post: BlogPost; lead?: boolean }) {
  const picture = blogPlate(resolvePostCover(post).image);
  return (
    <article className={lead ? "record-entry record-entry--lead" : "record-entry"}>
      <div>
        <h2>
          <Link href={`/blog/${post.slug}`}>{post.title}</Link>
        </h2>
        <p>{post.description}</p>
        <p className="record-entry__when">
          {post.author}, {when(post, lead ? "long" : "short")}
        </p>
      </div>
      {picture ? <Plate {...picture} priority={lead} sizes={lead ? "(max-width: 959px) 100vw, 56rem" : "(max-width: 640px) 100vw, (max-width: 1360px) 33vw, 28rem"} /> : null}
    </article>
  );
}

export default function BlogIndex() {
  const posts = getAllPosts();
  const [lead, ...others] = posts;
  const pictured = others.slice(0, PICTURED - 1);
  const older = others.slice(PICTURED - 1);

  return (
    <>
      <PageHeader title="The Record" display description={LEDE} />
      <div className="page">
        {lead ? (
          <>
            <Entry post={lead} lead />
            {pictured.length > 0 ? (
              <div className="record-row">
                {pictured.map((post) => (
                  <Entry key={post.slug} post={post} />
                ))}
              </div>
            ) : null}
            {older.length > 0 ? (
              <section className="editorial-section">
                <h2>Earlier</h2>
                <LinkRows
                  label="Earlier articles"
                  rows={older.map((post) => ({ href: `/blog/${post.slug}`, title: post.title, text: post.description, meta: when(post) }))}
                />
              </section>
            ) : null}
          </>
        ) : (
          <EmptyState title="No articles yet.">
            <p>Check back soon.</p>
          </EmptyState>
        )}
      </div>
    </>
  );
}
