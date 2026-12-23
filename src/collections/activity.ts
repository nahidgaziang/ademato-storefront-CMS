import type { CollectionConfig, PayloadRequest } from "payload"
import { beforePublication, afterPublication } from "../cache/publication"
import { refuseOutdatedSave } from "./outdatedSave"

// Preserve staff and document IDs after deletion. Do not copy user credentials,
// article bodies, email addresses, or other private fields into the history.
export const activity: CollectionConfig = {
  slug: "activity",
  labels: { singular: "Activity entry", plural: "Activity history" },
  admin: {
    group: "Administration",
    hidden: ({ user }) => user?.role !== "administrator",
    defaultColumns: ["createdAt", "actor", "action", "resource", "record", "label"],
    useAsTitle: "action",
  },
  defaultSort: "-createdAt",
  access: {
    read: ({ req }) => req.user?.role === "administrator",
    create: () => false,
    update: () => false,
    delete: () => false,
  },
  fields: [
    { name: "actor", type: "text", required: true, index: true },
    { name: "action", type: "text", required: true, index: true },
    { name: "resource", type: "text", required: true, index: true },
    { name: "record", type: "text", required: true, index: true },
    { name: "label", type: "text" },
  ],
}

// Names can change or repeat, so keep the account number that identifies the person.
export function actorName(user: { id: number | string; role: string; name?: string | null }) {
  const account = user.role + " #" + user.id
  const name = user.name?.trim()
  return name ? name + " (" + account + ")" : account
}

export async function logAction(
  req: PayloadRequest,
  resource: string,
  action: string,
  doc: Record<string, unknown>
) {
  // These would otherwise show no label. Never record the email address of an account.
  const other =
    resource === "featured"
      ? "Featured articles"
      : resource === "users" && doc.role
        ? doc.role + " #" + doc.id
        : null
  const label = doc.title || doc.name || doc.slot || doc.filename || doc.slug || other
  await req.payload.create({
    collection: "activity",
    req,
    overrideAccess: true,
    depth: 0,
    data: {
      actor: req.user
        ? actorName(req.user)
        : req.context.bootstrapAdmin
          ? "Initial setup"
          : "System",
      resource,
      action,
      record: String(doc.id ?? resource),
      label: typeof label === "string" ? label.slice(0, 200) : undefined,
    },
  })
}

// Use the original request so the log commits or rolls back with the change.
export function audited(config: CollectionConfig): CollectionConfig {
  const hooks = config.hooks ?? {}
  const observe = config.slug !== "users"
  return {
    ...config,
    hooks: {
      ...hooks,
      beforeValidate: [
        // A failed sign-in or an unlock also changes the saved time of a staff account.
        ({ data, originalDoc, req }) => {
          if (observe) refuseOutdatedSave(data, originalDoc, req)
          return data
        },
        ...(hooks.beforeValidate ?? []),
      ],
      beforeChange: [...(observe ? [beforePublication] : []), ...(hooks.beforeChange ?? [])],
      beforeDelete: [...(observe ? [beforePublication] : []), ...(hooks.beforeDelete ?? [])],
      beforeOperation: [
        ...(hooks.beforeOperation ?? []),
        ({ operation, args, req }) => {
          if (operation === "restoreVersion") req.context.restoring = config.slug
          if (operation === "update" || operation === "create" || operation === "restoreVersion")
            req.context.savingDraft = !!args.draft
        },
      ],
      afterChange: [
        ...(hooks.afterChange ?? []),
        async ({ req, doc, operation, previousDoc }) => {
          let action: string = operation
          if (req.context.restoring === config.slug) action = "restore revision"
          else if (config.slug === "posts" && req.context.archiveAction)
            action = String(req.context.archiveAction)
          else if (doc._status === "published") action = "publish"
          else if (doc._status === "draft")
            action =
              !req.context.savingDraft &&
              (previousDoc?._status === "published" || previousDoc?.publishedAt)
                ? "unpublish"
                : "save draft"
          else if (
            config.slug === "media" &&
            previousDoc?.filename &&
            doc.filename !== previousDoc.filename
          )
            action = "replace file"
          await logAction(req, config.slug, action, doc)
          if (observe) await afterPublication(req)
        },
      ],
      afterDelete: [
        ...(hooks.afterDelete ?? []),
        async ({ req, doc }) => {
          await logAction(req, config.slug, "delete", doc)
          if (observe) await afterPublication(req)
        },
      ],
    },
  }
}
