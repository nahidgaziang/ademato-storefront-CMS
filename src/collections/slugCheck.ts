import { APIError, ValidationError, type Endpoint } from "payload"
import { checkPath, relationshipID } from "./journal"

// Reuse the write policy without exposing the conflicting title, record type or owner.
// This check is advisory. Writes still serialize competing claims in checkPath.
export const slugCheck: Endpoint = {
  method: "post",
  path: "/check-slug",
  handler: async (req) => {
    if (!req.user) throw new APIError("Sign in to check an address.", 403)
    const input = await req.json?.().catch(() => null)
    const slug = input?.slug
    if (typeof slug !== "string" || slug.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))
      throw new APIError("Enter a valid slug.", 400)
    const id = relationshipID(input.id)
    if (input.id != null) {
      const article =
        id &&
        (await req.payload.findByID({
          collection: "posts",
          id,
          req,
          draft: true,
          overrideAccess: false,
          depth: 0,
          disableErrors: true,
          select: { slug: true },
        }))
      if (!article) throw new APIError("Article not found.", 404)
    }
    let available = true
    try {
      await checkPath(req, slug, "posts", id)
    } catch (err) {
      if (!(err instanceof ValidationError || (err instanceof APIError && err.status === 409)))
        throw err
      available = false
    }
    return Response.json({ available }, { headers: { "Cache-Control": "private, no-store" } })
  },
}
