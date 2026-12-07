export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function buildProductGraphJsonLd(input: {
  url: string;
  name: string;
  sku: string;
  price: number;
  currency: string;
  breadcrumbs: Array<{ name: string; url: string }>;
}): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Product",
        "@id": `${input.url}#product`,
        name: input.name,
        sku: input.sku,
        offers: {
          "@type": "Offer",
          url: input.url,
          priceCurrency: input.currency,
          price: input.price.toFixed(2),
          availability: "https://schema.org/InStock",
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: input.breadcrumbs.map((crumb, idx) => ({
          "@type": "ListItem",
          position: idx + 1,
          name: crumb.name,
          item: crumb.url,
        })),
      },
    ],
  };
}
