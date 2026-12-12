"use client"

import { PublishButton, UnpublishButton, useAuth } from "@payloadcms/ui"
import type { User } from "../payload-types"

function useCanPublish() {
  const { user } = useAuth<User>()
  return user?.role === "editor" || user?.role === "administrator"
}

export function Publish() {
  return useCanPublish() ? <PublishButton /> : null
}

export function Unpublish() {
  return useCanPublish() ? <UnpublishButton /> : null
}
