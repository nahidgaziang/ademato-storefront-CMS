import { randomBytes } from "node:crypto"
import { stdin, stdout } from "node:process"
import { createInterface } from "node:readline/promises"
import { getPayload } from "payload"
import config from "../src/payload.config"

const payload = await getPayload({ config })
try {
  const { totalDocs } = await payload.count({ collection: "users" })
  if (totalDocs !== 0)
    throw new Error("Accounts already exist. Manage staff in the admin dashboard.")
  const prompt = createInterface({ input: stdin, output: stdout })
  const email = await prompt.question("First administrator email: ").finally(() => prompt.close())
  const password = randomBytes(24).toString("base64url")
  await payload.create({
    collection: "users",
    context: { bootstrapAdmin: true },
    data: { email: email.trim(), password, role: "administrator" },
  })
  console.log("Save this generated password in your password manager. It is shown only once.")
  console.log(password)
} finally {
  await payload.destroy()
}
