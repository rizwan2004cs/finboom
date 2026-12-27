import { sanityClient, urlFor } from "@/lib/sanity"
import { headingSlug, nodeText } from "@/lib/blog/slug"
import { PortableText } from "@portabletext/react"
import Image from "next/image"
import MermaidDiagram from "@/components/mermaid-diagram"
import { ZoomableImage } from "@/app/blog/[slug]/zoomable-image"
import { SafeExternalImage } from "@/app/blog/[slug]/safe-external-image"

// Shared blog-post rendering: Sanity fetchers, reading-time helpers, and the
// PortableText component map. Used by BOTH the public /blog/[slug] page and
// the in-app /dashboard/blog/[slug] reader so the article body renders
// identically in either shell.

export type Post = {
  _id: string
  title: string
  slug: { current: string }
  category: string
  excerpt: string
  metaTitle?: string
  metaDescription?: string
  keywords?: string[]
  mainImage?: { asset: { _ref: string } }
  body: Array<Record<string, unknown>>
  publishedAt: string
  updatedAt?: string
}

export async function getPost(slug: string): Promise<Post | null> {
  return sanityClient.fetch(
    `*[_type == "post" && slug.current == $slug][0] {
      _id, title, slug, category, excerpt, metaTitle, metaDescription, keywords,
      mainImage, body, publishedAt, "updatedAt": _updatedAt
    }`,
    { slug }
  )
}

export type RelatedPost = {
  title: string
  slug: string
  excerpt?: string
  publishedAt: string
  category?: string
}

export async function getRelatedPosts(
  slug: string,
  category: string | undefined
): Promise<RelatedPost[]> {
  // Same-category posts first, then newest others to fill up to 3.
  return sanityClient.fetch(
    `*[_type == "post" && slug.current != $slug] {
      title, "slug": slug.current, excerpt, publishedAt, category,
      "sameCategory": category == $category
    } | order(sameCategory desc, publishedAt desc)[0...3]`,
    { slug, category: category ?? "" }
  )
}

export function countBodyWords(body: Array<Record<string, unknown>>): number {
  let words = 0
  for (const block of body) {
    if (block._type !== "block" || !Array.isArray(block.children)) continue
    for (const child of block.children as Array<{ text?: string }>) {
      if (child.text) words += child.text.split(/\s+/).filter(Boolean).length
    }
  }
  return words
}

// Average adult reading speed ~200 wpm.
export function estimateReadingMinutes(body: Array<Record<string, unknown>>): number {
  return Math.max(1, Math.round(countBodyWords(body) / 200))
}

