import type { RelationshipFieldServerProps } from "payload"

export async function CreatedBy({
  value,
  user,
  payload,
  req,
  operation,
}: RelationshipFieldServerProps) {
  const id = typeof value === "object" && value && "id" in value ? value.id : value
  let label = "Former staff member"
  if (operation === "create" || id === user?.id) {
    label = user?.email ?? "Current user"
  } else if (typeof id === "number" || typeof id === "string") {
    label = "Staff member #" + id
    if (req.user?.role === "administrator") {
      const creator = await payload.findByID({
        collection: "users",
        id,
        req,
        overrideAccess: false,
        disableErrors: true,
        depth: 0,
        select: { email: true },
      })
      label = creator?.email ?? label
    }
  }
  return (
    <div className="article-detail">
      <span>Created by</span>
      <strong>{label}</strong>
    </div>
  )
}
