"use client"

import { useDocumentInfo, useForm, useFormModified, useFormProcessing } from "@payloadcms/ui"
import { useEffect, useRef, useState } from "react"
import { locked, reviewLabels, type Decision, type Review } from "../review"

const requests = new Map<string, Promise<Review>>()

// The sidebar and Payload's toolbar mount separately. Share in-flight reads only.
export function useReview() {
  const { id, initialData: initial, data: savedDocumentData } = useDocumentInfo()
  const initialData = savedDocumentData ?? initial
  const key = id ? id + "/" + initialData?.updatedAt : ""
  const [result, setResult] = useState<{ key: string; data?: Review; error?: string }>()
  useEffect(() => {
    if (!id) return
    let active = true
    let request = requests.get(key)
    if (!request) {
      request = fetch("/api/posts/" + id + "/review", { cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) throw Error("Review unavailable")
          return (await response.json()) as Review
        })
        .finally(() => requests.delete(key))
      requests.set(key, request)
    }
    request.then(
      (data) => {
        if (active) setResult({ key, data })
      },
      () => {
        if (active) setResult({ key, error: "Could not load review status. Reload this page." })
      }
    )
    return () => {
      active = false
    }
  }, [id, key])
  const current = result?.key === key ? result : undefined
  const state = !initialData?.publishedAt ? current?.data?.history[0]?.state : undefined
  const ready = !id || Boolean(current?.data)
  return {
    ...current,
    state,
    canPublish: ready && (!state || state === "approved"),
    canEdit: ready && !locked(state),
  }
}

const labels = {
  submitted: "Submit for review",
  approved: "Approve",
  changes: "Request changes",
  rejected: "Reject",
}

export function ReviewPanel({ review }: { review: ReturnType<typeof useReview> }) {
  const { id, initialData: initial, data: savedDocumentData } = useDocumentInfo()
  const initialData = savedDocumentData ?? initial
  const modified = useFormModified()
  const processing = useFormProcessing()
  const { setDisabled } = useForm()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [note, setNote] = useState("")
  const { data, state } = review
  const current = data?.history[0]
  const panel = useRef<HTMLElement>(null)
  // Payload disables submission separately from the input widgets. Keep the text
  // readable and the review controls usable while protecting the saved version.
  useEffect(() => {
    const form = panel.current?.closest(".document-fields")
    if (!locked(state) || !form) return
    const restore: (() => void)[] = []
    const protect = () => {
      const controls = form.querySelectorAll<HTMLElement>(
        'input, textarea, select, button, [contenteditable="true"], [role="combobox"]'
      )
      for (const control of controls) {
        if (
          control.closest(".article-workflow, [data-review-lock]") ||
          control.matches("button.collapsible__toggle")
        )
          continue
        control.dataset.reviewLock = "true"
        const key = control.isContentEditable
          ? "contenteditable"
          : control.matches("textarea, input:not([type=checkbox],[type=radio],[type=file])")
            ? "readonly"
            : "inert"
        const original = control.getAttribute(key)
        control.setAttribute(key, key === "contenteditable" ? "false" : "")
        restore.push(() => {
          delete control.dataset.reviewLock
          if (original === null) control.removeAttribute(key)
          else control.setAttribute(key, original)
        })
      }
    }
    protect()
    const observer = new MutationObserver(protect)
    observer.observe(form, { childList: true, subtree: true })
    return () => {
      observer.disconnect()
      restore.forEach((reset) => reset())
    }
  }, [state])
  const frozen = locked(state) && (state !== "approved" || !data?.actions.length)
  useEffect(() => {
    if (!frozen) return
    setDisabled(true)
    return () => setDisabled(false)
  }, [frozen, setDisabled])
  if (review.error) return <p role="alert">{review.error}</p>
  if (!data || !current) return null
  const { actions, history, updatedAt } = data
  const canReject = actions.includes("rejected")
  const stale = Boolean(initialData?.updatedAt && initialData.updatedAt !== updatedAt)
  async function decide(action: Decision) {
    if (!current) return
    setError("")
    if ((action === "rejected" || action === "changes") && !note.trim()) {
      setError("Add a reason for the contributor before continuing.")
      return
    }
    if (
      action === "rejected" &&
      !window.confirm(
        "Reject this article and cancel any scheduled publication? Only an administrator can reopen it."
      )
    )
      return
    setBusy(true)
    try {
      const response = await fetch("/api/posts/" + id + "/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note, updatedAt, event: current.id }),
      })
      const body = await response.json()
      if (!response.ok) throw Error(body.errors?.[0]?.message || "Unable to record this decision.")
      window.location.reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please try again.")
      setBusy(false)
    }
  }
  return (
    <section
      ref={panel}
      tabIndex={-1}
      className="review-panel"
      aria-label="Editorial review"
      data-state={state}
    >
      <strong>{state ? reviewLabels[state] : "Editorial review"}</strong>
      {state && !initialData?.archivedAt && (
        <p className="article-hint">
          {
            {
              draft: actions.length
                ? "Complete and save this contribution before submitting it for review."
                : "Waiting for the contributor to submit this draft.",
              submitted: "This version is locked while it awaits a decision.",
              changes: actions.length
                ? "Save your revisions, then submit again for review."
                : "Waiting for the contributor to revise and resubmit.",
              approved: actions.length
                ? "Publish this version or request changes to revise it."
                : "An editor or administrator can now publish this version.",
              rejected: "This article is closed. An administrator can reopen it for revision.",
            }[state]
          }
        </p>
      )}
      {current.note && <blockquote>{current.note}</blockquote>}
      {history.length > 1 && (
        <details>
          <summary>Review history ({history.length - 1})</summary>
          {history.slice(0, -1).map((entry) => (
            <article key={entry.id}>
              <strong>{reviewLabels[entry.state]}</strong>
              <p>
                {entry.actor} · {new Date(entry.at).toLocaleString()}
              </p>
              {entry.note && <p>{entry.note}</p>}
            </article>
          ))}
        </details>
      )}
      {actions.length > 0 && (
        <>
          <label>
            Review note
            <textarea
              rows={3}
              value={note}
              maxLength={2000}
              disabled={busy}
              onChange={(event) => setNote(event.target.value)}
              placeholder={
                state === "rejected"
                  ? "Explain why this article is being reopened"
                  : actions.includes("changes")
                    ? canReject
                      ? "Give a reason for changes or rejection"
                      : "Give a reason when requesting changes"
                    : "Optional message for the reviewer"
              }
            />
          </label>
          {stale && <p role="alert">This article changed. Reload before reviewing it.</p>}
          {state === "approved" && (
            <p>
              {canReject
                ? "Requesting changes or rejecting cancels scheduled publication."
                : "Requesting changes cancels scheduled publication."}
            </p>
          )}
          <div>
            {actions.map((action) => (
              <button
                key={action}
                type="button"
                data-action={action}
                disabled={busy || processing || modified || stale}
                onClick={() => decide(action)}
              >
                {state === "rejected" ? "Reopen for changes" : labels[action]}
              </button>
            ))}
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
