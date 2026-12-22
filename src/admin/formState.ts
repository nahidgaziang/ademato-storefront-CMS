import { buildFormStateHandler } from "@payloadcms/ui/utilities/buildFormState"
import { canEdit } from "../collections/locks"

// Opening an edit page also locks the record for five minutes. Payload does this
// without asking whether the person may edit the record.
export const formState: typeof buildFormStateHandler = async (args) => {
  const { req, collectionSlug, globalSlug, id, returnLockStatus } = args
  if (!returnLockStatus) return buildFormStateHandler(args)
  const allowed =
    (!collectionSlug || (await canEdit(req, collectionSlug, id))) &&
    (!globalSlug || (await canEdit(req, globalSlug)))
  return buildFormStateHandler({ ...args, returnLockStatus: allowed })
}
