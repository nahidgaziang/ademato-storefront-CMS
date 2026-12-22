import { site } from "./defaults"
import { action, linkedArticle } from "../editorialLinks"

const stop = new Set(
  "the and for with from that this into when what which how why where your their these those there are not more than watch watches will have they has you its about can our was".split(
    " "
  )
)

export function analyze(content: unknown, title: string) {
  let level = 1
  let hierarchy = true
  let headings = 0
  const links: string[] = []
  const images: number[] = []
  const paragraphs: string[] = []
  function visit(node: unknown): string {
    if (!node || typeof node !== "object") return ""
    if ("type" in node) {
      if (node.type === "block" && "fields" in node) {
        const button = action(node.fields)
        if (button?.href.startsWith("/")) links.push(button.href)
        return ""
      }
      if (node.type === "heading") {
        const next = Number("tag" in node && String(node.tag).slice(1))
        if (next < 2 || next > level + 1 || next > 6) hierarchy = false
        level = next
        headings++
      }
      if (node.type === "upload" && "value" in node) {
        const value = node.value
        const id = Number(value && typeof value === "object" && "id" in value ? value.id : value)
        if (id) images.push(id)
      }
      if ((node.type === "link" || node.type === "autolink") && "fields" in node) {
        const data = node.fields
        const article = linkedArticle(data)
        if (article) links.push("/journal/" + (article.slug || article.id))
        if (data && typeof data === "object" && "url" in data && typeof data.url === "string") {
          if (/^\/(?![\\/])/.test(data.url) || data.url.startsWith(site + "/")) links.push(data.url)
        }
      }
      if ("text" in node && typeof node.text === "string") return node.text
    }
    const text =
      "children" in node && Array.isArray(node.children) ? node.children.map(visit).join("") : ""
    if (
      "type" in node &&
      ["paragraph", "heading", "listitem", "quote"].includes(String(node.type)) &&
      text
    ) {
      paragraphs.push(text)
      return ""
    }
    return text
  }
  if (content && typeof content === "object" && "root" in content) visit(content.root)
  const body = paragraphs.join(" ").toLowerCase()
  const tokens = (s: string) => s.toLowerCase().match(/[\p{L}\d]+/gu) || []
  const bodyTokens = tokens(body)
  const words = bodyTokens.length
  const normalized = " " + bodyTokens.join(" ") + " "
  const sentences = body.split(/[.!?]+(?:\s|$)/).filter((s) => s.trim()).length
  const frequencies = new Map<string, number>()
  for (const term of [...tokens(title + " " + title), ...bodyTokens]) {
    if (term.length > 2 && !stop.has(term) && !/^\d+$/.test(term))
      frequencies.set(term, (frequencies.get(term) || 0) + 1)
  }
  const suggestions = [...frequencies]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([word]) => word)
  function uses(keyword: string) {
    const phrase = tokens(keyword).join(" ")
    if (!phrase) return 0
    return normalized.match(new RegExp(" " + phrase + "(?= )", "g"))?.length || 0
  }
  return {
    suggestions,
    words,
    average: Math.round(words / Math.max(sentences, 1)),
    longParagraphs: paragraphs.filter((p) => tokens(p).length > 100).length,
    headings,
    hierarchy,
    links,
    images,
    uses,
  }
}
