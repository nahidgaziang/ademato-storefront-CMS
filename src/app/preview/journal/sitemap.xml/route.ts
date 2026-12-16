import { staff, published } from "../../../../seo/published"
import { journal, resolveCopy } from "../../../../seo/defaults"

// The preview depends on the current staff session and live publication state.
export const dynamic = "force-dynamic"

const namespace = "http://www.sitemaps.org/schemas/sitemap/0.9"
const escape = (value: string) =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
const limit = 40000

export async function GET(request: Request) {
  const { payload, user } = await staff()
  const chunk = new URL(request.url).searchParams.get("part")
  if (chunk !== null && !/^[1-9]\d*$/.test(chunk)) return new Response(null, { status: 404 })
  const pageNumber = Number(chunk || 1)
  const topics = new Map<string, string>()
  function rememberTopic(url: string, ...dates: string[]) {
    const latest = [topics.get(url) || "", ...dates].sort().pop()!
    topics.set(url, latest)
  }
  let count = 0
  const rows: string[] = []
  function append(url: string, modified?: string) {
    const part = Math.floor(count++ / limit) + 1
    if (part !== pageNumber) return
    rows.push(
      "<url><loc>" +
        escape(url) +
        "</loc>" +
        (modified ? "<lastmod>" + escape(modified) + "</lastmod>" : "") +
        "</url>"
    )
  }
  for (let page = 1; ; page++) {
    const result = await payload.find({
      collection: "posts",
      user,
      overrideAccess: false,
      draft: false,
      depth: 1,
      page,
      limit: 200,
      sort: "id",
      where: {
        and: [published, { or: [{ noIndex: { equals: false } }, { noIndex: { exists: false } }] }],
      },
      select: {
        slug: true,
        canonicalURL: true,
        category: true,
        subcategory: true,
        publicModifiedAt: true,
        updatedAt: true,
      },
    })
    for (const doc of result.docs) {
      const { url, canonical } = resolveCopy(doc)
      if (url !== canonical) continue
      const modified = doc.publicModifiedAt || doc.updatedAt
      append(url, modified)
      if (doc.category && typeof doc.category === "object") {
        const section = journal + "/" + doc.category.slug
        rememberTopic(section, modified, doc.category.updatedAt)
        if (doc.subcategory && typeof doc.subcategory === "object")
          rememberTopic(
            section + "/" + doc.subcategory.slug,
            modified,
            doc.category.updatedAt,
            doc.subcategory.updatedAt
          )
      }
    }
    if (!result.hasNextPage) break
  }
  for (const [topic, modified] of [...topics].sort()) append(topic, modified)
  const parts = Math.max(1, Math.ceil(count / limit))
  if (pageNumber > parts) return new Response(null, { status: 404 })
  let xml = '<urlset xmlns="' + namespace + '">' + rows.join("") + "</urlset>"
  if (parts > 1 && !chunk) {
    const origin = new URL(process.env.CMS_ORIGIN || "http://localhost:3001").origin
    xml =
      '<sitemapindex xmlns="' +
      namespace +
      '">' +
      Array.from(
        { length: parts },
        (_, i) =>
          "<sitemap><loc>" +
          escape(origin + "/preview/journal/sitemap.xml?part=" + (i + 1)) +
          "</loc></sitemap>"
      ).join("") +
      "</sitemapindex>"
  }
  return new Response('<?xml version="1.0" encoding="UTF-8"?>' + xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "private, no-store",
    },
  })
}
