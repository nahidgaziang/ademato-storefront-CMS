import type { Card, ImageData } from "./content"

export const site = "https://www.adematowatches.com"
export type Topic = { name: string; slug: string }
export type Category = Topic & { tagline?: string | null; subcategories: Topic[] }
export type MenuCard = Pick<Card, "slug" | "title" | "excerpt" | "cover">
export const categoryHref = (c: Topic) => "/journal/" + c.slug
export const subcategoryHref = (c: Topic, sub: Topic) => categoryHref(c) + "/" + sub.slug
export const position = (image: ImageData) => ({
  objectPosition: image.focalX + "% " + image.focalY + "%",
})

// Inventory filters, product links and non-review routes stay on the public site.
export const reviewPaths = new Set([
  "/",
  "/about",
  "/wholesale",
  "/contact",
  "/shop",
  "/archive",
  "/authenticity",
  "/press",
  "/careers",
])
export function destination(href: string) {
  if (href.startsWith("#") || /^\/journal(?:[/?#]|$)/.test(href)) return href
  return href.startsWith("/") ? site + href : href
}
