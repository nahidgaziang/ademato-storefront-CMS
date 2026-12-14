import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { SubcategoryListing } from "../../../../components/journal/category-listing"
import { data, directory, listing, pageNumber } from "../../../content"
import { sectionMetadata } from "../../../seo"
import { Pages, Unavailable } from "../../../state"

type Props = {
  params: Promise<{ slug: string; sub: string }>
  searchParams: Promise<{ page?: string | string[] }>
}
async function resolve({ params, searchParams }: Props) {
  const { slug, sub } = await params
  const topics = await directory()
  if (!topics) return null
  const category = topics.items.find((c) => c.slug === slug)
  const child = category?.subcategories.find((s) => s.slug === sub)
  if (!category || !child) {
    if (!/^[a-z0-9-]{1,120}$/.test(slug) || !/^[a-z0-9-]{1,120}$/.test(sub)) notFound()
    // The reader follows only validated internal 308s. Keep outages distinct from 404s.
    return data<never>("categories/" + slug + "/" + sub)
  }
  return { category, child, topics, page: pageNumber((await searchParams).page) }
}
export async function generateMetadata(props: Props): Promise<Metadata> {
  const found = await resolve(props)
  return found ? sectionMetadata(found.category, found.page, found.child) : {}
}
export default async function SubcategoryPage(props: Props) {
  const found = await resolve(props)
  if (!found) return <Unavailable />
  const { category, child, page, topics } = found
  const result = await listing(page, category, child)
  if (!result) return <Unavailable />
  return (
    <>
      <SubcategoryListing
        category={category}
        sub={child}
        posts={result.items}
        journalCategories={topics.items}
      />
      <Pages page={page} total={result.totalPages} />
    </>
  )
}
