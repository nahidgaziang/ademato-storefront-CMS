import { site } from "./seo/defaults"

export function destination(value: unknown, watch = false) {
  if (typeof value !== "string" || !value || value.length > 1000 || /[\s\\\x00-\x1f]/.test(value))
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
