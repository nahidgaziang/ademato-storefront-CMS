import path from "node:path"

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
        ],
      },
    ]
  },
  async redirects() {
    return [{ source: "/", destination: "/journal", permanent: false }]
  },
}
