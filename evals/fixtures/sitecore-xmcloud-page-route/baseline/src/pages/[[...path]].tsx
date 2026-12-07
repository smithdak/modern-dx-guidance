import { SitecoreContext, Placeholder } from "@sitecore-jss/sitecore-jss-nextjs";

export function LegacyPage({ layoutData, componentFactory }: { layoutData: unknown; componentFactory: unknown }) {
  return (
    <SitecoreContext componentFactory={componentFactory as never} layoutData={layoutData as never}>
      <main>
        <Placeholder name="jss-main" rendering={(layoutData as { sitecore: { route: unknown } }).sitecore.route as never} />
      </main>
    </SitecoreContext>
  );
}
