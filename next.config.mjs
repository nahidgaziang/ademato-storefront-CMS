import { withPayload } from "@payloadcms/next/withPayload"

const config = withPayload({
  poweredByHeader: false,
  outputFileTracingRoot: import.meta.dirname,
  turbopack: { root: import.meta.dirname },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
      {
        source: "/preview/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/api/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          {
            key: "Content-Security-Policy",
            value: "default-src 'none'; base-uri 'none'; frame-ancestors 'none'",
          },
        ],
      },
    ]
  },
  async redirects() {
    return [{ source: "/", destination: "/admin", permanent: false }]
  },
})

// Payload 3.96 pins Sass 1.77, which warns when asked to silence the
// later @import deprecation. Leave other compiler diagnostics untouched.
config.sassOptions.silenceDeprecations = config.sassOptions.silenceDeprecations.filter(
  (id) => id !== "import"
)

export default config
