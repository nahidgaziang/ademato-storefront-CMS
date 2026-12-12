import { APIError, type Access, type CollectionConfig, type PayloadRequest } from "payload"

const editorial = ({ req: { user } }: { req: PayloadRequest }) =>
  user?.role === "administrator" || user?.role === "editor"
const staffOrOwnDraft: Access = ({ req: { user } }) => {
  if (!user) return false
  if (user.role !== "contributor") return user.role === "administrator" || user.role === "editor"
  return {
    createdBy: { equals: user.id },
    _status: { equals: "draft" },
    publishedAt: { exists: false },
  }
}

export const posts: CollectionConfig = {
  slug: "posts",
  labels: { singular: "Article", plural: "Articles" },
  admin: {
    group: "Journal",
    useAsTitle: "title",
    components: {
      edit: {
        PublishButton: "/admin/PublishingControls#Publish",
        UnpublishButton: "/admin/PublishingControls#Unpublish",
      },
    },
    defaultColumns: ["title", "_status", "updatedAt", "publishedAt"],
  },
  access: {
    create: ({ req }) => Boolean(req.user),
    read: staffOrOwnDraft,
    update: staffOrOwnDraft,
    delete: editorial,
    readVersions: editorial,
  },
  versions: { drafts: true, maxPerDoc: 50 },
  hooks: {
    beforeOperation: [
      ({ operation, args, req }) => {
        if (
          (operation === "create" || operation === "update") &&
          req.user?.role === "contributor" &&
          args.data?._status === "published"
        ) {
          throw new APIError("Contributors may only save drafts.", 403)
        }
      },
    ],
    beforeChange: [
      ({ data, operation, originalDoc, req: { user } }) => {
        if (!user) throw new APIError("Sign in to edit an article.", 403)
        if (user.role === "contributor") {
          if (
            data._status === "published" ||
            originalDoc?.publishedAt ||
            originalDoc?._status === "published"
          ) {
            throw new APIError(
              "Only an editor or administrator can publish or revise live articles.",
              403
            )
          }
          data._status = "draft"
        }
        data.createdBy = operation === "create" ? user.id : originalDoc.createdBy
        data.publishedAt =
          originalDoc?.publishedAt ||
          (data._status === "published" ? new Date().toISOString() : null)
        return data
      },
    ],
  },
  fields: [
    {
      name: "_status",
      type: "select",
      options: ["draft", "published"],
      access: { create: editorial, update: editorial },
    },
    { name: "title", type: "text", required: true, maxLength: 160 },
    {
      name: "slug",
      type: "text",
      required: true,
      unique: true,
      maxLength: 120,
      admin: { description: "Use lowercase words separated by hyphens." },
      validate: (value: string | null | undefined) =>
        (typeof value === "string" &&
          value.length <= 120 &&
          /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) ||
        "Use up to 120 lowercase letters or digits separated by single hyphens.",
    },
    { name: "excerpt", type: "textarea", required: true, maxLength: 400 },
    { name: "content", type: "richText", required: true },
    {
      name: "createdBy",
      type: "relationship",
      relationTo: "users",
      index: true,
      admin: { readOnly: true, position: "sidebar" },
    },
    {
      name: "publishedAt",
      label: "First published",
      type: "date",
      admin: { readOnly: true, position: "sidebar" },
    },
  ],
}
