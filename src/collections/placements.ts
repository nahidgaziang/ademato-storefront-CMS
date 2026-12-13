import { APIError, type CollectionConfig, type PayloadRequest, type Where } from "payload"
import { slots } from "../placementCatalog"
import { editorial, importing, relationshipID } from "./journal"

export const placements: CollectionConfig = {
  slug: "placements",
  labels: { singular: "Website image", plural: "Website images" },
  disableDuplicate: true,
  disableBulkEdit: true,
  admin: {
    group: "Website",
    useAsTitle: "name",
    hidden: ({ user }) => user?.role === "contributor",
    components: { views: { list: { Component: "/admin/WebsiteGallery#WebsiteGallery" } } },
  },
  access: {
    create: ({ req }) => importing(req),
    update: editorial,
    read: editorial,
    readVersions: editorial,
    delete: () => false,
  },
  versions: { drafts: true, maxPerDoc: 20 },
  hooks: {
    beforeChange: [
      async ({ data, operation, originalDoc, req }) => {
        const creating = operation === "create"
        if (!editorial({ req }) || (creating && !importing(req))) {
          throw new APIError("Only approved website images can be managed here.", 403)
        }
        const slot = slots.find((item) => item.key === (creating ? data.slot : originalDoc.slot))
        if (!slot) throw new APIError("Unknown website placement.", 400)
        data.slot = slot.key
        data.name = slot.section + " · " + slot.name
        const merged = { ...originalDoc, ...data }
        const primary = relationshipID(merged.image)
        if (!primary) throw new APIError("Choose a primary photograph.", 400)
        const ids = new Set([primary])
        if (merged.mobileImage != null) {
          const mobile = relationshipID(merged.mobileImage)
          if (!mobile || !slot.mobile) throw new APIError("Invalid mobile selection.", 400)
          ids.add(mobile)
        }
        const found = await req.payload.count({
          collection: "media",
          req,
          overrideAccess: false,
          where: { id: { in: [...ids] } },
        })
        if (found.totalDocs !== ids.size)
          throw new APIError("Select an available library image.", 400)
        return data
      },
    ],
  },
  fields: [
    { name: "slot", type: "text", unique: true, required: true, admin: { hidden: true } },
    { name: "name", type: "text", required: true, admin: { hidden: true } },
    {
      name: "preview",
      type: "ui",
      admin: { components: { Field: "/admin/WebsitePreview#WebsitePreview" } },
    },
    {
      name: "image",
      label: "Primary photograph",
      type: "upload",
      relationTo: "media",
      required: true,
      index: true,
      admin: {
        description: "Choose a library image or upload a new photograph to replace this placement.",
      },
    },
    {
      name: "mobileImage",
      label: "Mobile override",
      type: "upload",
      relationTo: "media",
      index: true,
      admin: {
        description: "Optional. Leave empty to use the primary photograph on phones.",
        condition: (data) => data.slot !== "editorial-menu",
      },
    },
  ],
}

export async function placementUsage(id: number | string, req: PayloadRequest) {
  const references = (prefix: string): Where => ({
    or: ["image", "mobileImage"].map((key) => ({ [prefix + key]: { equals: id } })),
  })
  const current = await req.payload.find({
    collection: "placements",
    req,
    depth: 0,
    overrideAccess: true,
    pagination: false,
    select: { name: true },
    where: references(""),
  })
  const revisions = await req.payload.countVersions({
    collection: "placements",
    req,
    overrideAccess: true,
    where: references("version."),
  })
  return { current: current.docs, versions: revisions.totalDocs }
}
