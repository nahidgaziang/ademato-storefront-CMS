import "server-only"
import type { Placement } from "./website-image"
import { cache } from "react"
import { unstable_cache } from "next/cache"
import { dataTag, validTag } from "../runtime/policy"
import type { Category, Topic, MenuCard } from "./catalog"
import { notFound, permanentRedirect } from "next/navigation"

export async function read(path: string) {
  const token = process.env.STOREFRONT_READ_TOKEN
  const origin = process.env.CMS_API_ORIGIN || "http://127.0.0.1:3001"
  if (!token || !/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(origin))
    throw Error("Invalid review configuration.")
  return fetch(origin + "/api/storefront/" + path, {
    headers: { Authorization: "Bearer " + token },
    redirect: "manual",
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
  })
}

// Read the committed revisions once per render. A delayed webhook or a cache
// fill racing an unpublish cannot make the next render reuse withdrawn data.
const revisions = cache(async (): Promise<Record<string, string>> => {
  const response = await read("revisions")
  if (!response.ok) throw Error("Publication state unavailable")
  return response.json()
})

async function publishedJSON(path: string) {
  const response = await read(path)
  if (!response.ok) throw response
  return response.json()
}

export async function data<T>(path: string): Promise<T | null> {
  const tag = dataTag(path)
  try {
    if (!validTag(tag)) return await publishedJSON(path)
    const state = await revisions().catch(() => null)
    if (!state) return await publishedJSON(path)
    const revision = state[tag] ?? "initial"
    return await unstable_cache(
      publishedJSON,
      ["editorial-v1", process.env.CMS_API_ORIGIN || "http://127.0.0.1:3001", revision],
      { tags: [tag], revalidate: 120 }
    )(path)
  } catch (error) {
    const response = error instanceof Response ? error : null
    if (response?.status === 404) notFound()
    if (response?.status === 308) {
      const url = response.headers.get("location")
      if (url && /^\/journal(\/[a-z0-9-]+){0,2}$/.test(url)) permanentRedirect(url)
    }
    return null
  }
}

export type ImageData = {
  src: string
  alt: string
  width?: number
  height?: number
  caption?: string
  credit?: string
  focalX: number
  focalY: number
}
export type Card = {
  title: string
  slug: string
  excerpt: string
  author: string | null
  category: Topic | null
  subcategory: Topic | null
  modifiedAt: string
  cover: ImageData | null
  readingMinutes: number
  publishedAt: string
}
export type Block = {
  type: string
  tag?: string
  href?: string
  newTab?: boolean
  start?: number
  label?: string
  watch?: boolean
  colSpan?: number
  rowSpan?: number
  header?: boolean
  format?: number
  text?: string
  image?: ImageData
  children?: Block[]
}
export type Story = Card & {
  content: Block[]
  gallery: ImageData[]
  related: Card[]
  seo: {
    title: string
    description: string
    url: string
    canonical: string
    socialTitle: string
    socialDescription: string
    noIndex: boolean
    socialImage: ImageData | null
  }
}
export type Listing = { items: Card[]; total: number; totalPages: number; lead?: Card | null }
// Keep the storefront shelf order and append any new CMS topics.
export const directory = cache(async () => {
  const topics = await data<{ items: Category[] }>("categories")
  const order = [
    "know-your-rolex",
    "inside-the-watch",
    "the-market",
    "reference-guides",
    "model-guides",
    "the-details",
    "the-rolex-story",
    "creating-icons",
    "understanding-movements",
    "market-updates",
    "trends-and-analysis",
    "understanding-watch-collecting",
  ]
  const rank = (t: Topic) => (order.includes(t.slug) ? order.indexOf(t.slug) : order.length)
  const compare = (a: Topic, b: Topic) => rank(a) - rank(b)
  topics?.items.sort(compare)
  for (const category of topics?.items ?? []) category.subcategories.sort(compare)
  return topics
})
export const placements = cache(
  async () => (await data<{ items: Placement[] }>("placements"))?.items ?? []
)

// An explicit promotion can also illustrate a story with no article cover.
export function withArtwork<T extends MenuCard>(
  story: T | null | undefined,
  items: Placement[],
  slot: string
) {
  if (!story || story.cover) return story
  const image = items.find((item) => item.slot === slot)?.image
  return image && !image.original ? { ...story, cover: image } : story
}
export const menu = cache(() => data<{ menu: MenuCard | null }>("featured"))
export const detail = cache((slug: string) => {
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) notFound()
  return data<Story>("journal/" + slug)
})
export function pageNumber(value?: string | string[]) {
  if (value === undefined) return 1
  if (typeof value !== "string" || !/^[1-9]\d{0,5}$/.test(value) || Number(value) > 100000)
    notFound()
  return Number(value)
}
export async function listing(page: number, category?: Category, sub?: Topic) {
  const query = new URLSearchParams({ page: String(page), limit: "20" })
  if (category) query.set("category", category.slug)
  else query.set("curated", "1")
  if (sub) query.set("subcategory", sub.slug)
  const result = await data<Listing>("journal?" + query)
  if (result && page > 1 && page > result.totalPages) notFound()
  return result
}
export function date(value: string) {
  return new Date(value).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  })
}
