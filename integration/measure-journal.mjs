import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

const cli = resolve(process.argv[2] || "", "node_modules/lighthouse/cli/index.js")
assert.equal(
  JSON.parse(readFileSync(resolve(process.argv[2], "node_modules/lighthouse/package.json"), "utf8"))
    .version,
  "13.8.0"
)
const runs = 3
const previous = process.argv.includes("--previous")
const targets = [
  previous
    ? ["baseline", "http://127.0.0.1:3115", "local-review"]
    : ["baseline", "http://127.0.0.1:3114", "journal-baseline"],
  ["cms", "http://127.0.0.1:3100", "local-review"],
]
const pages = [
  ["index", "/journal"],
  ["article", "/journal/creating-icons"],
]
const output = mkdtempSync(join(tmpdir(), "journal-audit-"))
console.log("Local reports", output)

// Warm both servers and verify the targets before opening any browser.
for (const [, path] of pages) {
  const titles = []
  for (const [, origin, mode] of targets) {
    const response = await fetch(origin + path, {
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    })
    assert.equal(response.status, 200)
    assert.equal(response.headers.get("x-storefront-mode"), mode)
    assert.match(response.headers.get("x-robots-tag") || "", /noindex/)
    const html = await response.text()
    const heading = html
      .match(/<h1\b[^>]*>(.*?)<\/h1>/s)?.[1]
      .replace(/<[^>]*>/g, "")
      .trim()
    assert.ok(heading && !/unavailable/i.test(heading), path)
    titles.push(heading)
  }
  assert.equal(titles[0], titles[1], path)
}

const results = []
for (let run = 1; run <= runs; run++) {
  for (const device of ["mobile", "desktop"]) {
    for (const [page, path] of pages) {
      for (const [side, origin] of run % 2 ? targets : [...targets].reverse()) {
        const url = origin + path
        const file = join(output, [run, device, page, side].join("-") + ".json")
        execFileSync(
          process.execPath,
          [
            cli,
            url,
            "--only-categories=performance,seo",
            "--output=json",
            "--output-path=" + file,
            "--quiet",
            "--no-enable-error-reporting",
            "--chrome-flags=--headless=new --disable-extensions --no-first-run",
            ...(device === "desktop" ? ["--preset=desktop"] : []),
          ],
          { timeout: 120000, stdio: "inherit" }
        )
        const report = JSON.parse(readFileSync(file, "utf8"))
        assert.equal(report.finalDisplayedUrl, url)
        assert.equal(report.configSettings.formFactor, device)
        assert.ok(!report.runtimeError)
        const { categories, audits } = report
        const metric = (id) => {
          const value = audits[id]?.numericValue
          assert.ok(Number.isFinite(value), id)
          return value
        }
        const requests = audits["network-requests"].details.items
        const sizes = audits["resource-summary"].details.items
        const size = (type) =>
          Math.round(sizes.find((r) => r.resourceType === type).transferSize / 1024)
        const failed = requests
          .filter((r) => r.statusCode >= 400)
          .map((r) => new URL(r.url).pathname)
        const seoFailures = categories.seo.auditRefs
          .filter((r) => audits[r.id].score === 0)
          .map((r) => r.id)
        const row = {
          run,
          device,
          page,
          side,
          version: report.lighthouseVersion,
          performance: Math.round(categories.performance.score * 100),
          seo: Math.round(categories.seo.score * 100),
          fcp: Math.round(metric("first-contentful-paint")),
          lcp: Math.round(metric("largest-contentful-paint")),
          tbt: Math.round(metric("total-blocking-time")),
          cls: Number(metric("cumulative-layout-shift").toFixed(4)),
          kib: Math.round(metric("total-byte-weight") / 1024),
          images: size("image"),
          scripts: size("script"),
          resizedImages: requests.filter(
            (r) =>
              r.resourceType === "Image" &&
              r.url.includes("/editorial-media/") &&
              new URL(r.url).searchParams.has("w")
          ).length,
          seoFailures,
          failed,
          warnings: report.runWarnings,
        }
        console.log(
          run,
          device,
          page,
          side,
          row.performance,
          row.seo,
          row.lcp,
          row.tbt,
          row.cls,
          row.kib,
          failed.length
        )
        results.push(row)
        writeFileSync(join(output, "results.json"), JSON.stringify(results, null, 2))
      }
    }
  }
}
const median = (values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]
const groups = Map.groupBy(results, (r) => [r.device, r.page, r.side].join(" "))
for (const [group, rows] of groups) {
  const metrics = ["performance", "seo", "fcp", "lcp", "tbt", "cls", "kib", "images", "scripts"]
  console.log(group, Object.fromEntries(metrics.map((m) => [m, median(rows.map((r) => r[m]))])))
}
const issues = results.filter(
  (r) => r.failed.length || r.seoFailures.some((id) => id !== "is-crawlable")
)
for (const warning of new Set(results.flatMap((r) => r.warnings))) console.warn(warning)
if (issues.length) {
  console.warn("Check request or SEO failures in results.json", issues.length)
  process.exitCode = 1
}
