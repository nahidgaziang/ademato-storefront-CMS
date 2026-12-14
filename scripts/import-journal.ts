import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { getPayload } from "payload"
import sharp from "sharp"
import config from "../src/payload.config"
import { retired } from "../src/collections/journal"
import type { Post } from "../src/payload-types"

type Block =
  | string
  | { type: "heading"; level: 2 | 3; text: string }
  | { type: "list"; ordered?: boolean; items: string[] }
type Story = {
  slug: string
  title: string
  excerpt: string
  category: string
  subcategory: string
  publishedAt: string
  image: string
  readingTime: string
  content: Block[]
  pullQuote?: string
  showFeaturedTimepiece?: boolean
}
type Topic = { slug: string; name: string }
type Section = Topic & { tagline: string; subcategories: Topic[] }

function body(blocks: Block[]): Post["content"] {
  const element = { version: 1, indent: 0, direction: "ltr" as const, format: "" as const }
  const text = (value: string) => ({
    type: "text",
    text: value,
    version: 1,
    detail: 0,
    mode: "normal",
    format: 0,
    style: "",
  })
  const children = blocks.map((block) => {
    if (typeof block === "string") return { ...element, type: "paragraph", children: [text(block)] }
    if (block.type === "heading" && [2, 3].includes(block.level)) {
      return { ...element, type: "heading", tag: "h" + block.level, children: [text(block.text)] }
    }
    assert.equal(block.type, "list", "Unsupported Journal block")
    return {
      ...element,
      type: "list",
      tag: block.ordered ? "ol" : "ul",
      listType: block.ordered ? "number" : "bullet",
      start: 1,
      children: block.items.map((item, i) => ({
        ...element,
        type: "listitem",
        value: i + 1,
        children: [text(item)],
      })),
    }
  })
  return { root: { ...element, type: "root", children } }
}

// Load only the trusted storefront checkout supplied to this local CLI.
const root = process.env.JOURNAL_STOREFRONT
assert(root && path.isAbsolute(root), "Set JOURNAL_STOREFRONT to the absolute storefront path.")
const load = (file: string) => import(pathToFileURL(path.join(root, file)).href)
const {
  journalPosts: stories,
  journalCategories: sections,
}: { journalPosts: Story[]; journalCategories: Section[] } = await load("src/lib/journal/posts.ts")
const { EDITORIAL_FEATURED: featured } = await load("src/lib/journal/featured.ts")
const rules = await (await load("next.config.mjs")).default.redirects()
for (const slug of retired) {
  const rule = rules.find((r: { source: string }) => r.source === "/journal/" + slug)
  assert(rule?.permanent && rule.destination === "/journal", "Check redirect for " + slug)
}
assert.equal(stories.length, 10)
assert.equal(new Set(stories.map((s) => s.slug)).size, 10)
assert.equal(new Set(stories.map((s) => s.image)).size, 10)
assert.equal(sections.length, 3)
assert.equal(sections.flatMap((s) => s.subcategories).length, 9)
assert(stories.some((s) => s.slug === featured.slug))

