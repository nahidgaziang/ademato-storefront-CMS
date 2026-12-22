"use client"

import {
  PublishButton,
  SaveDraftButton,
  UnpublishButton,
  useAuth,
  useDocumentInfo,
} from "@payloadcms/ui"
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
