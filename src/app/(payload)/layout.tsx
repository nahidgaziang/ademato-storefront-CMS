import config from "@payload-config"
import "@payloadcms/next/css"
import "@fontsource-variable/cormorant-garamond"
import "@fontsource-variable/inter"
import "../../admin/theme.css"
import { handleServerFunctions, RootLayout } from "@payloadcms/next/layouts"
import type { ServerFunctionClient } from "payload"
import type { ReactNode } from "react"
import { importMap } from "./admin/importMap"
import { formState } from "../../admin/formState"
import { scheduleArticle } from "../../admin/schedule"

const serverFunction: ServerFunctionClient = async (args) => {
  "use server"
  return handleServerFunctions({
    ...args,
    config,
    importMap,
    serverFunctions: { "form-state": formState, "schedule-publish": scheduleArticle },
  })
}

export default function EditorialLayout({ children }: { children: ReactNode }) {
  return (
    <RootLayout config={config} importMap={importMap} serverFunction={serverFunction}>
      {children}
    </RootLayout>
  )
}
