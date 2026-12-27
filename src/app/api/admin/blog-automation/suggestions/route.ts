import { NextResponse } from "next/server"
import { requireEditorRole } from "@/lib/blog/admin-auth"
import { getKeywordIdeas } from "@/lib/blog/trends"
import { BLOG_CATEGORY_LABELS } from "@/lib/blog/categories"
import type { BlogCategory } from "@/lib/blog/categories"

export const dynamic = "force-dynamic"

// GET /api/admin/blog-automation/suggestions - Trending topic ideas for the
// admin to queue: this month's seasonal angles plus live search autocomplete,
// per category. No model call, so it is free and fast.
export async function GET() {
  const denied = await requireEditorRole()
  if (denied) {
    return NextResponse.json({ error: denied.error }, { status: denied.status })
  }

  const categories = Object.keys(BLOG_CATEGORY_LABELS) as BlogCategory[]
  const results = await Promise.all(
    categories.map(async (category) => ({
      category,
      label: BLOG_CATEGORY_LABELS[category] ?? category,
      ideas: await getKeywordIdeas(category, new Date(), 6),
    }))
  )

  // A seasonal keyword is shared by every category; show each idea once.
  const seen = new Set<string>()
  const groups = results
    .map((g) => ({
      ...g,
      ideas: g.ideas.filter((i) => (seen.has(i) ? false : (seen.add(i), true))),
    }))
    .filter((g) => g.ideas.length > 0)

  return NextResponse.json({ groups })
}
