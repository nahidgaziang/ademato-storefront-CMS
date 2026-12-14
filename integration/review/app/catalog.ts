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

// Editorial navigation stays local. Commerce links lead to the public site
// only when deliberately followed, with no server-side requests or prefetch.
export function destination(href: string) {
  if (href.startsWith("#") || /^\/journal(?:[/?#]|$)/.test(href)) return href
  return href.startsWith("/") ? site + href : href
}
