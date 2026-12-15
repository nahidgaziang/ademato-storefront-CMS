import { Metadata } from "next"
import Link from "../link"
import Image from "../website-image"
import { ArrowRight } from "lucide-react"
import {
  directory,
  listing,
  placements,
  withArtwork,
  pageNumber,
  date as fmtDate,
} from "../content"
import { Pages, Unavailable } from "../state"
import { categoryHref, position, site } from "../catalog"
import { JournalPostCard } from "../../components/journal/post-card"
import { storefront } from "../../runtime/discovery"

const metadata: Metadata = {
  title: "Journal | Luxury Watch Insights & Stories | Ademato",
  description:
    "Reference guides, model breakdowns, and market analysis for the modern Rolex trade — published by Ademato for our wholesale partners.",
  openGraph: {
    title: "Journal | Ademato",
    description:
      "Reference guides, model breakdowns, and market analysis for the modern Rolex trade.",
    siteName: "Ademato",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Journal | Ademato",
    description:
      "Reference guides, model breakdowns, and market analysis for the modern Rolex trade.",
  },
}

type Props = { searchParams: Promise<{ page?: string | string[] }> }
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const page = pageNumber((await searchParams).page)
  const canonical = site + "/journal" + (page > 1 ? "?page=" + page : "")
  const photo = storefront.image(
    (await placements()).find((item) => item.slot === "journal-lead")?.image
  )
  const images = photo ? [photo] : []
  return {
    ...metadata,
    alternates: { canonical },
    openGraph: { ...metadata.openGraph, url: canonical, images },
    twitter: { ...metadata.twitter, images },
  }
}

