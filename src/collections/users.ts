import { setTimeout as wait } from "node:timers/promises"
import {
  APIError,
  ValidationError,
  type Access,
  type CollectionConfig,
  type FieldAccess,
} from "payload"

export const minPasswordLength = 12

const administrator: Access = ({ req }) => req.user?.role === "administrator"

// Without a field rule, sorting articles by their creator follows these values for everyone.
const ownDetail: FieldAccess = ({ req: { user }, id }) =>
  user?.role === "administrator" || Boolean(user && id === user.id)

const failedSignIns = ["AuthenticationError", "LockedAuth"]
const failedSignInTime = 1000
const failedSignInMessage =
  "That email and password did not work. Five failed attempts lock an account for 15 minutes."

export const users = (secure: boolean): CollectionConfig => ({
  slug: "users",
  admin: {
    useAsTitle: "email",
    group: "Administration",
    defaultColumns: ["email", "name", "role", "updatedAt"],
    hidden: ({ user }) => user?.role !== "administrator",
  },
  auth: {
    maxLoginAttempts: 5,
    lockTime: 15 * 60 * 1000,
    tokenExpiration: 8 * 60 * 60,
    cookies: { secure, sameSite: "Lax" },
  },
  access: {
    create: administrator,
    read: ({ req: { user } }) =>
      user?.role === "administrator" || (user ? { id: { equals: user.id } } : false),
    update: administrator,
    delete: ({ req: { user } }) =>
      user?.role === "administrator" ? { id: { not_equals: user.id } } : false,
    unlock: administrator,
  },
  hooks: {
    beforeOperation: [
      ({ operation, args, req }) => {
        if (operation === "login") req.context.signInStarted = Date.now()
        if (operation === "forgotPassword") {
          throw new APIError("Contact an administrator for a password reset.", 403)
        }
        // Payload accepts three characters by default.
        if (operation !== "create" && operation !== "update" && operation !== "resetPassword") return
        const password: unknown = args.data && "password" in args.data ? args.data.password : null
        if (password === undefined || password === null || password === "") return
        if (typeof password !== "string" || password.length < minPasswordLength) {
          const message = `Use a password of at least ${minPasswordLength} characters.`
          const error = new ValidationError({
            req,
            collection: "users",
            errors: [{ path: "password", message }],
          })
          error.message = message
          throw error
        }
      },
    ],
    afterError: [
      // Answer in the same words and time, whether or not the address has an account.
      async ({ error, context }) => {
        if (!failedSignIns.includes(error.name)) return
        const started = Number(context.signInStarted) || Date.now()
        await wait(Math.max(0, started + failedSignInTime - Date.now()))
        return { response: { errors: [{ message: failedSignInMessage }] } }
      },
    ],
    beforeChange: [
      ({ operation, req, data, context, originalDoc }) => {
        // Payload's first-user route bypasses collection access. Provision only from the local CLI.
        if (
          operation === "create" &&
          req.user?.role !== "administrator" &&
          !(
            req.payloadAPI === "local" &&
            context.bootstrapAdmin === true &&
            data.role === "administrator"
          )
        ) {
          throw new APIError("Only an administrator can create accounts.", 403)
        }
        if (
          operation === "update" &&
          originalDoc?.id === req.user?.id &&
          data.role &&
          data.role !== originalDoc?.role
        ) {
          throw new APIError("Ask another administrator to change your role.", 403)
        }
        return data
      },
    ],
  },
  fields: [
    // Payload supplies the rest of this field.
    { name: "email", type: "email", required: true, access: { read: ownDetail } },
    {
      name: "name",
      label: "Full name",
      type: "text",
      maxLength: 100,
      saveToJWT: true,
      admin: { description: "Shown to colleagues in review notes and the activity history." },
    },
    {
      name: "role",
      type: "select",
      required: true,
      defaultValue: "contributor",
      access: { read: ownDetail },
      admin: {
        description:
          "Contributors submit drafts. Editors review and publish. Administrators can also reject submissions, reopen them and manage accounts.",
      },
      options: [
        { label: "Administrator", value: "administrator" },
        { label: "Editor", value: "editor" },
        { label: "Contributor", value: "contributor" },
      ],
    },
  ],
})
