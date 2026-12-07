import { contentType } from "@optimizely/cms-sdk";

export const HeroElementType = contentType({
  key: "HeroElement",
  baseType: "_component",
  displayName: "Hero Element",
  compositionBehaviors: ["elementEnabled", "sectionEnabled"],
  properties: {
    eyebrow: { type: "string", maxLength: 80 },
    headline: { type: "string", required: true, maxLength: 140 },
    ctaLabel: { type: "string", maxLength: 40 },
    ctaHref: { type: "url" },
  },
});

export const LandingExperienceType = contentType({
  key: "LandingExperience",
  baseType: "_experience",
  displayName: "Landing Experience",
  properties: {
    seoTitle: { type: "string", maxLength: 70 },
    seoDescription: { type: "string", maxLength: 160 },
  },
});