export const portableTextComponents = {
  types: {
    image: ({ value }: { value: { alt?: string } }) => {
      const src = urlFor(value).width(1200).url()
      return (
        <ZoomableImage src={src} alt={value.alt || ""}>
          <div className="my-10 rounded-xl overflow-hidden border border-ink-12">
            <Image
              src={src}
              alt={value.alt || ""}
              width={1200}
              height={675}
              className="w-full"
            />
          </div>
        </ZoomableImage>
      )
    },
    externalImage: ({ value }: { value: { url: string; alt?: string } }) => (
      <SafeExternalImage url={value.url} alt={value.alt || ""} />
    ),
    mermaid: ({ value }: { value: { code: string } }) => (
      <MermaidDiagram code={value.code} zoomable />
    ),
    callout: ({ value }: { value: { items?: string[] } }) => {
      const items = value.items ?? []
      if (items.length === 0) return null
      return (
        <aside className="my-10 rounded-xl border border-ink-12 bg-surface-sunken p-5 md:p-6">
          <p className="label-mono !text-accent mb-3">
            Key takeaways
          </p>
          <ul className="space-y-2.5">
            {items.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-[15px] leading-relaxed text-ink">
                <svg className="w-5 h-5 mt-0.5 shrink-0 text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </aside>
      )
    },
    table: ({ value }: { value: { rows: Array<{ isHeader: boolean; cells: Array<{ text: string }> }> } }) => (
      <div className="my-6 overflow-x-auto rounded-xl border border-black/[0.08] dark:border-white/[0.08]">
        <table className="w-full text-sm">
          {value.rows.filter(r => r.isHeader).length > 0 && (
            <thead>
              {value.rows.filter(r => r.isHeader).map((row, ri) => (
                <tr key={ri} className="bg-surface-sunken">
                  {row.cells.map((cell, ci) => (
                    <th key={ci} className="px-4 py-2.5 text-left font-semibold text-ink border-b border-black/[0.08] dark:border-white/[0.08]">
                      {cell.text}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
          )}
          <tbody>
            {value.rows.filter(r => !r.isHeader).map((row, ri) => (
              <tr key={ri} className="border-b last:border-b-0 border-black/[0.06] dark:border-white/[0.06]">
                {row.cells.map((cell, ci) => (
                  <td key={ci} className="px-4 py-2.5 text-ink-64">
                    {cell.text}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ),
  },
  block: {
    h2: ({ children }: { children?: React.ReactNode }) => (
      <h2
        id={headingSlug(nodeText(children))}
        className="font-sans text-[26px] font-semibold tracking-tight text-ink mt-14 mb-4 pt-6 border-t border-ink-12 scroll-mt-24"
      >
        {children}
      </h2>
    ),
    h3: ({ children }: { children?: React.ReactNode }) => (
      <h3
        id={headingSlug(nodeText(children))}
        className="font-sans text-[19px] font-semibold tracking-tight text-ink mt-9 mb-2.5 scroll-mt-24"
      >
        {children}
      </h3>
    ),
    normal: ({ children }: { children?: React.ReactNode }) => (
      <p className="mb-4 text-ink-64 leading-relaxed">
        {children}
      </p>
    ),
    blockquote: ({ children }: { children?: React.ReactNode }) => (
      <blockquote className="my-10 border-y border-ink-12 py-6">
        <p className="font-sans text-[22px] leading-snug tracking-tight text-ink max-w-[46ch]">
          {children}
        </p>
      </blockquote>
    ),
  },
  marks: {
    link: ({
      children,
      value,
    }: {
      children: React.ReactNode
      value?: { href: string }
    }) => (
      <a
        href={value?.href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-accent underline underline-offset-2 hover:opacity-80"
      >
        {children}
      </a>
    ),
    code: ({ children }: { children?: React.ReactNode }) => (
      <code className="prose-code font-mono text-[0.85em] tracking-tight text-ink bg-ink-06 rounded-[3px] px-[0.28em] py-0">
        {children}
      </code>
    ),
  },
  list: {
    bullet: ({ children }: { children?: React.ReactNode }) => (
      <ul className="pl-0 mb-4 space-y-2 text-ink-64 list-none">
        {children}
      </ul>
    ),
    number: ({ children }: { children?: React.ReactNode }) => (
      <ol className="list-decimal pl-6 mb-4 space-y-1 text-ink-64">
        {children}
      </ol>
    ),
  },
  listItem: {
    number: ({ children }: { children?: React.ReactNode }) => <li className="pl-1">{children}</li>,
    bullet: ({ children }: { children?: React.ReactNode }) => {
      const text = String(children ?? "");
      const hasCheck = text.includes("✅");
      if (hasCheck) {
        return (
          <li className="flex items-start gap-2.5">
            <svg className="w-5 h-5 mt-0.5 shrink-0 text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>{text.replace(/\s*✅\s*/g, "")}</span>
          </li>
        );
      }
      return <li className="flex items-start gap-2.5"><span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-current shrink-0" /><span>{children}</span></li>;
    },
  },
}

export function PostBody({ body }: { body: Array<Record<string, unknown>> }) {
  return (
    // DESIGN.md §3: Source Serif 4 is the reading face, and this is the
    // only surface in the product allowed to use it. The article column
    // (720px) is the measure: prose, images, diagrams, tables and callouts
    // all share its edges (about 80 characters a line at 17px).
    <div className="mt-10 prose-lg font-serif text-[17px] leading-[1.7]">
      {/* @ts-expect-error - PortableText component typing is complex */}
      <PortableText value={body} components={portableTextComponents} />
    </div>
  )
}
