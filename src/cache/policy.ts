// Copied into the isolated reader by integration/setup.mjs.
export const slotsByPage: Record<string, string[]> = {
  "/": ["home-hero", "home-network", "home-standard"],
  "/about": [
    "about-difference",
    "journey-1",
    "journey-2",
    "journey-3",
    "journey-4",
    "team-alex",
    "team-nathan",
    "team-ariel",
    "team-menachem",
    "team-mark",
    "team-gabe",
  ],
  "/journal": ["journal-lead"],
  "/wholesale": ["wholesale-hero", "wholesale-portal"],
  "/shop": ["shop-hero"],
  "/archive": ["archive-hero"],
  "/contact": ["contact-hero"],
  "/authenticity": ["authenticity"],
  "/careers": ["careers"],
  "/press": ["press"],
}
const slots = new Set([...Object.values(slotsByPage).flat(), "editorial-menu"])
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export function validTag(tag: unknown): tag is string {
  if (typeof tag !== "string") return false
  if (
    [
      "cms-journal",
      "cms-sitemap",
      "cms-categories",
      "cms-featured",
      "cms-menu",
      "cms-placements",
    ].includes(tag)
  )
    return true
  if (tag.startsWith("cms-slot-")) return slots.has(tag.slice(9))
  const key = /^cms-(?:post|topic|sub)-(.{1,120})$/.exec(tag)
  return !!key && slug.test(key[1])
}

export function dataTag(path: string) {
  const [name, query] = path.split("?")
  if (name === "journal") {
    const params = new URLSearchParams(query)
    if (params.has("subcategory")) return "cms-sub-" + params.get("subcategory")
    if (params.has("category")) return "cms-topic-" + params.get("category")
    return "cms-journal"
  }
  return name.startsWith("journal/") ? "cms-post-" + name.slice(8) : "cms-" + name
}

export function edgeTags(path: string) {
  const [, section, first, second] = path.split("/")
  if (section === "editorial-media") {
    if (first !== "journal" && first !== "placements") return []
    return [(first === "journal" ? "cms-post-" : "cms-slot-") + second].filter(validTag)
  }
  if (path === "/sitemap.xml") return ["cms-sitemap"]
  // All page headers include the directory and the editorial menu. The lead
  // and placement manifest are separate so ordinary edits stay page-specific.
  const tags = ["cms-menu", "cms-categories", "cms-slot-editorial-menu"]
  for (const slot of slotsByPage[path] ?? []) tags.push("cms-slot-" + slot)
  if (section === "journal") {
    if (!first) tags.push("cms-journal")
    else if (second) tags.push("cms-sub-" + second)
    else tags.push("cms-post-" + first, "cms-topic-" + first)
  }
  return tags.filter(validTag)
}
