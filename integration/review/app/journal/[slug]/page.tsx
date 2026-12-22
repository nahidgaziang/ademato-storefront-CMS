import type { Metadata } from "next"
import Link from "../../link"
import Image from "../../journal-image"
import { ArrowLeft } from "lucide-react"
import { CategoryListing } from "../../../components/journal/category-listing"
import { categoryHref, subcategoryHref, position } from "../../catalog"
import { date as fmtDate, directory, detail, listing, pageNumber } from "../../content"
import { articleMetadata, sectionMetadata, StructuredData } from "../../seo"
import { Pages, Unavailable } from "../../state"
import { Body } from "../../body"
type Props = {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ page?: string | string[] }>
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params
  const topics = await directory()
  if (!topics) return {}
  const section = topics.items.find((t) => t.slug === slug)
  if (section) return sectionMetadata(section, pageNumber((await searchParams).page))
  const post = await detail(slug)
  return post ? articleMetadata(post) : {}
}

export default async function JournalPostPage({ params, searchParams }: Props) {
  const { slug } = await params
  const topics = await directory()
  if (!topics) return <Unavailable />
  const category = topics.items.find((t) => t.slug === slug)
  if (category) {
    const page = pageNumber((await searchParams).page)
    const result = await listing(page, category)
    if (!result) return <Unavailable />
    return (
      <>
        <CategoryListing category={category} items={result.items} />
        <Pages page={page} total={result.totalPages} />
      </>
    )
  }
  const post = await detail(slug)
  if (!post) return <Unavailable />
  const { related, category: cat, subcategory: sub } = post
  return (
    <main className="bg-background min-h-screen pb-20">
      <StructuredData post={post} />
      {/* ─── Editorial header ─────────────────────────────────────── */}
      <header className="mx-auto max-w-[760px] px-5 pt-10 pb-10 text-center lg:pt-16">
        <Link
          href="/journal"
          className="text-muted-foreground hover:text-foreground mb-10 inline-flex items-center gap-2 font-sans text-[12px] font-medium tracking-[0.18em] uppercase transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          The Journal
        </Link>

        {cat && (
          <p className="mb-5 text-balance font-sans text-[11px] font-medium tracking-[0.28em] uppercase">
            <Link
              href={categoryHref(cat)}
              className="text-gold-readable hover:text-foreground transition-colors"
            >
              {cat.name}
            </Link>
            {sub && (
              <>
                <span aria-hidden="true" className="text-gold-readable/60">
                  {" · "}
                </span>
                <Link
                  href={subcategoryHref(cat, sub)}
                  className="text-gold-readable hover:text-foreground transition-colors"
                >
                  {sub.name}
                </Link>
              </>
            )}
          </p>
        )}
        <h1 className="text-foreground text-balance font-serif text-[36px] leading-[1.05] font-light tracking-[-0.01em] md:text-[52px] lg:text-[60px]">
          {post.title}
        </h1>
        <p className="text-muted-foreground mx-auto mt-6 max-w-xl font-serif text-[20px] leading-[1.5] font-light italic lg:text-[22px]">
          {post.excerpt}
        </p>

        <div className="text-muted-foreground mt-8 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 font-sans text-xs tracking-wide">
          {post.author && <span className="max-sm:basis-full">{post.author}</span>}
          <span className="inline-flex items-center gap-3">
            {post.author && <span className="bg-border hidden h-3 w-px sm:block" aria-hidden="true" />}
            <time dateTime={post.publishedAt}>{fmtDate(post.publishedAt)}</time>
            <span className="bg-border h-3 w-px" aria-hidden="true" />
            <span>{post.readingMinutes} min read</span>
          </span>
        </div>
      </header>

      {/* ─── Hero image (framed + caption) ────────────────────────── */}
      {post.cover && (
        <figure className="mx-auto mb-14 max-w-[1100px] px-5 lg:mb-20 lg:px-8">
          <div className="relative aspect-[16/9] overflow-hidden rounded-[4px] bg-[#ECE7DF]">
            <Image
              src={post.cover.src}
              alt={post.cover.alt}
              width={post.cover.width}
              height={post.cover.height}
              style={position(post.cover)}
              fill
              priority
              sizes="(min-width: 1100px) 1036px, (min-width: 1024px) calc(100vw - 64px), calc(100vw - 40px)"
              className="object-cover"
            />
            <div className="pointer-events-none absolute inset-0 ring-1 ring-black/5 ring-inset" />
          </div>
          <figcaption className="text-muted-foreground mt-3 text-center font-sans text-[12px] font-light tracking-wide">
            {[post.cover.caption, post.cover.credit].filter(Boolean).join(" · ") ||
              (cat ? cat.name + " — Ademato archive" : "Ademato archive")}
          </figcaption>
        </figure>
      )}

      <Body post={post} />
      {/* ─── Continue reading ─────────────────────────────────────── */}
      {related.length > 0 && (
        <section className="mx-auto mt-20 max-w-[1100px] px-5 lg:px-8">
          <div className="border-border/70 mb-10 border-b pb-4">
            <h2 className="text-foreground font-serif text-[24px] font-light tracking-tight lg:text-[28px]">
              Continue reading
            </h2>
          </div>
          <div className="grid gap-x-12 gap-y-12 md:grid-cols-2">
            {related.map((p) => (
              <Link key={p.slug} href={`/journal/${p.slug}`} className="group block">
                {p.cover && (
                  <div className="relative aspect-[3/2] overflow-hidden rounded-[4px] bg-[#ECE7DF]">
                    <Image
                      src={p.cover.src}
                      alt={p.cover.alt}
                      width={p.cover.width}
                      height={p.cover.height}
                      style={position(p.cover)}
                      fill
                      sizes="(min-width: 1100px) 494px, (min-width: 768px) 45vw, calc(100vw - 40px)"
                      className="object-cover transition-transform duration-[1.2s] ease-out group-hover:scale-[1.04]"
                    />
                    <div className="pointer-events-none absolute inset-0 ring-1 ring-black/5 ring-inset" />
                  </div>
                )}
                <p className="text-gold-readable mt-5 font-sans text-[11px] font-medium tracking-[0.22em] uppercase">
                  {p.category?.name}
                </p>
                <h3 className="text-foreground mt-2 font-serif text-[23px] leading-[1.12] font-light tracking-[-0.005em] lg:text-[26px]">
                  <span className="from-gold-readable to-gold-readable bg-gradient-to-r bg-[length:0%_1px] bg-left-bottom bg-no-repeat pb-0.5 transition-[background-size] duration-400 group-hover:bg-[length:100%_1px]">
                    {p.title}
                  </span>
                </h3>
                <div className="text-muted-foreground mt-3 flex items-center gap-3 font-sans text-[12px] tracking-wide">
                  <span>{fmtDate(p.publishedAt)}</span>
                  <span className="bg-border h-3 w-px" aria-hidden="true" />
                  <span>{p.readingMinutes} min read</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* ─── Footer band ──────────────────────────────────────────── */}
      <section className="border-border/70 mx-auto mt-20 max-w-[1100px] border-t px-5 pt-10 lg:px-8">
        <div className="flex flex-col items-center justify-between gap-6 text-center sm:flex-row sm:text-left">
          <div>
            <p className="text-gold-readable mb-2 font-sans text-[11px] font-medium tracking-[0.24em] uppercase">
              Ademato
            </p>
            <p className="text-foreground font-serif text-[20px] font-light tracking-tight lg:text-[24px]">
              Source, sell, or trade your timepiece.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-center gap-4">
            <Link
              href="/concierge"
              className="inline-flex h-11 items-center justify-center rounded-[12px] bg-[#0B2A1E] px-6 font-sans text-[13px] font-medium tracking-wide text-[#F7F4EF] transition-colors hover:bg-[#0a261b]"
            >
              Concierge
            </Link>
            <Link
              href="/sell"
              className="border-border text-foreground hover:bg-foreground/5 inline-flex h-11 items-center justify-center rounded-[12px] border px-6 font-sans text-[13px] font-medium tracking-wide transition-colors"
            >
              Sell or Trade
            </Link>
          </div>
        </div>
      </section>
    </main>
  )
}
