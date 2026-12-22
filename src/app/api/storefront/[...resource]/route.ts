import { timingSafeEqual } from "node:crypto"
import { readFile } from "node:fs/promises"
import path from "node:path"
import { getPayload, type Payload, type Where } from "payload"
import config from "@payload-config"
import { retired, relationshipID } from "../../../../collections/journal"
import { resolveCopy, journal } from "../../../../seo/defaults"
import { published } from "../../../../seo/published"
import { destination } from "../../../../collections/topicPaths"
import { revisions } from "../../../../cache/publication"
import {
  article,
  card,
  placement,
  topics,
  topicSearch,
  type Assets,
} from "../../../../storefront/serialize"
import { socialImage } from "../../../../storefront/social"

export const dynamic = "force-dynamic"
const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" }
const json = (data: unknown, status = 200) => Response.json(data, { status, headers })
const missing = () => json({ error: "Not found" }, 404)
const moved = (redirect: string) =>
  Response.json({ redirect }, { status: 308, headers: { ...headers, Location: redirect } })
const invalid = () => json({ error: "Invalid query" }, 400)
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function authorized(request: Request) {
  const secret = process.env.STOREFRONT_READ_TOKEN
  if (!secret || !/^[a-f0-9]{64}$/.test(secret)) return false
  const bearer = Buffer.from(request.headers.get("authorization") || "")
  const expected = Buffer.from("Bearer " + secret)
  return bearer.length === expected.length && timingSafeEqual(bearer, expected)
}

// This machine credential has no Payload session. These are fixed server-side
// queries, independent of caller-supplied filters, draft flags or staff cookies.
const live = { draft: false, overrideAccess: true, depth: 1 } as const
const fields = {
  title: true,
  slug: true,
  excerpt: true,
  category: true,
  subcategory: true,
  author: true,
  readingMinutes: true,
  coverImage: true,
  publishedAt: true,
  publicModifiedAt: true,
  updatedAt: true,
  content: true,
} as const

async function selectedCards(payload: Payload, ids: number[], exclude?: number) {
  const conditions: Where[] = [published]
  if (exclude) conditions.push({ id: { not_equals: exclude } })
  if (ids.length) conditions.push({ id: { in: ids } })
  const result = await payload.find({
    collection: "posts",
    ...live,
    where: { and: conditions },
    select: fields,
    limit: 2,
    sort: ["-publishedAt", "-id"],
  })
  const ordered = ids.length
    ? result.docs.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
    : result.docs
  return ordered.map((doc) => ({ id: doc.id, story: card(doc) }))
}

async function features(payload: Payload) {
  const config = await payload.findGlobal({ slug: "featured", depth: 0, overrideAccess: true })
  const ids = [config.lead, config.menu].map(relationshipID).filter((id): id is number => !!id)
  const choices = ids.length ? await selectedCards(payload, ids) : []
  const newest = choices.length < 2 ? (await selectedCards(payload, []))[0] : undefined
  const lead = choices.find((item) => item.id === config.lead)
  const menu = choices.find((item) => item.id === config.menu)
  return { lead: lead || newest, menu: menu || newest, selection: lead ? "manual" : "latest" }
}

async function listing(payload: Payload, query: URLSearchParams) {
  const where: Where[] = [published]
  for (const key of ["category", "subcategory"]) {
    const value = query.get(key)
    if (value !== null) {
      if (value.length > 120 || !slugPattern.test(value)) return invalid()
      where.push({ [key + ".slug"]: { equals: value } })
    }
  }
  const page = Number(query.get("page") ?? 1),
    limit = Number(query.get("limit") ?? 20)
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page > 100000 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50
  )
    return invalid()
  if (query.has("curated") && (query.get("curated") !== "1" || where.length !== 1)) return invalid()
  const slots = query.has("curated") ? await features(payload) : null
  if (slots?.lead) where.push({ id: { not_equals: slots.lead.id } })
  const result = await payload.find({
    collection: "posts",
    ...live,
    where: { and: where },
    sort: ["-publishedAt", "-id"],
    select: fields,
    page,
    limit,
  })
  const items = result.docs.map((doc) => card(doc))
  return json({
    items,
    page,
    total: result.totalDocs,
    totalPages: result.totalPages,
    ...(slots ? { lead: page === 1 ? slots.lead?.story : null, menu: slots.menu?.story } : {}),
  })
}

type Search = ReturnType<typeof topicSearch>

