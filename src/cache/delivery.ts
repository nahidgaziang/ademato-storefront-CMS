// Only the webhook receives the revalidation secret. Never forward credentials
// through redirects, and never send reader-only aggregate tags to Cloudflare.
export async function deliver(
  tags: string[],
  env: Record<string, string | undefined>,
  send: typeof fetch = fetch
) {
  const origin = env.CMS_REVALIDATE_ORIGIN
  const secret = env.CMS_REVALIDATION_SECRET
  if (
    !origin ||
    !/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(origin) ||
    !secret ||
    !/^[a-f0-9]{64}$/.test(secret) ||
    secret === env.STOREFRONT_READ_TOKEN
  )
    throw Error("Invalid reader configuration")
  const post = (url: string, token: string, keys: string[]) =>
    send(url, {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ tags: keys }),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    })
  const reader = await post(origin + "/api/revalidate", secret, tags)
  if (reader.status !== 204) throw Error("Reader invalidation failed")

  const edge = tags.filter((tag) => tag !== "cms-placements" && tag !== "cms-featured")
  if (!edge.length) return
  const mode = env.CMS_CF_MODE ?? "dry-run"
  if (mode === "dry-run") {
    console.info("[editorial-cache] Cloudflare dry run", edge.join(","))
    return
  }
  const zone = env.CMS_CF_ZONE_ID
  const token = env.CMS_CF_API_TOKEN
  if (mode !== "live" || !zone || !/^[a-f0-9]{32}$/.test(zone) || !token)
    throw Error("Invalid Cloudflare configuration")
  const res = await post(
    "https://api.cloudflare.com/client/v4/zones/" + zone + "/purge_cache",
    token,
    edge
  )
  if (!res.ok || (await res.json()).success !== true) throw Error("Cloudflare purge failed")
}
