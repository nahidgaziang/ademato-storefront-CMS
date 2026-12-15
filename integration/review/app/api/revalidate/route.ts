import { timingSafeEqual } from "node:crypto"
import { revalidateTag } from "next/cache"
import { validTag } from "../../../runtime/policy"

export async function POST(req: Request) {
  const secret = process.env.CMS_REVALIDATION_SECRET
  const actual = Buffer.from(req.headers.get("authorization") ?? "")
  const expected = Buffer.from("Bearer " + secret)
  if (
    !secret ||
    !/^[a-f0-9]{64}$/.test(secret) ||
    actual.length !== expected.length ||
    !timingSafeEqual(actual, expected)
  )
    return new Response(null, { status: 401 })

  const body = await req.json().catch(() => null)
  if (
    !Array.isArray(body?.tags) ||
    !body.tags.length ||
    body.tags.length > 25 ||
    !body.tags.every(validTag)
  )
    return new Response(null, { status: 400 })
  for (const tag of body.tags) revalidateTag(tag, { expire: 0 })
  return new Response(null, { status: 204 })
}
