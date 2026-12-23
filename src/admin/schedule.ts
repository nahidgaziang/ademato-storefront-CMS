import { schedulePublishHandler } from "@payloadcms/ui/utilities/schedulePublishHandler"
import { editorial, relationshipID } from "../collections/journal"
import { completeArticle } from "../collections/reviews"
import { reviewState } from "../collections/reviewStore"
import { requireLiveLinks, validateActions } from "../collections/blocks"
import { requirePublished } from "../collections/curation"
import { scheduledArticles } from "../collections/workflow"
import { commitTransaction, initTransaction, killTransaction } from "payload"
import { lockEditorial } from "../cache/publication"

// Check the saved article before the built-in drawer queues a publication.
// Payload checks current permissions again when executing the job.
export const scheduleArticle: typeof schedulePublishHandler = async (args) => {
  const { req, doc, date, deleteID } = args
  if (!editorial({ req }))
    return { error: "Only editors and administrators can schedule articles." }
  if (deleteID) return schedulePublishHandler(args)
  const id = relationshipID(doc?.value)
  if (!id || doc?.relationTo !== "posts" || args.global) return { error: "Choose a saved article." }
  if (!(date instanceof Date) || !(date.getTime() > Date.now()))
    return { error: "Choose a future date and time." }
  const started = await initTransaction(req)
  try {
    await lockEditorial(req)
    const result = await scheduleSavedArticle(args, id)
    if (started) await commitTransaction(req)
    return result
  } catch (error) {
    if (started) await killTransaction(req)
    throw error
  }
}

async function scheduleSavedArticle(
  args: Parameters<typeof schedulePublishHandler>[0],
  id: number
) {
  const { req, type } = args
  const article = await req.payload.findByID({
    collection: "posts",
    id,
    req,
    draft: true,
    overrideAccess: false,
    disableErrors: true,
    depth: 0,
  })
  if (!article || article.archivedAt) return { error: "Restore this article before scheduling it." }
  const state = !article.publishedAt && (await reviewState(req, id))
  if (state && state !== "approved")
    return { error: "Approve this contribution before scheduling publication." }
  if (type !== "unpublish") {
    if (!completeArticle(article)) {
      return {
        error:
          "Complete the title, slug, excerpt, body, author, category and subcategory, then save the draft.",
      }
    }
    // Nobody may be watching when the release runs, so report what would stop it now.
    try {
      validateActions(article.content?.root)
      await requireLiveLinks(req, article.content, id, (ids) => scheduledArticles(req, ids))
      await requirePublished(req, article.related ?? [], id)
    } catch (error) {
      if (error instanceof Error && "status" in error && error.status === 400)
        return { error: error.message }
      throw error
    }
  }
  return schedulePublishHandler(args)
}
