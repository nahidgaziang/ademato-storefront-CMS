import type { Access, CollectionSlug, PayloadRequest, SanitizedConfig } from "payload"
import { relationshipID } from "./journal"

const slug = "payload-locked-documents"

export async function canEdit(req: PayloadRequest, name: string, id?: unknown) {
  const globalConfig = req.payload.config.globals.find((item) => item.slug === name)
  if (globalConfig) return Boolean(await globalConfig.access.update({ req }))
  const collection = req.payload.config.collections.find((item) => item.slug === name)
  const record = typeof id === "object" ? undefined : relationshipID(id)
  if (!collection || !record) return false
  const access = await collection.access.update({ req, id: record })
  if (typeof access === "boolean") return access
  const { totalDocs } = await req.payload.count({
    collection: collection.slug as CollectionSlug,
    req,
    overrideAccess: true,
    where: { and: [{ id: { equals: record } }, access] },
  })
  return totalDocs > 0
}

// The edit page sends only the new holder when someone takes over an article.
const takeOver: Access = async ({ req, id, data }) => {
  if (!req.user || !id || !data || Object.keys(data).some((key) => key !== "user")) return false
  if (data.user?.relationTo !== "users" || data.user.value !== req.user.id) return false
  const lock = await req.payload.findByID({
    collection: slug,
    id,
    req,
    depth: 0,
    overrideAccess: true,
    disableErrors: true,
  })
  if (!lock) return false
  if (lock.globalSlug) return canEdit(req, lock.globalSlug)
  return Boolean(lock.document) && canEdit(req, lock.document!.relationTo, lock.document!.value)
}

// Payload adds this collection itself and opens it to every account. Its own server code
// creates the locks, so staff only need to take one over or release the one they hold.
export function protectLocks(config: SanitizedConfig) {
  const locks = config.collections.find((collection) => collection.slug === slug)
  if (!locks) throw new Error("Payload no longer provides " + slug)
  Object.assign(locks.access, {
    create: () => false,
    update: takeOver,
    delete: ({ req: { user } }) => (user ? { "user.value": { equals: user.id } } : false),
  } satisfies Partial<Record<"create" | "update" | "delete", Access>>)
  return config
}