const write = process.env.JOURNAL_APPLY === "1"
// Payload treats even constructorOptions as an original-image transformation.
// Only this CLI omits it. The media hook still validates and decodes each file.
const importConfig = await config
const upload = importConfig.collections.find((c) => c.slug === "media")?.upload
assert(upload && typeof upload === "object")
delete upload.constructorOptions
const payload = await getPayload({ config: importConfig })
try {
  const email = process.env.JOURNAL_ADMIN_EMAIL
  assert(email, "Set JOURNAL_ADMIN_EMAIL to the administrator responsible for the import.")
  const [user] = (
    await payload.find({
      collection: "users",
      where: { email: { equals: email } },
      limit: 1,
      depth: 0,
    })
  ).docs
  assert(user?.role === "administrator", "An existing administrator is required.")
  const options = { user, overrideAccess: false, depth: 0, context: { journalImport: true } }
  // A staging seed must come from the original source, never a copy of a
  // working database containing review articles, test users or revisions.
  if (process.env.JOURNAL_STAGING_SEED === "1") {
    const allowed = new Set(stories.map((story) => "/journal/" + story.slug))
    for (const draft of [false, true]) {
      const result = await payload.find({
        ...options,
        collection: "posts",
        draft,
        pagination: false,
        select: { sourcePath: true, slug: true },
      })
      assert(
        result.docs.every(
          (post) =>
            post.sourcePath &&
            allowed.has(post.sourcePath) &&
            post.sourcePath === "/journal/" + post.slug
        ),
        "Staging seed blocked. Use a clean migrated database without local test articles or drafts."
      )
    }
  }
  const [author] = (
    await payload.find({
      ...options,
      collection: "authors",
      where: { slug: { equals: "ademato-editorial" } },
    })
  ).docs
  assert.equal(author?.name, "Ademato Editorial")
  const categories = (
    await payload.find({ ...options, collection: "categories", pagination: false })
  ).docs
  const topics = (
    await payload.find({ ...options, collection: "subcategories", pagination: false })
  ).docs
  for (const section of sections) {
    const category = categories.find((c) => c.slug === section.slug)
    assert(
      category && category.name === section.name && category.tagline === section.tagline,
      section.slug
    )
    for (const topic of section.subcategories) {
      assert(
        topics.some(
          (t) => t.slug === topic.slug && t.category === category.id && t.name === topic.name
        ),
        topic.slug
      )
    }
  }

  // Complete preflight before writing. A repeat run must never rewrite staff edits.
  const plan = []
  for (const story of stories) {
    assert.match(story.image, /^\/optimized\/journal-[a-z0-9-]+\.avif$/)
    assert.match(story.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/)
    assert(!retired.has(story.slug) && !categories.some((c) => c.slug === story.slug))
    assert(!story.pullQuote && !story.showFeaturedTimepiece, "Review additional placements first.")
    assert.match(story.readingTime, /^[1-9]\d* min read$/)
    const category = categories.find((c) => c.name === story.category)
    const topic = topics.find((t) => t.category === category?.id && t.name === story.subcategory)
    assert(category && topic, story.slug)
    const bytes = await readFile(path.join(root, "public", story.image))
    const image = await sharp(bytes).metadata()
    assert(image.format === "heif" && image.compression === "av1", story.image)
    const sourcePath = "/journal/" + story.slug
    const [media] = (
      await payload.find({
        ...options,
        collection: "media",
        where: { sourcePath: { equals: story.image } },
      })
    ).docs
    const data = {
      sourcePath,
      title: story.title,
      slug: story.slug,
      excerpt: story.excerpt,
      content: body(story.content),
      category: category.id,
      subcategory: topic.id,
      publishedAt: new Date(story.publishedAt).toISOString(),
      author: author.id,
      readingMinutes: parseInt(story.readingTime, 10),
      _status: "published" as const,
    }
    let exists = false
    for (const draft of [false, true]) {
      const matches = (
        await payload.find({
          ...options,
          collection: "posts",
          draft,
          where: { or: [{ sourcePath: { equals: sourcePath } }, { slug: { equals: story.slug } }] },
        })
      ).docs
      if (!matches.length) continue
      assert(
        matches.length === 1 && matches[0].sourcePath === sourcePath,
        "Slug already belongs to another article " + story.slug
      )
      exists = true
      assert(media, "Missing original cover " + story.image)
      for (const [key, value] of Object.entries({ ...data, coverImage: media.id })) {
        assert.deepEqual(
          matches[0][key as keyof Post],
          value,
          "Existing article differs. Review " + sourcePath + " field " + key
        )
      }
    }
    if (media) {
      assert(media.filename && media.alt === story.title, story.image)
      assert(
        bytes.equals(await readFile(path.join("uploads", media.filename))),
        "Cover changed. Review " + story.image
      )
    }
    plan.push({ data, media, bytes, story, exists })
  }

  let created = 0
  let uploaded = 0
  const initial = await payload.findGlobal({ ...options, slug: "featured" })
  const initialize = !initial.updatedAt && !initial.lead && !initial.menu
  for (const { data, media, bytes, story, exists } of plan) {
    if (exists || !write) continue
    const cover =
      media ??
      (await payload.create({
        ...options,
        collection: "media",
        data: { alt: story.title, sourcePath: story.image },
        file: {
          data: bytes,
          name: path.basename(story.image),
          size: bytes.length,
          mimetype: "image/avif",
        },
      }))
    if (!media) uploaded++
    assert(
      cover.filename && bytes.equals(await readFile(path.join("uploads", cover.filename))),
      "Original image changed during import " + story.image
    )
    await payload.create({
      ...options,
      collection: "posts",
      data: { ...data, coverImage: cover.id },
    })
    created++
  }
  // Preserve the two distinct original promotions by reference. Never reset
  // a staff selection (including an intentional return to automatic mode).
  if (write && initialize) {
    const pick = async (slug: string) => {
      const [doc] = (
        await payload.find({
          ...options,
          collection: "posts",
          draft: false,
          where: { sourcePath: { equals: "/journal/" + slug } },
          limit: 1,
        })
      ).docs
      assert(doc?._status === "published", slug)
      return doc.id
    }
    await payload.updateGlobal({
      ...options,
      slug: "featured",
      data: {
        lead: await pick(stories[0].slug),
        menu: await pick(featured.slug),
      },
    })
  }
  console.log({
    mode: write ? "apply" : "dry run",
    articles: plan.length,
    matched: plan.filter((item) => item.exists).length,
    newCovers: plan.filter((item) => !item.media).length,
    lead: stories[0].slug,
    initialize,
    created,
    uploaded,
    categories: sections.length,
    subcategories: sections.flatMap((s) => s.subcategories).length,
    redirects: retired.size,
    featured: featured.slug,
  })
} finally {
  await payload.destroy()
}
