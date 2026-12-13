import type { Payload } from "payload"
import type { User } from "../payload-types"
import { imageURL, slots } from "../placementCatalog"
import { PlacementGrid } from "./PlacementGrid"

export async function WebsiteGallery({ payload, user }: { payload: Payload; user?: User }) {
  if (!user || user.role === "contributor") return null
  const options = {
    collection: "placements" as const,
    user,
    overrideAccess: false,
    pagination: false,
  }
  const [latest, published] = await Promise.all([
    payload.find({ ...options, draft: true, depth: 1 }),
    payload.find({
      ...options,
      draft: false,
      depth: 0,
      where: { _status: { equals: "published" } },
    }),
  ])
  const live = new Set(published.docs.map((doc) => doc.id))
  const cards = slots.flatMap((slot) => {
    const doc = latest.docs.find((item) => item.slot === slot.key)
    if (!doc) return []
    const image = typeof doc.image === "object" ? doc.image : null
    return [
      {
        id: doc.id,
        name: slot.name,
        section: slot.section,
        thumbnail: image ? imageURL(image, true) : undefined,
        status: !live.has(doc.id)
          ? "Draft"
          : doc._status === "draft"
            ? "Unpublished changes"
            : "Published",
        mobile: Boolean(doc.mobileImage),
      },
    ]
  })
  return <PlacementGrid cards={cards} />
}
