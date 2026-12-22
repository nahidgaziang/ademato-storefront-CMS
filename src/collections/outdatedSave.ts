import { APIError } from "payload"
import type { PayloadRequest } from "payload"

type Saved = { updatedAt?: unknown } | undefined

// Payload's page checks for newer work only before the first edit. Its form sends the time of the
// version it started from, so refuse one that would replace somebody else's later changes. Other
// requests are JSON. "Revert to published" is one of them and sends an older copy on purpose.
export function refuseOutdatedSave(data: Saved, saved: Saved, req: PayloadRequest) {
  if (!req.headers?.get("content-type")?.startsWith("multipart/form-data")) return
  const from = Date.parse(String(data?.updatedAt))
  const latest = Date.parse(String(saved?.updatedAt))
  if (from < latest) {
    throw new APIError(
      "This page is out of date because newer changes were saved after you opened it. Copy your new text, reload the page and add it again.",
      409,
      undefined,
      true
    )
  }
}
