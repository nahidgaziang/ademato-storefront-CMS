const subject = "photo(?:graph(?:s|y|er)?)?s?|images?|pictures?"
const agencies = "getty(?: images)?|shutterstock|reuters|alamy|istock|unsplash|pexels|afp"

// A credit names a person or an agency. It never describes the photograph.
const credits = [
  /\s*[([|,;/·–—-]*\s*(?:©|\(c\)\s|\bcopyright\b).*$/i,
  new RegExp(`\\s*[([|,;/·–—-]*\\s*\\b(?:${subject})\\s*(?:credits?\\s*)?(?::|by\\b).*$`, "i"),
  /\s*[([|,;/·–—-]*\s*\b(?:credits?|source)\s*(?::|to\b).*$/i,
  new RegExp(`\\s*[([|,;/·–—-]*\\s*\\b(?:(?:${subject})\\s*)?courtesy\\b\\s*(?:of\\b|:).*$`, "i"),
  new RegExp(`\\s*(?:[([|,;·–—-]\\s*[^([|,;·–—]{1,60})?(?:/|\\bvia\\b)\\s*(?:${agencies})\\b.*$`, "i"),
]

// Only suggest text grounded in the editor's description of the photograph.
export function descriptionFromCaption(caption?: string | null, credit?: string | null) {
  let text = (caption ?? "").replace(/\s+/g, " ").trim()
  for (const pattern of credits) text = text.replace(pattern, "")
  const name = credit?.replace(/\s+/g, " ").trim()
  if (name && text.toLowerCase().endsWith(name.toLowerCase())) text = text.slice(0, -name.length)
  text = text
    .replace(/^(?:an? |the )?(?:image|photo(?:graph)?|picture) of (?:an? |the )?/i, "")
    .split(/(?<=[.!?])\s+/)[0]
    .replace(/[\s([|,;/·–—-]+$/, "")
  if (text.length > 250 || text.length < 8 || /https?:\/\//i.test(text)) return ""
  return text[0].toUpperCase() + text.slice(1)
}
