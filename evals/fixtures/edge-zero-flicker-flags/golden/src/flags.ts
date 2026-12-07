import { dedupe, flag } from "flags/next";
import { vercelAdapter } from "@flags-sdk/vercel";
import type { ReadonlyRequestCookies } from "flags";

interface Entities {
  visitor?: { bucketId: string; country?: string };
}

export const identifyVisitor = dedupe(
  ({
    cookies,
    headers,
  }: {
    cookies: ReadonlyRequestCookies;
    headers: Headers;
  }): Entities => {
    const bucketId = cookies.get("dxp_bucket_id")?.value ?? "anonymous";
    const country = headers.get("x-vercel-ip-country") ?? undefined;
    return { visitor: { bucketId, country } };
  },
);

export const heroLayoutExperiment = flag<"control" | "video-hero", Entities>({
  key: "hero-layout-experiment",
  description: "Zero-flicker homepage hero layout test",
  defaultValue: "control",
  options: [
    { value: "control", label: "Control" },
    { value: "video-hero", label: "Video Hero" },
  ],
  adapter: vercelAdapter(),
  identify: identifyVisitor,
});

export const marketingPrecomputeFlags = [heroLayoutExperiment] as const;
