"use client"

import { useAuth, useDocumentInfo, useFormModified, useFormProcessing } from "@payloadcms/ui"
import { useState } from "react"
import { ReviewPanel, useReview } from "./ReviewPanel"
import type { User } from "../payload-types"

export function ArticleActions() {
  const { id, initialData } = useDocumentInfo()
  const { user } = useAuth<User>()
  const modified = useFormModified()
  const processing = useFormProcessing()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const review = useReview()
  const archived = Boolean(initialData?.archivedAt)
  const editor = user?.role === "administrator" || user?.role === "editor"
  if (!id)
    return (
      <p className="article-hint">
        Save a draft to preview it
        {editor ? " or schedule publication" : " and submit it for review"}.
      </p>
    )
  async function run(action: "copy" | "archive" | "restore") {
    if (
      action === "archive" &&
      !window.confirm(
        "Archive this article? This will unpublish it and cancel its scheduled changes."
      )
    )
      return
    setBusy(true)
    setError("")
    try {
      const result = await fetch("/api/posts/" + id + "/" + action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      })
      const data = await result.json()
      if (!result.ok || !data.id)
        throw Error(data.errors?.[0]?.message || "Could not update this article.")
      window.location.assign("/admin/collections/posts/" + data.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please try again.")
      setBusy(false)
    }
  }
  return (
    <div className="article-workflow">
      <a href={"/preview/" + id} target="_blank" rel="noopener noreferrer">
        Preview saved article <span aria-hidden>↗</span>
      </a>
      {archived && <strong>Archived · Restore as a draft to edit</strong>}
      <ReviewPanel key={id} review={review} />
      {modified && (
        <p className="article-hint">
          Preview shows the last saved version. Save changes before continuing.
        </p>
      )}
      <div>
        {review.canEdit && !(editor && review.state) && (
          <button
            type="button"
            disabled={modified || busy || processing}
            onClick={() => run("copy")}
          >
            Duplicate
          </button>
        )}
        {editor && (
          <button
            type="button"
            disabled={busy || processing || (modified && !archived)}
            onClick={() => run(archived ? "restore" : "archive")}
          >
            {archived ? "Restore draft" : "Archive"}
          </button>
        )}
      </div>
      {editor && review.canPublish && !modified && !archived && (
        <p className="article-hint">
          To schedule the latest saved version, use the arrow beside the publish button.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
