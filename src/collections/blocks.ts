import { APIError, type Block, type PayloadRequest } from "payload"
import { action, destination, linkedArticle } from "../editorialLinks"
import { liveArticles } from "./curation"

function button(watch: boolean): Block {
  const name = watch ? "Watch listing" : "Call to action"
  return {
    slug: watch ? "watchLink" : "callToAction",
    labels: { singular: name, plural: watch ? "Watch listings" : "Calls to action" },
    fields: [
      {
        name: "label",
        label: "Button text",
        type: "text",
        required: true,
        maxLength: 100,
        ...(watch ? { defaultValue: "View this watch" } : {}),
      },
      {
        name: "href",
        label: watch ? "Ademato watch URL" : "Destination",
        type: "text",
        required: true,
        admin: watch
          ? { components: { Field: "/admin/WatchField#WatchField" } }
          : { description: "Enter a storefront path such as /shop or a complete HTTPS link." },
        validate: (value: string | null | undefined) =>
          !!destination(value, watch) ||
          (watch
            ? "Choose an Ademato watch listing."
            : "Enter a storefront path or HTTPS address."),
      },
    ],
  }
}
export const editorialBlocks = [button(false), button(true)]

// Validate API writes and restored snapshots independently of the editor UI.
export function validateActions(node: unknown) {
  if (!node || typeof node !== "object") return
  if ("type" in node && node.type === "block" && !("fields" in node && action(node.fields)))
    throw new APIError(
      "Every button needs text and a valid destination. Watch listings must use an Ademato watch URL.",
      400
    )
  if ("children" in node && Array.isArray(node.children)) node.children.forEach(validateActions)
}

function articleLinks(node: unknown, ids = new Set<number>()) {
  if (!node || typeof node !== "object") return ids
  if ("type" in node && node.type === "link" && "fields" in node) {
    const { fields } = node
    if (fields && typeof fields === "object" && "linkType" in fields && fields.linkType === "internal") {
      const id = linkedArticle(fields)?.id
      if (!id) throw new APIError("Text links can only point to Journal articles or web addresses.", 400)
      ids.add(id)
    }
  }
  if ("children" in node && Array.isArray(node.children))
    node.children.forEach((child) => articleLinks(child, ids))
  return ids
}

// Readers would see plain text where a link points to a draft or withdrawn article.
export async function validateLinks(req: PayloadRequest, content: unknown, publishing: boolean) {
  const root = content && typeof content === "object" && "root" in content ? content.root : null
  const ids = [...articleLinks(root)]
  if (!publishing || !ids.length) return
  const { totalDocs } = await req.payload.count({
    collection: "posts",
    req,
    overrideAccess: true,
    where: { and: [liveArticles, { id: { in: ids } }] },
  })
  if (totalDocs !== ids.length)
    throw new APIError(
      "A text link points to an article that is not published. Publish that article first or remove the link.",
      400
    )
}
