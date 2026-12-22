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
    label = user?.name?.trim() || user?.email || "Current user"
  } else if (typeof id === "number" || typeof id === "string") {
    // Editors cannot open staff accounts. Read the name here and never send them the email address.
    const creator = await payload.findByID({
      collection: "users",
      id,
      req,
      overrideAccess: true,
      disableErrors: true,
      depth: 0,
      select: { name: true, email: true },
    })
    const administrator = req.user?.role === "administrator"
    if (creator)
      label =
        creator.name?.trim() || (administrator ? creator.email : "Staff member #" + creator.id)
  }
  return (
    <div className="article-detail">
      <span>Created by</span>
      <strong>{label}</strong>
    </div>
  )
}
