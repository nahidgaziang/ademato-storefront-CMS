import path from "node:path"

if (
  !/^https:\/\/(pub-[a-f0-9]{32}\.r2\.dev|images\.adematowatches\.com)$/.test(
    process.env.R2_PUBLIC_BASE ?? ""
  )
)
  throw Error("Run integration/setup.mjs to configure the public inventory source.")
if (
  process.env.NEXT_PUBLIC_R2_PUBLIC_BASE ||
  process.env.UPSTASH_REDIS_URL ||
  process.env.UPSTASH_REDIS_TOKEN
)
  throw Error(
    "Use only the generated local review environment. Remove inherited service overrides."
  )

export default {
  outputFileTracingRoot: path.resolve(import.meta.dirname, ".."),
  poweredByHeader: false,
  // Keep the publication check on every image read, including withdrawals.
  images: { unoptimized: true },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Cache-Control", value: "private, no-store" },
          { key: "X-Storefront-Mode", value: "local-review" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.r2.dev https://images.adematowatches.com; connect-src 'self' https://*.r2.dev https://images.adematowatches.com; frame-ancestors 'none'; frame-src 'none'; object-src 'none'; form-action 'self'; base-uri 'self'",
          },
        ],
      },
    ]
  },
}
