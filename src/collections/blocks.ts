import { APIError, type Block } from "payload"
import { action, destination } from "../editorialLinks"

function button(watch: boolean): Block {
  const name = watch ? "Watch listing" : "Call to action"
  return {
    slug: watch ? "watchLink" : "callToAction",
    labels: { singular: name, plural: watch ? "Watch listings" : "Calls to action" },
    fields: [
      {
        name: "label",
        label: "Button text",
        type: "text",
        required: true,
        maxLength: 100,
        ...(watch ? { defaultValue: "View this watch" } : {}),
      },
      {
        name: "href",
        label: watch ? "Ademato watch URL" : "Destination",
        type: "text",
        required: true,
        admin: watch
          ? { components: { Field: "/admin/WatchField#WatchField" } }
          : { description: "Enter a storefront path such as /shop or a complete HTTPS link." },
        validate: (value: string | null | undefined) =>
          !!destination(value, watch) ||
          (watch
            ? "Choose an Ademato watch listing."
            : "Enter a storefront path or HTTPS address."),
      },
    ],
  }
}
export const editorialBlocks = [button(false), button(true)]

// Validate API writes and restored snapshots independently of the editor UI.
export function validateActions(node: unknown) {
  if (!node || typeof node !== "object") return
  if ("type" in node && node.type === "block" && !("fields" in node && action(node.fields)))
    throw new APIError(
      "Every button needs text and a valid destination. Watch listings must use an Ademato watch URL.",
      400
    )
  if ("children" in node && Array.isArray(node.children)) node.children.forEach(validateActions)
}
