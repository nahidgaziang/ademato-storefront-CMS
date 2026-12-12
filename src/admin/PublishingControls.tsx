"use client"

import {
  PublishButton,
  SaveDraftButton,
  UnpublishButton,
  useAuth,
  useDocumentInfo,
} from "@payloadcms/ui"
import type { User } from "../payload-types"

function useCanPublish() {
  const { user } = useAuth<User>()
  const { initialData } = useDocumentInfo()
  return !initialData?.archivedAt && (user?.role === "editor" || user?.role === "administrator")
}

export function SaveDraft() {
  const { initialData } = useDocumentInfo()
  return initialData?.archivedAt ? null : <SaveDraftButton />
}

export function Publish() {
  return useCanPublish() ? <PublishButton /> : null
}

export function Unpublish() {
  return useCanPublish() ? <UnpublishButton /> : null
}
