import { schedulePublishHandler } from "@payloadcms/ui/utilities/schedulePublishHandler"
import { editorial, relationshipID } from "../collections/journal"

// Check the saved article before the built-in drawer queues a publication.
// Payload checks current permissions again when executing the job.
export const scheduleArticle: typeof schedulePublishHandler = async (args) => {
  const { req, doc, date, deleteID, type } = args
  if (!editorial({ req }))
    return { error: "Only editors and administrators can schedule articles." }
  if (deleteID) return schedulePublishHandler(args)
  const id = relationshipID(doc?.value)
  if (!id || doc?.relationTo !== "posts" || args.global) return { error: "Choose a saved article." }
  if (!(date instanceof Date) || !(date.getTime() > Date.now()))
    return { error: "Choose a future date and time." }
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
  if (type !== "unpublish") {
    const { title, slug, excerpt, content, author, category, subcategory } = article
    if (
      !title?.trim() ||
      !excerpt?.trim() ||
      !slug ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
      !content?.root?.children?.length ||
      !author ||
      !category ||
      !subcategory
    ) {
      return {
        error:
          "Complete the title, slug, excerpt, body, author, category and subcategory, then save the draft.",
      }
    }
  }
  return schedulePublishHandler(args)
}
