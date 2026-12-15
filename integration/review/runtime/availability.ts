import type { WatchStatus } from "@/lib/domain/watch"

// A failed R2 request returns null. Retry once, then reject inside the cache
// loader so a transient outage cannot become a cached empty inventory.
export async function loadInventoryShard<T>(read: () => Promise<T[] | null>): Promise<T[]> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const entries = await read()
    if (Array.isArray(entries)) return entries
  }
  throw new Error("Inventory shard unavailable")
}

type RecordState = {
  id: string
  sku: string
  status: WatchStatus
  reserved?: boolean
  stolen?: boolean
}

// Index and detail objects can refresh in either order. Never offer an invoice
// when either source reports a sale or reservation.
export function reconcileAvailability<T extends RecordState>(
  detail: T,
  entries: RecordState[] | null
): T | null {
  const listed = entries?.find((item) => item.id === detail.id)
  if (!listed || listed.sku !== detail.sku || listed.stolen || detail.stolen) return null
  if (listed.status === "SOLD" || detail.status === "SOLD") return { ...detail, status: "SOLD" }
  if (listed.reserved || detail.reserved) return { ...detail, reserved: true }
  return detail
}
