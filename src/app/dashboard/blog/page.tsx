import { BlogCategoryFilter } from "@/app/blog/category-filter"
import { BlogSearchBox } from "@/app/blog/search-box"
import { BLOG_CATEGORY_LABELS } from "@/lib/blog/categories"
import {
  getListedPosts,
  FeaturedPostCard,
  PostCard,
} from "@/components/blog/post-cards"
import Link from "next/link"
import { BlogPagination } from "@/components/blog/pagination"
import { filterPosts, paginate, parsePage } from "@/lib/blog/listing"

// In-app blog listing: the same posts and cards as the public /blog page,
// rendered inside the dashboard shell so reading the blog doesn't feel like
// leaving the app. The public /blog stays as the SEO-indexed surface
// (/dashboard is disallowed in robots.ts).

export const revalidate = 60

export default async function DashboardBlogPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string; page?: string }>
}) {
  const posts = await getListedPosts()
  const { category: activeCategory, q, page: pageParam } = await searchParams
  const query = q?.trim().toLowerCase() ?? ""

  const categories = [...new Set(posts.map((p) => p.category).filter(Boolean))] as string[]

  const filteredPosts = filterPosts(posts, { category: activeCategory, q })

  const unfiltered = !activeCategory && !query
  const featuredPost = unfiltered && filteredPosts.length > 0 ? filteredPosts[0] : null
  const gridPosts = featuredPost ? filteredPosts.slice(1) : filteredPosts
  const paged = paginate(gridPosts, parsePage(pageParam))
  const showFeatured = featuredPost && paged.page === 1

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-ink">Blog</h1>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <BlogCategoryFilter
          categories={categories}
          labels={BLOG_CATEGORY_LABELS}
          active={activeCategory}
          q={q?.trim() || undefined}
          basePath="/dashboard/blog"
        />
        <BlogSearchBox initialQuery={q} basePath="/dashboard/blog" />
      </div>

      {filteredPosts.length === 0 ? (
        <p className="text-center py-16 text-ink-44">
          {query
            ? `No posts matching "${q}".`
            : activeCategory
              ? "No posts in this category."
              : "No posts yet. Check back soon!"}
          {(query || activeCategory) && (
            <>
              {" "}
              <Link href="/dashboard/blog" className="font-medium text-accent hover:opacity-80">
                Clear filters
              </Link>
            </>
          )}
        </p>
      ) : (
        <>
          {showFeatured && <FeaturedPostCard post={featuredPost} hrefBase="/dashboard/blog" />}
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {paged.items.map((post) => (
              <PostCard key={post._id} post={post} hrefBase="/dashboard/blog" />
            ))}
          </div>
          <BlogPagination
            paged={paged}
            basePath="/dashboard/blog"
            params={{ category: activeCategory, q: q?.trim() || undefined }}
          />
        </>
      )}
    </div>
  )
}