export default async function JournalPage({ searchParams }: Props) {
  const page = pageNumber((await searchParams).page)
  const [topics, result, images] = await Promise.all([directory(), listing(page), placements()])
  if (!topics || !result) return <Unavailable />
  const { items: rest, total } = result
  const lead = withArtwork(result.lead, images, "journal-lead")
  const journalCategories = topics.items
  return (
    <main className="bg-background min-h-screen">
      {/* ─── Masthead ─────────────────────────────────────────────── */}
      <section className="border-border/70 border-b">
        <div className="mx-auto max-w-[1180px] px-5 pt-16 pb-12 text-center lg:px-8 lg:pt-24 lg:pb-16">
          <p className="text-gold-readable mb-6 font-sans text-[11px] font-medium tracking-[0.32em] uppercase">
            The Ademato Journal
          </p>
          <h1 className="text-foreground font-serif text-[15vw] leading-[0.9] font-light tracking-[-0.01em] sm:text-[88px] lg:text-[128px]">
            Journal
          </h1>
          <p className="text-muted-foreground mx-auto mt-7 max-w-xl font-sans text-[15px] leading-relaxed font-light lg:text-base">
            Field notes on collecting — investment guides, house perspectives, and the stories
            behind the references we live with.
          </p>

          {/* Category shelves */}
          <div className="mt-10 flex flex-wrap items-center justify-center gap-3 lg:gap-5">
            {journalCategories.map((category) => (
              <Link
                key={category.slug}
                href={categoryHref(category)}
                className="inline-flex h-12 items-center justify-center rounded-full bg-[#0B2A1E] px-8 font-serif text-[17px] font-light text-[#F7F4EF] transition-colors hover:bg-[#0a261b] lg:h-[52px] lg:px-10 lg:text-[19px]"
              >
                {category.name}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Lead feature ─────────────────────────────────────────── */}
      {lead && (
        <section className="border-border/70 border-b">
          <div className="mx-auto max-w-[1180px] px-5 py-14 lg:px-8 lg:py-20">
            <Link
              href={`/journal/${lead.slug}`}
              className={
                lead.cover
                  ? "group grid items-center gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16"
                  : "group mx-auto block max-w-2xl"
              }
            >
              {lead.cover && (
                <div className="relative aspect-[4/3] overflow-hidden rounded-[4px] bg-[#ECE7DF]">
                  <Image
                    placement="journal-lead"
                    src={lead.cover.src}
                    alt={lead.cover.alt}
                    intrinsicWidth={lead.cover.width}
                    style={position(lead.cover)}
                    fill
                    priority
                    sizes="(min-width: 1180px) 627px, (min-width: 1024px) 53vw, calc(100vw - 40px)"
                    className="object-cover transition-transform duration-[1.2s] ease-out group-hover:scale-[1.03]"
                  />
                  <div className="pointer-events-none absolute inset-0 ring-1 ring-black/5 ring-inset" />
                </div>
              )}

              <div>
                <p className="text-gold-readable mb-4 font-sans text-[11px] font-medium tracking-[0.24em] uppercase">
                  Featured · {lead.category?.name}
                </p>
                <h2 className="text-foreground font-serif text-[34px] leading-[1.06] font-light tracking-[-0.01em] md:text-[44px] lg:text-[52px]">
                  {lead.title}
                </h2>
                <p className="text-muted-foreground mt-5 max-w-prose font-sans text-[16px] leading-[1.7] font-light lg:text-[17px]">
                  {lead.excerpt}
                </p>
                <div className="text-muted-foreground mt-6 flex items-center gap-3 font-sans text-[12px] tracking-wide">
                  <span>{fmtDate(lead.publishedAt)}</span>
                  <span className="bg-border h-3 w-px" aria-hidden="true" />
                  <span>{lead.readingMinutes} min read</span>
                </div>
                <span className="text-foreground mt-8 inline-flex items-center gap-2 font-sans text-[13px] font-medium tracking-wide">
                  <span className="relative">
                    Read the story
                    <span className="bg-gold-readable absolute -bottom-1 left-0 h-px w-full origin-left scale-x-100 transition-transform duration-300 group-hover:scale-x-0" />
                  </span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
                </span>
              </div>
            </Link>
          </div>
        </section>
      )}

      {/* ─── Story list ───────────────────────────────────────────── */}
      <section className="mx-auto max-w-[1180px] px-5 py-14 lg:px-8 lg:py-20">
        <div className="border-border/70 mb-10 flex items-baseline justify-between border-b pb-4">
          <h2 className="text-foreground font-serif text-[24px] font-light tracking-tight lg:text-[28px]">
            More from the Journal
          </h2>
          <span className="text-muted-foreground font-sans text-[11px] font-medium tracking-[0.2em] uppercase">
            {total} {total === 1 ? "Story" : "Stories"}
          </span>
        </div>

        <div className="grid gap-x-12 gap-y-14 md:grid-cols-2">
          {rest.map((post) => (
            <JournalPostCard
              key={post.slug}
              post={post}
              kicker={post.category?.name}
              imageSizes="(min-width: 1180px) 355px, (min-width: 1024px) 29vw, (min-width: 768px) 45vw, calc(100vw - 40px)"
            />
          ))}
        </div>
        {!total && !lead && <p>New stories are coming soon.</p>}
        <Pages page={page} total={result.totalPages} />
      </section>
      {/* ─── Closing band ─────────────────────────────────────────── */}
      <section className="border-border/70 border-t">
        <div className="mx-auto max-w-[1180px] px-5 py-16 text-center lg:px-8 lg:py-24">
          <p className="text-gold-readable mb-5 font-sans text-[11px] font-medium tracking-[0.28em] uppercase">
            Curated for collectors
          </p>
          <h2 className="text-foreground mx-auto max-w-2xl font-serif text-[30px] leading-[1.1] font-light tracking-tight lg:text-[42px]">
            Looking for a specific reference?
          </h2>
          <p className="text-muted-foreground mx-auto mt-5 max-w-lg font-sans text-[15px] leading-relaxed font-light lg:text-base">
            Our specialists source vintage and modern pieces worldwide — authenticated, documented,
            and delivered with white-glove care.
          </p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/concierge"
              className="inline-flex h-12 items-center justify-center rounded-[12px] bg-[#0B2A1E] px-8 font-sans text-[14px] font-medium tracking-wide text-[#F7F4EF] transition-colors hover:bg-[#0a261b]"
            >
              Speak to a Concierge
            </Link>
            <Link
              href="/shop"
              className="text-foreground group inline-flex items-center gap-2 font-sans text-[14px] font-medium tracking-wide"
            >
              <span className="relative">
                Browse the Collection
                <span className="bg-gold-readable absolute -bottom-1 left-0 h-px w-0 transition-all duration-300 group-hover:w-full" />
              </span>
              <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
            </Link>
          </div>
        </div>
      </section>
    </main>
  )
}
