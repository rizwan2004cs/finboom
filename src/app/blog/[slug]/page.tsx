import { sanityClient, urlFor } from "@/lib/sanity"
import Image from "next/image"
import Link from "@/components/hover-link"
import { ThemeToggle } from "@/components/theme-toggle"
import { notFound } from "next/navigation"
import type { Metadata } from "next"
import { ArticleToc, ReadingProgress } from "@/components/blog/article-toc"
import { ShareButton } from "./share-button"
import { ArticleSources, formatArticleDate } from "@/components/blog/article-sources"
import { getUpdatedDate } from "@/lib/blog/article-sources"
import { BLOG_CATEGORY_LABELS } from "@/lib/blog/categories"
import { SITE_URL, SITE_NAME, absoluteUrl } from "@/lib/site"
import {
  getPost,
  getRelatedPosts,
  countBodyWords,
  PostBody,
} from "@/components/blog/post-content"

// Re-exported for the /blog/preview page, which renders drafts with the same
// component map.
export { portableTextComponents } from "@/components/blog/post-content"

const CATEGORY_LABELS = BLOG_CATEGORY_LABELS

// Without this, edits in Sanity (such as tax corrections) only show after a deploy.
export const revalidate = 3600

export async function generateStaticParams() {
  const posts = await sanityClient.fetch<{ slug: { current: string } }[]>(
    `*[_type == "post"]{ slug }`
  )
  return posts.map((post) => ({ slug: post.slug.current }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const post = await getPost(slug)
  if (!post) return { title: "Post Not Found" }

  const seoTitle = post.metaTitle?.trim() || post.title
  const seoDescription =
    post.metaDescription?.trim() || post.excerpt || `Read "${post.title}" on FinBoom Blog`
  const ogImage = post.mainImage
    ? [urlFor(post.mainImage).width(1200).height(630).url()]
    : undefined

  return {
    title: seoTitle,
    description: seoDescription,
    ...(post.keywords?.length ? { keywords: post.keywords } : {}),
    alternates: {
      canonical: `/blog/${post.slug.current}`,
    },
    openGraph: {
      title: seoTitle,
      description: seoDescription,
      type: "article",
      publishedTime: post.publishedAt,
      ...(post.updatedAt ? { modifiedTime: post.updatedAt } : {}),
      url: `/blog/${post.slug.current}`,
      ...(ogImage ? { images: ogImage } : {}),
    },
    twitter: {
      card: ogImage ? "summary_large_image" : "summary",
      title: seoTitle,
      description: seoDescription,
      ...(ogImage ? { images: ogImage } : {}),
    },
  }
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const post = await getPost(slug)

  if (!post) notFound()

  const updatedDate = getUpdatedDate(post.publishedAt, post.updatedAt)
  const relatedPosts = await getRelatedPosts(slug, post.category)
  const wordCount = countBodyWords(post.body)
  const readingMinutes = Math.max(1, Math.round(wordCount / 200))
  const postUrl = absoluteUrl(`/blog/${post.slug.current}`)

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.metaDescription?.trim() || post.excerpt,
    datePublished: post.publishedAt,
    dateModified: post.updatedAt || post.publishedAt,
    url: postUrl,
    mainEntityOfPage: postUrl,
    inLanguage: "en-IN",
    wordCount,
    ...(post.category && { articleSection: CATEGORY_LABELS[post.category] || post.category }),
    ...(post.keywords?.length && { keywords: post.keywords.join(", ") }),
    ...(post.mainImage && {
      image: urlFor(post.mainImage).width(1200).height(630).url(),
    }),
    author: {
      "@type": "Organization",
      name: SITE_NAME,
      url: SITE_URL,
    },
    publisher: {
      "@type": "Organization",
      name: SITE_NAME,
      url: SITE_URL,
    },
  }

  return (
    <div className="min-h-screen bg-paper">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <header>
        <nav className="sticky top-0 z-50 glass-elevated border-b border-ink-12">
          <div className="max-w-[1200px] mx-auto px-6 lg:px-10 h-14 flex items-center justify-between">
            <Link href="/" className="text-[22px] font-bold tracking-[-0.5px] text-ink">
              FinBoom
            </Link>
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <ShareButton title={post.title} text={post.excerpt} />
              <Link href="/blog" className="text-[15px] font-medium text-ink px-3 py-1.5 rounded-xl hover:bg-ink-06 active:scale-95 transition duration-200">
                Blog
              </Link>
            </div>
          </div>
        </nav>
      </header>

      <ReadingProgress />
      <ArticleToc variant="marker" />
      <article className="mx-auto w-full max-w-[720px] px-6 py-16">
        {/* Category + Date */}
        <div className="flex items-center gap-3 mb-6">
          {post.category && (
            <span className="text-xs font-medium text-ink-64 uppercase tracking-wider font-mono">
              {CATEGORY_LABELS[post.category] || post.category}
            </span>
          )}
          <span className="text-ink-44">·</span>
          <time className="text-xs text-ink-44 font-mono" dateTime={updatedDate ?? post.publishedAt}>
            {updatedDate && "Updated "}
            {formatArticleDate(updatedDate ?? post.publishedAt)}
          </time>
          <span className="text-ink-44">·</span>
          <span className="text-xs text-ink-44 font-mono">
            {readingMinutes} min read
          </span>
        </div>

        {/* Title */}
        <div className="relative">
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-ink leading-tight">
            {post.title}
          </h1>
        </div>

        {post.excerpt && (
          <p className="mt-5 max-w-[60ch] text-[20px] leading-[1.6] text-ink">
            {post.excerpt}
          </p>
        )}

        {/* Hero image */}
        {post.mainImage && (
          <div className="mt-8 rounded-xl overflow-hidden">
            <Image
              src={urlFor(post.mainImage).width(1440).height(810).url()}
              alt={post.title}
              width={1440}
              height={810}
              className="w-full"
              priority
            />
          </div>
        )}

        {/* Reading furniture: scannable structure and a sense of length,
            the two things a wall of prose does not give a reader. */}
        <ArticleToc />

        <div id="article-body">
          <PostBody body={post.body} />
        </div>

        <ArticleSources post={post} />

        {/* Related posts */}
        {relatedPosts.length > 0 && (
          <section className="mt-16">
            <h2 className="text-xl font-bold text-ink">Keep reading</h2>
            <ul className="mt-4 divide-y divide-ink-12 border-y border-ink-12">
              {relatedPosts.map((related) => (
                <li key={related.slug}>
                  <Link
                    href={`/blog/${related.slug}`}
                    className="group flex min-h-11 items-baseline justify-between gap-4 py-3 text-ink transition-colors hover:text-accent"
                  >
                    <span className="text-[15px] font-medium leading-snug">{related.title}</span>
                    {related.category && (
                      <span className="label-mono shrink-0 !text-ink-64">
                        {CATEGORY_LABELS[related.category] || related.category}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Back to blog */}
        <div className="mt-12">
          <Link
            href="/blog"
            className="text-sm text-accent hover:opacity-80 transition-opacity font-medium"
          >
            ← Back to all posts
          </Link>
        </div>
      </article>
    </div>
  )
}
