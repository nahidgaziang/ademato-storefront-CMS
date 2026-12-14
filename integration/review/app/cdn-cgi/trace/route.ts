// Simulate the edge's region lookup locally. Cookie preferences still use
// the storefront's real consent UI and are scoped to the review browser.
export function GET() {
  return new Response("loc=US\n", { headers: { "Content-Type": "text/plain" } })
}
