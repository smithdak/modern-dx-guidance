import { NextResponse, type NextRequest } from "next/server";
import { precompute } from "flags/next";
import { marketingPrecomputeFlags } from "./flags";

export const config = {
  matcher: ["/"],
};

export async function middleware(request: NextRequest) {
  let bucketCookieToSet: string | null = null;
  if (!request.cookies.get("dxp_bucket_id")) {
    const newId = crypto.randomUUID();
    bucketCookieToSet = newId;
    request.cookies.set("dxp_bucket_id", newId);
  }

  const code = await precompute(marketingPrecomputeFlags);
  const rewriteUrl = request.nextUrl.clone();
  rewriteUrl.pathname = `/${code}${request.nextUrl.pathname}`;

  const response = NextResponse.rewrite(rewriteUrl);
  if (bucketCookieToSet) {
    response.cookies.set("dxp_bucket_id", bucketCookieToSet, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 180,
    });
  }
  return response;
}
