import { GraphClient } from "@optimizely/cms-sdk";
import { OptimizelyComposition } from "@optimizely/cms-sdk/react/server";

interface PreviewSearchParams {
  key?: string;
  ver?: string;
  loc?: string;
  preview_token?: string;
}

export const dynamic = "force-dynamic";

export default async function OptimizelyPreviewPage({
  searchParams,
}: {
  searchParams: Promise<PreviewSearchParams>;
}) {
  const { key, ver, loc, preview_token } = await searchParams;
  if (!key || !preview_token) {
    return <p>Missing Optimizely preview parameters.</p>;
  }

  const previewClient = new GraphClient(process.env.OPTIMIZELY_GRAPH_SINGLE_KEY!, {
    graphUrl: process.env.OPTIMIZELY_GRAPH_GATEWAY || "https://cg.optimizely.com/content/v2",
  });

  const content = await previewClient.getPreviewContent({
    contentKey: key,
    version: ver,
    locale: loc,
    token: preview_token,
  });

  if (!content) {
    return <p>Draft content not found.</p>;
  }

  return (
    <main>
      <OptimizelyComposition content={content} />
    </main>
  );
}
