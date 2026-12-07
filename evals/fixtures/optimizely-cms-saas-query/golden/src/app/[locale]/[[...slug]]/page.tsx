import { notFound } from "next/navigation";
import { OptimizelyComposition } from "@optimizely/cms-sdk/react/server";
import { graphClient } from "../../../cms/graph-client";

interface PageProps {
  params: Promise<{ locale: string; slug?: string[] }>;
}

export default async function ExperiencePage({ params }: PageProps) {
  const { locale, slug = [] } = await params;
  const path = "/" + [locale, ...slug].join("/");

  const [item] = await graphClient.getContentByPath(path, {
    locales: [locale],
  });

  if (!item) {
    notFound();
  }

  return (
    <main data-locale={locale}>
      <OptimizelyComposition content={item} />
    </main>
  );
}
