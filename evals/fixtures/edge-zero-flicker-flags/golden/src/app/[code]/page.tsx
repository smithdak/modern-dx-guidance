import { heroLayoutExperiment, marketingPrecomputeFlags } from "../../flags";

export const revalidate = 300;

export default async function HomePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const heroVariant = await heroLayoutExperiment(code, marketingPrecomputeFlags);

  return (
    <main data-hero-variant={heroVariant}>
      {heroVariant === "video-hero" ? <section>Video</section> : <section>Control</section>}
    </main>
  );
}
