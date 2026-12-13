import { APIError, type PayloadRequest } from "payload"
import { relationshipID } from "./journal"

// Index all placements, including Lexical uploads embedded in JSON, with every revision.
// Always derive the index on the server, including for partial draft updates.
export async function articleImages(article: Record<string, unknown>, req: PayloadRequest) {
  const ids = new Set<number>()
  function add(value: unknown) {
    const id = relationshipID(value)
    if (!id) throw new APIError("Choose a valid library image.", 400)
    ids.add(id)
  }

  if (article.coverImage != null) add(article.coverImage)
  if (article.socialImage != null) add(article.socialImage)
  if (Array.isArray(article.gallery)) article.gallery.forEach(add)
  function visit(node: unknown) {
    if (!node || typeof node !== "object") return
    if ("type" in node && node.type === "upload") {
      if (!("relationTo" in node && node.relationTo === "media" && "value" in node)) {
        throw new APIError("Inline images must come from the media library.", 400)
      }
      add(node.value)
    }
    if ("children" in node && Array.isArray(node.children)) node.children.forEach(visit)
  }
  const content = article.content
  if (content && typeof content === "object" && "root" in content) visit(content.root)
  if (!ids.size) return []
  const references = Array.from(ids)
  const result = await req.payload.count({
    collection: "media",
    req,
    overrideAccess: false,
    where: { id: { in: references } },
  })
  if (result.totalDocs !== ids.size)
    throw new APIError("An article image is no longer available.", 400)
  return references
}

export async function imageUsage(id: number | string, req: PayloadRequest) {
  const articles = await req.payload.count({
    req,
    collection: "posts",
    overrideAccess: true,
    where: { imageReferences: { equals: id } },
  })
  const revisions = await req.payload.countVersions({
    req,
    collection: "posts",
    overrideAccess: true,
    where: { "version.imageReferences": { equals: id } },
  })
  return { articles: articles.totalDocs, revisions: revisions.totalDocs }
}
