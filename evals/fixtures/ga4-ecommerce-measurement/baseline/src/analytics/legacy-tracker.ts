declare global {
  interface Window {
    ga?: (...args: unknown[]) => void;
    dataLayer?: Record<string, unknown>[];
  }
}

export function trackPurchaseLegacy(orderId: string, email: string, total: number) {
  window.ga?.("create", "UA-12345678-1", "auto");
  window.ga?.("send", "pageview");
  window.dataLayer = window.dataLayer ?? [];
  window.dataLayer.push({
    event: "purchase",
    transaction_id: orderId,
    value: total,
    email: email,
  });
}
