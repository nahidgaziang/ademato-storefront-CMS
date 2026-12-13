import config from "@payload-config"
import { headers } from "next/headers"
import { notFound } from "next/navigation"
import { getPayload } from "payload"
import { Article } from "../Article"

export const dynamic = "force-dynamic"
export default async function Preview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) notFound()
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user) notFound()
  const doc = await payload.findByID({
    collection: "posts",
    id: Number(id),
    user,
    draft: true,
    overrideAccess: false,
    depth: 1,
    disableErrors: true,
  })
  if (!doc) notFound()
  return <Article doc={doc} />
}
