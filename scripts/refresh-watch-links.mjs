import { refreshWatchLinks } from "../src/watchLinks.ts"

const paths = await refreshWatchLinks()
console.log("Refreshed", paths.length, "public watch links")
