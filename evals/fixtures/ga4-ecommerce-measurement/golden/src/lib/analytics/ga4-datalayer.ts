export interface Ga4Item {
  item_id: string;
  item_name: string;
  price: number;
  quantity: number;
}

type Ga4EcommerceEvent =
  | { event: "view_item"; ecommerce: { currency: string; value: number; items: Ga4Item[] } }
  | {
      event: "purchase";
      ecommerce: {
        transaction_id: string;
        currency: string;
        value: number;
        items: Ga4Item[];
      };
    };

declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
  }
}

export function pushGa4EcommerceEvent(payload: Ga4EcommerceEvent): void {
  if (typeof window === "undefined") return;
  window.dataLayer = window.dataLayer ?? [];
  window.dataLayer.push({ ecommerce: null });
  window.dataLayer.push(payload);
}
