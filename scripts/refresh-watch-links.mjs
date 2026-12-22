import { writeFile, rename } from "node:fs/promises"
import { randomUUID } from "node:crypto"
import { watchPaths } from "./watch-sitemap.mjs"

const paths = await watchPaths()
const tmp = "watch-links.json." + randomUUID() + ".tmp"
await writeFile(tmp, JSON.stringify(paths), { flag: "wx" })
await rename(tmp, "watch-links.json")
console.log("Refreshed", paths.length, "public watch links")
