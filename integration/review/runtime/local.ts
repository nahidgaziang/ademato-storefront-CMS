import "server-only"
import { randomUUID } from "node:crypto"
import type { PortalConciergeResult } from "../../src/server/portal/concierge"

// Keep the real request handlers, validation, and formatting. End each write
// here. Log only the operation and a synthetic receipt, never customer inputs.
function receipt(kind: string) {
  const id = "review-" + randomUUID()
  console.info("[local review]", kind, id)
  return id
}
function table(kind: string) {
  return {
    select: (_query: unknown) => ({
      firstPage: async (): Promise<{ id: string }[]> => [],
      all: async (): Promise<{ id: string }[]> => [],
    }),
    create: async (_data: unknown) => [{ id: receipt(kind) }],
    update: async (_id: string, _data: unknown) => ({ id: receipt(kind) }),
  }
}
export const subscriptionTable = table("subscription")
export const websiteOrdersTable = table("invoice")
export const watchesTable = table("simulated hold")
export function getLeadTable(_type: string) {
  return table("lead")
}
export async function createLead(_lead: unknown) {
  return receipt("lead")
}
export async function createSellRequestRecord(_data: unknown) {
  return receipt("sell")
}
export async function updateSellRequestPhotos(_lead: string, _urls: string[]) {
  receipt("attach photos")
}
export async function uploadImageToCloudinary(file: File, _folder: string) {
  if (!file.type.startsWith("image/") || file.size === 0) throw Error("Select an image")
  const publicId = receipt("photo")
  return { publicId, secureUrl: "https://review.invalid/" + publicId }
}
export async function deleteCloudinaryImages(_ids: string[]) {
  receipt("remove photos")
}
export function idempotencyKeyFrom(key: unknown) {
  return typeof key === "string" ? key : randomUUID()
}
export function visitorContextFrom(_headers: unknown) {
  return {}
}
export async function sendConciergeToPortal(
  _data: unknown,
  _meta: unknown
): Promise<PortalConciergeResult> {
  return { ok: true, reference: receipt("concierge") }
}
