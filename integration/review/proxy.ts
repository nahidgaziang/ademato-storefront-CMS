import { NextResponse, type NextRequest } from "next/server"
import { edgeTags } from "./runtime/policy"

export function proxy(request: NextRequest) {
  const response = NextResponse.next()
  const tags = edgeTags(request.nextUrl.pathname)
  if (tags.length) response.headers.set("Cache-Tag", tags.join(","))
  return response
}

export const config = {
  matcher: ["/((?!api/|_next/|cdn-cgi/|optimized/|fonts/|favicon.ico|robots.txt).*)"],
}
