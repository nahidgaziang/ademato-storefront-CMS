"use client"

import { useDocumentInfo, useDocumentTitle, useListQuery } from "@payloadcms/ui"
import { useEffect, useRef, useState } from "react"
import { useSearchParams, usePathname } from "next/navigation"
import { reviewLabels, type ReviewState } from "../review"
import { useReview } from "./ReviewPanel"

const headings: Record<string, string> = {
  users: "New user",
  posts: "New article",
  media: "Upload image",
  authors: "New author",
  categories: "New category",
  subcategories: "New subcategory",
}

export function CreationHeading() {
  const { collectionSlug, id } = useDocumentInfo()
  const { title, setDocumentTitle } = useDocumentTitle()
  const label = collectionSlug && headings[collectionSlug]
  useEffect(() => {
    if (id || !label || (title && title !== "[Untitled]")) return
    // Payload initializes its own title in a parent effect on the same render.
    const frame = requestAnimationFrame(() => setDocumentTitle(label))
    return () => cancelAnimationFrame(frame)
  }, [id, label, title, setDocumentTitle])
  return null
}

export function ReviewShortcut() {
  const { state, data } = useReview()
  const { id, initialData } = useDocumentInfo()
  if (!id || initialData?.archivedAt || !state) return null
  const text =
    state === "draft"
      ? data?.actions.includes("submitted")
        ? "Review options"
        : "Awaiting submission"
      : reviewLabels[state]
  return (
    <button
      type="button"
      className="review-shortcut"
      data-state={state}
      onClick={(e) => {
        const target = e.currentTarget.closest("form")?.querySelector<HTMLElement>(".review-panel")
        target?.focus({ preventScroll: true })
        target?.scrollIntoView({ block: "center", behavior: "instant" })
      }}
    >
      {text} <span aria-hidden="true">↓</span>
    </button>
  )
}

// Keep Payload's selection, sort links and column preferences. On phones the
// same cells are stacked and labelled from the current table headings.
export function MobileList() {
  const button = useRef<HTMLButtonElement>(null)
  const [expanded, setExpanded] = useState(false)
  useEffect(() => {
    const root = button.current?.closest(".collection-list")
    if (!root) return
    const labelRows = () => {
      for (const table of root.querySelectorAll<HTMLTableElement>(".table > table")) {
        const headers = table.tHead?.rows[0]?.cells
        if (!headers) continue
        for (const cell of table.querySelectorAll<HTMLTableCellElement>("tbody td")) {
          const header = headers[cell.cellIndex]
          if (header) cell.dataset.column = header.textContent?.trim() || ""
        }
      }
    }
    labelRows()
    const observer = new MutationObserver(labelRows)
    observer.observe(root, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [])
  return (
    <button
      ref={button}
      type="button"
      className="mobile-columns"
      aria-expanded={expanded}
      onClick={() => setExpanded(!expanded)}
    >
      {expanded ? "Show fewer details" : "Show all columns and sorting"}
    </button>
  )
}

export function ReviewFilter() {
  const params = useSearchParams()
  const pathname = usePathname()
  const { refineListData } = useListQuery()
  if (pathname !== "/admin/collections/posts") return null
  return (
    <label className="review-filter">
      Review status
      <select
        value={params.get("review") || ""}
        onChange={(e) => {
          // Update Payload's list state so paging, search and resets keep the same filter.
          const query = { page: 1, review: e.target.value || undefined }
          void refineListData(query)
        }}
      >
        <option value="">All articles</option>
        {Object.entries(reviewLabels).map(([key, label]) => (
          <option key={key} value={key}>
            {key === "draft" ? "Awaiting submission" : label}
          </option>
        ))}
      </select>
    </label>
  )
}

export function ReviewCell({ rowData }: { rowData: { workflow?: ReviewState } }) {
  const state = rowData.workflow
  return state ? (
    <span className="review-badge" data-state={state}>
      {state === "draft" ? "Awaiting submission" : reviewLabels[state]}
    </span>
  ) : (
    <span aria-label="No current review">—</span>
  )
}

type StatusRow = {
  _status?: string
  live?: boolean
  archivedAt?: string | null
  publishedAt?: string | null
}

// Payload calls a withdrawn article "Draft (has published version)" although readers get a 404.
export function StatusCell({ rowData }: { rowData: StatusRow }) {
  const { _status, live, archivedAt, publishedAt } = rowData
  const [state, label] = archivedAt
    ? ["archived", "Archived"]
    : live
      ? ["approved", _status === "draft" ? "Published · unpublished changes" : "Published"]
      : publishedAt
        ? ["changes", "Draft · withdrawn"]
        : ["draft", "Draft"]
  return (
    <span className="review-badge" data-state={state}>
      {label}
    </span>
  )
}

export function FileSizeCell({ cellData }: { cellData?: number | null }) {
  if (!cellData) return <span>—</span>
  const megabytes = cellData / 1024 / 1024
  return (
    <span>
      {megabytes >= 1 ? megabytes.toFixed(1) + " MB" : Math.ceil(cellData / 1024) + " KB"}
    </span>
  )
}
