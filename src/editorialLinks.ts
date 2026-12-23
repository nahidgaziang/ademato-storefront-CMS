import { site } from "./seo/defaults"

// Reject control characters and backslashes consistently in previews and delivery.
const unsafeCharacters = /[\p{Cc}\\]/u

export function isEditorialLink(value: unknown): value is string {
  return (
    typeof value === "string" &&
    !unsafeCharacters.test(value) &&
    /^(https?:\/\/[^/?#\s]|mailto:.|tel:.|#|\/(?!\/))/i.test(value)
  )
}

export const linkMessage =
  "Enter a full address such as https://example.org, a page such as /shop, or an email or phone link."

// Delivery drops other addresses, so staff must hear about them before publishing.
export function isWritableLink(value: unknown) {
  return isEditorialLink(value) && !/\s/.test(value)
}

type LinkedArticle = { id?: number; slug?: string; live: boolean }

// Links chosen with the article picker store a document reference instead of a URL.
export function linkedArticle(fields: unknown): LinkedArticle | null {
  if (!fields || typeof fields !== "object") return null
  if (!("linkType" in fields) || fields.linkType !== "internal" || !("doc" in fields)) return null
  const { doc } = fields
  if (!doc || typeof doc !== "object" || !("relationTo" in doc) || doc.relationTo !== "posts")
    return null
  const value = "value" in doc ? doc.value : null
  if (!value || typeof value !== "object") return { id: Number(value) || undefined, live: false }
  const { id, slug, _status, archivedAt } = value as Record<string, unknown>
  return {
    id: Number(id) || undefined,
    slug: typeof slug === "string" && slug ? slug : undefined,
    live: _status === "published" && !archivedAt,
  }
}

export function linkAddress(fields: unknown) {
  if (fields && typeof fields === "object" && "linkType" in fields && fields.linkType === "internal") {
    const article = linkedArticle(fields)
    return article?.live && article.slug ? "/journal/" + article.slug : null
  }
  const url = fields && typeof fields === "object" && "url" in fields ? fields.url : null
  return isEditorialLink(url) ? url : null
}

export function destination(value: unknown, watch = false) {
  if (typeof value !== "string" || !value || value.length > 1000 || /\s/.test(value) || unsafeCharacters.test(value))
    return null
  if (!/^(\/(?!\/)|https:\/\/)/i.test(value)) return null
  try {
    const url = new URL(value, site)
    if (url.username || url.password || url.protocol !== "https:") return null
    const own = url.origin === site || url.origin === "https://adematowatches.com"
    if (watch)
      return own && /^\/watches\/[a-zA-Z0-9-]+\/?$/.test(url.pathname)
        ? url.pathname.replace(/\/$/, "")
        : null
    if (!own) return url.href
    if (url.pathname.startsWith("//") || /^\/(admin|api|preview)(\/|$)/i.test(url.pathname))
      return null
    return url.pathname + url.search + url.hash
  } catch {
    return null
  }
}

export function action(fields: unknown) {
  if (!fields || typeof fields !== "object" || !("blockType" in fields)) return null
  const watch = fields.blockType === "watchLink"
  if (!watch && fields.blockType !== "callToAction") return null
  const href = destination("href" in fields ? fields.href : null, watch)
  const label = "label" in fields && typeof fields.label === "string" ? fields.label.trim() : ""
  return href && label && label.length <= 100 ? { href, label, watch } : null
}
