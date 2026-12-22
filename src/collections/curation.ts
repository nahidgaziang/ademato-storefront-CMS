import { APIError, type GlobalConfig, type PayloadRequest, type Where } from "payload"
import { editorial, relationshipID } from "./journal"
import { logAction } from "./activity"
import { refuseOutdatedSave } from "./outdatedSave"
import { beforePublication, afterPublication } from "../cache/publication"

export const liveArticles: Where = {
  _status: { equals: "published" },
  archivedAt: { exists: false },
}

export async function requirePublished(req: PayloadRequest, values: unknown[], self?: number) {
  if (!values.length) return
  const ids = values.map(relationshipID)
  if (ids.some((id) => !id || id === self) || new Set(ids).size !== ids.length)
    throw new APIError("Select distinct published articles other than this article.", 400)
  const result = await req.payload.count({
    collection: "posts",
    req,
    overrideAccess: true,
    where: { and: [liveArticles, { id: { in: ids } }] },
  })
  if (result.totalDocs !== ids.length)
    throw new APIError("Choose published articles only. Remove any withdrawn selections.", 400)
}

export const featured: GlobalConfig = {
  slug: "featured",
  label: "Featured articles",
  admin: {
    group: "Journal",
    hidden: ({ user }) => user?.role === "contributor",
    description:
      "Selections take effect when you save. Leave a slot empty to follow the newest published article.",
  },
  access: { read: editorial, update: editorial },
  hooks: {
    beforeValidate: [
      ({ req, data, originalDoc }) => {
        refuseOutdatedSave(data, originalDoc, req)
        return data
      },
    ],
    afterChange: [
      async ({ req, doc }) => {
        await logAction(req, "featured", "update", doc)
        await afterPublication(req)
      },
    ],
    beforeChange: [
      beforePublication,
      async ({ req, data, originalDoc }) => {
        const merged = { ...originalDoc, ...data }
        await requirePublished(req, [
          ...new Set([merged.lead, merged.menu].filter((id) => id != null).map(relationshipID)),
        ])
        return data
      },
    ],
  },
  fields: [
    {
      name: "lead",
      label: "Journal lead",
      type: "relationship",
      relationTo: "posts",
      filterOptions: liveArticles,
      admin: { allowCreate: false },
      maxDepth: 1,
    },
    {
      name: "menu",
      label: "Editorial menu",
      type: "relationship",
      relationTo: "posts",
      filterOptions: liveArticles,
      admin: { allowCreate: false },
      maxDepth: 1,
    },
  ],
}
