"use client"

import {
  PublishButton,
  SaveDraftButton,
  UnpublishButton,
  useAuth,
  useDocumentInfo,
  useFormFields,
  useFormModified,
} from "@payloadcms/ui"
import { useEffect, useRef } from "react"
import type { User } from "../payload-types"
import { useReview } from "./ReviewPanel"

function useCanPublish() {
  const { user } = useAuth<User>()
  const { initialData } = useDocumentInfo()
  const { canPublish } = useReview()
  return (
    canPublish &&
    !initialData?.archivedAt &&
    (user?.role === "editor" || user?.role === "administrator")
  )
}

export function SaveDraft() {
  const { initialData } = useDocumentInfo()
  const { canEdit } = useReview()
  return !canEdit || initialData?.archivedAt ? null : <SaveDraftButton />
}

export function Publish() {
  const { hasPublishedDoc } = useDocumentInfo()
  return useCanPublish() ? (
    <PublishButton label={hasPublishedDoc ? "Publish changes" : "Publish"} />
  ) : null
}

export function Unpublish() {
  return useCanPublish() ? <UnpublishButton /> : null
}

// Payload's unpublish and revert buttons leave the page with the earlier saved time, and the next
// edit would then be reported as a conflict with another person.
export function SavedTime() {
  const { data, hasPublishedDoc, setData } = useDocumentInfo()
  const modified = useFormModified()
  const shown = useFormFields(([fields]) => fields.updatedAt?.value)
  const live = useRef(hasPublishedDoc)
  useEffect(() => {
    if (hasPublishedDoc) live.current = true
    else if (live.current && !modified) {
      // Payload shows this message once the page is back.
      sessionStorage.setItem("payload-pending-success-toast", "Unpublished successfully.")
      window.location.reload()
    }
  }, [hasPublishedDoc, modified])
  useEffect(() => {
    if (typeof shown === "string" && data?.updatedAt && shown > data.updatedAt)
      setData({ ...data, updatedAt: shown })
  }, [shown, data, setData])
  return null
}