async function directory(payload: Payload, sitemap: boolean) {
  const categories = new Map<
    string,
    {
      slug: string
      name: string
      tagline?: string | null
      subcategories: ({ slug: string; name: string } & Partial<Search>)[]
    } & Partial<Search>
  >()
  const entries = new Map<string, string>()
  function remember(url: string, date: string) {
    if ((entries.get(url) || "") < date) entries.set(url, date)
  }
  for (let page = 1; ; page++) {
    const result = await payload.find({
      collection: "posts",
      ...live,
      where: published,
      sort: "id",
      limit: 200,
      page,
      select: {
        category: true,
        subcategory: true,
        slug: true,
        noIndex: true,
        canonicalURL: true,
        publicModifiedAt: true,
        updatedAt: true,
      },
    })
    for (const doc of result.docs) {
      const { category, subcategory } = topics(doc)
      if (sitemap) {
        const { url, canonical } = resolveCopy(doc)
        if (doc.noIndex || canonical !== url) continue
        const modified = doc.publicModifiedAt || doc.updatedAt
        remember(url, modified)
        if (category && typeof doc.category === "object") {
          const section = journal + "/" + category.slug
          const changed = doc.category.updatedAt > modified ? doc.category.updatedAt : modified
          remember(section, changed)
          if (subcategory && typeof doc.subcategory === "object")
            remember(
              section + "/" + subcategory.slug,
              doc.subcategory.updatedAt > changed ? doc.subcategory.updatedAt : changed
            )
        }
      } else if (category) {
        if (!categories.has(category.slug))
          categories.set(category.slug, {
            ...category,
            ...(doc.category && typeof doc.category === "object" ? topicSearch(doc.category) : {}),
            subcategories: [],
          })
        const children = categories.get(category.slug)!.subcategories
        if (subcategory && !children.some((item) => item.slug === subcategory.slug))
          children.push({
            ...subcategory,
            ...(doc.subcategory && typeof doc.subcategory === "object"
              ? topicSearch(doc.subcategory)
              : {}),
          })
      }
    }
    if (!result.hasNextPage) break
  }
  return json({
    items: sitemap
      ? [...entries].map(([url, lastModified]) => ({ url, lastModified }))
      : [...categories.values()],
  })
}

async function detail(payload: Payload, slug: string, assets?: Assets) {
  if (retired.has(slug)) return moved("/journal")
  const [record] = (
    await payload.find({
      collection: "journal-paths",
      depth: 0,
      limit: 1,
      where: { slug: { equals: slug } },
      select: { article: true },
    })
  ).docs
  if (!record || typeof record.article !== "number") {
    const target = !assets && await destination(payload, slug, published)
    return target ? moved(target) : missing()
  }
  const [doc] = (
    await payload.find({
      collection: "posts",
      ...live,
      limit: 1,
      where: { and: [published, { id: { equals: record.article } }] },
      select: {
        ...fields,
        related: true,
        gallery: true,
        noIndex: true,
        seoTitle: true,
        canonicalURL: true,
        metaDescription: true,
        socialAlt: true,
        socialImage: true,
        socialDescription: true,
        socialTitle: true,
      },
    })
  ).docs
  if (!doc) return missing()
  if (doc.slug !== slug) return moved("/journal/" + doc.slug)
  const story = article(doc, assets)
  if (assets) return json(null)
  const ids = (doc.related || [])
    .map(relationshipID)
    .filter((id): id is number => !!id && id !== doc.id)
  const related = await selectedCards(payload, ids, doc.id)
  return json({ ...story, related: related.map((item) => item.story) })
}

async function serve(request: Request, resource: string[]) {
  const [name, slug, key] = resource
  const query = new URL(request.url).searchParams
  const allowed =
    name === "journal" && !slug ? ["category", "subcategory", "page", "limit", "curated"] : []
  for (const field of query.keys())
    if (!allowed.includes(field) || query.getAll(field).length !== 1) return invalid()
  if (resource.length > 3 || resource.some((s) => s.length > 120 || !slugPattern.test(s)))
    return missing()
  const payload = await getPayload({ config })
  if (!slug) {
    if (name === "revisions") return json(await revisions(payload))
    if (name === "journal") return listing(payload, query)
    if (name === "featured") {
      const { lead, menu, selection } = await features(payload)
      return json({ article: lead?.story ?? null, menu: menu?.story ?? null, selection })
    }
    if (name === "categories" || name === "sitemap") return directory(payload, name === "sitemap")
    if (name === "placements") {
      const result = await payload.find({
        collection: "placements",
        ...live,
        where: { _status: { equals: "published" } },
        pagination: false,
        sort: "slot",
      })
      return json({ items: result.docs.map((doc) => placement(doc)) })
    }
    return missing()
  }
  if (!key) return name === "journal" ? detail(payload, slug) : missing()
  if (name === "categories") {
    const target = await destination(payload, slug + "/" + key, published)
    return target ? moved(target) : missing()
  }
  if (!/^[a-f0-9]{32}$/.test(key)) return missing()
  const assets: Assets = new Map()
  if (name === "journal") await detail(payload, slug, assets)
  else if (name === "placements") {
    const [slot] = (
      await payload.find({
        collection: "placements",
        ...live,
        limit: 1,
        where: {
          and: [{ slot: { equals: slug } }, { _status: { equals: "published" } }],
        },
      })
    ).docs
    if (slot) placement(slot, assets)
  }
  const file = assets.get(key)
  if (!file || path.basename(file.filename) !== file.filename) return missing()
  const bytes = file.social
    ? await socialImage(file.social)
    : await readFile(path.resolve("uploads", file.filename))
  if (!bytes) return missing()
  return new Response(new Uint8Array(bytes), {
    headers: { ...headers, "Content-Type": file.mimeType },
  })
}

export async function GET(request: Request, context: { params: Promise<{ resource: string[] }> }) {
  if (!authorized(request)) return json({ error: "Unauthorized" }, 401)
  try {
    return await serve(request, (await context.params).resource)
  } catch (error) {
    console.error("Published content read failed", error instanceof Error ? error.name : "unknown")
    return json({ error: "Content unavailable" }, 503)
  }
}
