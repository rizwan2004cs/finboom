import Image from "next/image"
import Link from "@/components/hover-link"
import { sanityClient, urlFor } from "@/lib/sanity"
import { BLOG_CATEGORY_LABELS } from "@/lib/blog/categories"

// Shared blog listing pieces (Sanity fetcher + cards), used by the public
// /blog page and the in-app /dashboard/blog page. `hrefBase` decides which
// shell a card links back into.

export type ListedPost = {
  _id: string
  title: string
  slug: { current: string }
  category?: string
  excerpt?: string
  mainImage?: { asset: { _ref: string } }
  publishedAt: string
}

export async function getListedPosts(): Promise<ListedPost[]> {
  return sanityClient.fetch(
    `*[_type == "post"] | order(publishedAt desc) {
      _id, title, slug, category, excerpt, mainImage, publishedAt
    }`
  )
}

/** One treatment for the category + date datum on every card: a single mono
 *  line, ink only. Accent is kept for the active filter, links and focus. */
function CardMeta({ post, dateStyle }: { post: ListedPost; dateStyle: "short" | "long" }) {
  const date = new Date(post.publishedAt).toLocaleDateString("en-IN", {
    year: "numeric",
    month: dateStyle === "long" ? "long" : "short",
    day: "numeric",
  })
  return (
    <p className="label-mono !text-ink-64">
      {post.category && (
        <>
          {BLOG_CATEGORY_LABELS[post.category] ?? post.category}
          <span aria-hidden="true"> · </span>
        </>
      )}
      <time dateTime={post.publishedAt}>{date}</time>
    </p>
  )
}

export function CardArtwork({ post, tall = false }: { post: ListedPost; tall?: boolean }) {
  const height = tall ? "h-full min-h-[220px]" : "h-48"
  // Round the artwork wrapper itself (matching the card's radius) rather than
  // relying on the card's overflow clipping. The featured (tall) card's
  // artwork sits on top on mobile but fills the left column on md, so its
  // rounded edge moves with it.
  const rounding = tall
    ? "rounded-t-[var(--radius)] md:rounded-tr-none md:rounded-l-[var(--radius)]"
    : "rounded-t-[var(--radius)]"
  if (post.mainImage) {
    return (
      <div className={`relative ${height} overflow-hidden ${rounding}`}>
        <Image
          src={urlFor(post.mainImage).width(600).height(400).url()}
          alt={post.title}
          fill
          className="object-cover"
        />
      </div>
    )
  }
  // No cover image: a ruled ledger field. The category and date live in the
  // card body, so the art carries no text of its own.
  return (
    <div
      aria-hidden
      className={`relative ${height} overflow-hidden ${rounding} bg-surface-sunken border-b border-ink-12`}
      style={{
        backgroundImage:
          "repeating-linear-gradient(to bottom, var(--ink-06) 0 1px, transparent 1px 15px)",
      }}
    />
  )
}

export function FeaturedPostCard({ post, hrefBase = "/blog" }: { post: ListedPost; hrefBase?: string }) {
  return (
    <Link
      href={`${hrefBase}/${post.slug.current}`}
      className="group liquid-glass mb-10 grid overflow-hidden md:grid-cols-2"
    >
      <CardArtwork post={post} tall />
      <div className="flex flex-col justify-center p-6 md:p-8">
        <CardMeta post={post} dateStyle="long" />
        <h2 className="mt-3 text-2xl md:text-3xl font-semibold tracking-tight leading-tight text-ink">
          {post.title}
        </h2>
        {post.excerpt && (
          <p className="mt-3 text-[15px] text-ink-64 line-clamp-3">
            {post.excerpt}
          </p>
        )}
      </div>
    </Link>
  )
}

export function PostCard({ post, hrefBase = "/blog" }: { post: ListedPost; hrefBase?: string }) {
  return (
    <Link
      href={`${hrefBase}/${post.slug.current}`}
      className="group liquid-glass overflow-hidden"
    >
      <CardArtwork post={post} />
      <div className="p-5">
        <CardMeta post={post} dateStyle="short" />
        <h2 className="mt-2 text-lg font-semibold text-ink line-clamp-2">
          {post.title}
        </h2>
        {post.excerpt && (
          <p className="mt-2 text-sm text-ink-64 line-clamp-2">
            {post.excerpt}
          </p>
        )}
      </div>
    </Link>
  )
}
