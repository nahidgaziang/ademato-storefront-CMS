import config from "@payload-config"
import { RootPage, generatePageMetadata } from "@payloadcms/next/views"
import { importMap } from "../importMap"
import { Wordmark } from "../../../../admin/Journal"

type PageProps = {
  params: Promise<{ segments: string[] }>
  searchParams: Promise<Record<string, string | string[]>>
}

export const generateMetadata = (args: PageProps) => generatePageMetadata({ ...args, config })
export default async function AdminPage(args: PageProps) {
  const { segments } = await args.params
  if (segments?.[0] === "create-first-user") {
    return (
      <main className="setup">
        <Wordmark />
        <h1>Administrator setup</h1>
        <p>
          Run <code>npm run create-admin</code> from the CMS directory to register the first
          administrator.
        </p>
        <a href="/admin/login">Sign in after setup</a>
      </main>
    )
  }
  return RootPage({ ...args, config, importMap })
}
