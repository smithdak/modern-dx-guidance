import type { NextFetchEvent, NextRequest } from "next/server";
import {
  defineMiddleware,
  LocaleMiddleware,
  AppRouterMultisiteMiddleware,
  RedirectsMiddleware,
} from "@sitecore-content-sdk/nextjs/middleware";
import sitecoreConfig from "../sitecore.config";

const locale = new LocaleMiddleware({
  locales: ["en", "fr-CA"],
  defaultLocale: sitecoreConfig.defaultLanguage,
});
const multisite = new AppRouterMultisiteMiddleware(sitecoreConfig);
const redirects = new RedirectsMiddleware(sitecoreConfig);

export function middleware(req: NextRequest, ev: NextFetchEvent) {
  return defineMiddleware(locale, multisite, redirects).exec(req, ev);
}

export const config = {
  matcher: ["/((?!api/|_next/|healthz|sitecore/api/|favicon.ico|robots.txt|sitemap.*\\.xml).*)"],
};
