import { prepareTemplates } from "./templates.mjs"
import { execFileSync } from "node:child_process"
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs"
import { join, dirname, resolve, relative, isAbsolute, sep } from "node:path"

const [sourceArg, destArg] = process.argv.slice(2)
if (!sourceArg || !destArg)
  throw Error("Supply the original storefront path and a separate destination.")
const source = realpathSync(sourceArg)
const dest = resolve(destArg)
const token = process.env.STOREFRONT_READ_TOKEN
const secret = process.env.CMS_REVALIDATION_SECRET
if (!secret || !/^[a-f0-9]{64}$/.test(secret) || secret === token)
  throw Error("Set an independent CMS_REVALIDATION_SECRET before setup.")
if (!token || !/^[a-f0-9]{64}$/.test(token)) throw Error("Set STOREFRONT_READ_TOKEN before setup.")
const git = (...args) => execFileSync("git", ["-C", source, ...args], { encoding: "utf8" })
const revision = git("rev-parse", "HEAD").trim()
const inputs = [
  "src",
  "public",
  "package.json",
  "package-lock.json",
  "tsconfig.json",
  "postcss.config.mjs",
  "next.config.mjs",
  "components.json",
  ".prettierrc",
  ".nvmrc",
]
if (git("status", "--porcelain", "--untracked-files=no", "--", ...inputs).trim())
  throw Error("Use a clean storefront source.")
const marker = join(dest, ".storefront-source")
const exists = existsSync(dest)
if (exists && (!existsSync(marker) || readFileSync(marker, "utf8").trim() !== revision))
  throw Error("Use a new destination or a matching integration snapshot.")
const delta = relative(source, exists ? realpathSync(dest) : realpathSync(dirname(dest)))
if (!isAbsolute(delta) && delta !== ".." && !delta.startsWith(".." + sep))
  throw Error("Destination must be outside the storefront.")
if (!exists) {
  mkdirSync(dest)
  for (const file of git("ls-files", "-z", "--", ...inputs)
    .split("\0")
    .filter(Boolean)) {
    if (process.platform === "win32" && file === "public/new images/gmt master ||.avif") continue
    const out = join(dest, file)
    mkdirSync(dirname(out), { recursive: true })
    copyFileSync(join(source, file), out)
  }
  writeFileSync(marker, revision + "\n", { flag: "wx" })
}
if (!existsSync(join(dest, ".gitignore"))) {
  writeFileSync(join(dest, ".gitignore"), ".env*\n.next/\nnode_modules/\n*.tsbuildinfo\n")
}
// Pin the review runtime independently of the storefront snapshot. Keep its
// manifest and lock in sync without running any lifecycle scripts on setup.
const runtime = { next: "16.5.1", react: "19.3.1", "react-dom": "19.3.1" }
const manifest = JSON.parse(readFileSync(join(dest, "package.json"), "utf8"))
if (Object.entries(runtime).some(([name, version]) => manifest.dependencies[name] !== version)) {
  const args = [
    "install",
    "--package-lock-only",
    "--save-exact",
    "--legacy-peer-deps",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
    ...Object.entries(runtime).map(([name, version]) => name + "@" + version),
  ]
  if (process.platform === "win32") {
    execFileSync("cmd.exe", ["/d", "/c", "npm.cmd", ...args], { cwd: dest, stdio: "inherit" })
  } else execFileSync("npm", args, { cwd: dest, stdio: "inherit" })
  console.log("Review dependencies updated. Run npm ci --legacy-peer-deps before building.")
}
const review = join(dest, "review")
// Always start from the snapshot's unmodified templates. A mismatched
// storefront revision must fail here, before any server credentials are copied.
const templates = ["header", "footer", "journal/post-card", "journal/category-listing"]
for (const name of templates) {
  const file = "components/" + name + ".tsx"
  const src = readFileSync(join(dest, "src", file), "utf8").replaceAll("\r\n", "\n")
  mkdirSync(dirname(join(review, file)), { recursive: true })
  writeFileSync(join(review, file), src)
}
execFileSync("git", ["-c", "core.autocrlf=false", "apply", "-"], {
  cwd: review,
  input: readFileSync(join(import.meta.dirname, "storefront.patch"), "utf8").replaceAll(
    "\r\n",
    "\n"
  ),
})
copyFileSync(
  join(dest, "src/components/journal/breadcrumb.tsx"),
  join(review, "components/journal/breadcrumb.tsx")
)
const optimized = join(review, "public", "optimized")
mkdirSync(optimized, { recursive: true })
copyFileSync(join(dest, "src/app/favicon.ico"), join(review, "public/favicon.ico"))
for (const logo of ["logo-light.avif", "logo-dark.avif"]) {
  copyFileSync(join(dest, "public", "optimized", logo), join(optimized, logo))
}
prepareTemplates(dest, review)
cpSync(join(import.meta.dirname, "review"), review, { recursive: true })
copyFileSync(join(import.meta.dirname, "../src/cache/policy.ts"), join(review, "runtime/policy.ts"))
copyFileSync(join(dest, "postcss.config.mjs"), join(review, "postcss.config.mjs"))
const fonts = join(review, "public", "fonts")
mkdirSync(fonts, { recursive: true })
for (const font of ["inter", "cormorant-garamond"]) {
  const pkg = join(import.meta.dirname, "..", "node_modules", "@fontsource-variable", font)
  copyFileSync(join(pkg, "files", font + "-latin-wght-normal.woff2"), join(fonts, font + ".woff2"))
  copyFileSync(join(pkg, "LICENSE"), join(fonts, font + "-LICENSE.txt"))
}
// Discover only the public photo origin, never the storefront's environment or API keys.
const res = await fetch("https://www.adematowatches.com/api/shop?first=1", {
  redirect: "error",
  signal: AbortSignal.timeout(15000),
})
if (!res.ok) throw Error("Cannot resolve the public inventory feed")
const inventory = new URL((await res.json()).watches[0].primaryImage).origin
if (!/^https:\/\/(pub-[a-f0-9]{32}\.r2\.dev|images\.adematowatches\.com)$/.test(inventory))
  throw Error("Review the changed public inventory origin")
writeFileSync(
  join(review, ".env.local"),
  "STOREFRONT_READ_TOKEN=" +
    token +
    "\nCMS_REVALIDATION_SECRET=" +
    secret +
    "\nR2_PUBLIC_BASE=" +
    inventory +
    "\n",
  { mode: 0o600 }
)
if (process.platform === "win32") {
  writeFileSync(
    join(dest, "Start-Journal.cmd"),
    [
      "@echo off",
      'cd /d "%~dp0"',
      'set "NEXT_TELEMETRY_DISABLED=1"',
      '"' +
        process.execPath +
        '" node_modules/next/dist/bin/next start review -H 127.0.0.1 -p 3100',
      "",
    ].join("\r\n")
  )
}
console.log("Prepared storefront review at", review, "from", revision)
