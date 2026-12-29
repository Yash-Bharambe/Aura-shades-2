import { NextRequest, NextResponse } from "next/server";

export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  if (pathname === "/") {
    return NextResponse.redirect(new URL(`/en${search}`, req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/"],
};
