import { APIError, ValidationError, type Access, type CollectionConfig } from "payload"

export const minPasswordLength = 12

const administrator: Access = ({ req }) => req.user?.role === "administrator"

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
