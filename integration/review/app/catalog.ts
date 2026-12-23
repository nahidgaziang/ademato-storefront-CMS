import type { Card, ImageData } from "./content"

import { site } from "../runtime/discovery"
export { site }
export type Topic = {
  name: string
  slug: string
  seoTitle?: string | null
  metaDescription?: string | null
}
export type Category = Topic & { tagline?: string | null; subcategories: Topic[] }
export type MenuCard = Pick<Card, "slug" | "title" | "excerpt" | "cover">
export const categoryHref = (c: Topic) => "/journal/" + c.slug
export const subcategoryHref = (c: Topic, sub: Topic) => categoryHref(c) + "/" + sub.slug
export const position = (image: ImageData) => ({
  objectPosition: image.focalX + "% " + image.focalY + "%",
})

export function destination(href: string) {
  if (href === site) return "/"
  return href.startsWith(site + "/") ? href.slice(site.length) : href
}
