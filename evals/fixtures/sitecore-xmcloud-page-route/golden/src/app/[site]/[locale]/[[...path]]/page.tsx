import { notFound } from "next/navigation";
import { SitecoreProvider, Placeholder } from "@sitecore-content-sdk/nextjs";
import { sitecoreClient } from "../../../../lib/sitecore-client";
import sitecoreConfig from "../../../../../sitecore.config";

interface PageProps {
  params: Promise<{ site: string; locale: string; path?: string[] }>;
}

const componentMap = new Map();

export default async function SitecoreRoutePage({ params }: PageProps) {
  const { site, locale, path = [] } = await params;
  const routePath = "/" + path.join("/");
  const page = await sitecoreClient.getPage(routePath, { site, locale });

  if (!page) {
    notFound();
  }

  return (
    <SitecoreProvider componentMap={componentMap} page={page} api={sitecoreConfig.api}>
      <main>
        <Placeholder name="headless-main" rendering={page.layout.sitecore.route} />
      </main>
    </SitecoreProvider>
  );
}
