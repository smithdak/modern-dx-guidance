"use client";

import { useEffect, useRef } from "react";
import { paymentFlow } from "@commercetools/checkout-browser-sdk";

export function CommercetoolsPaymentMount({
  sessionId,
  projectKey,
  region,
  locale,
  onOrderComplete,
}: {
  sessionId: string;
  projectKey: string;
  region: "eu" | "us" | "au";
  locale: string;
  onOrderComplete: (orderId: string) => void;
}) {
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    paymentFlow({
      projectKey,
      region,
      sessionId,
      locale,
      onSubmit: async () => {
        const res = await fetch("/api/checkout/validate-stock", { method: "POST" });
        if (!res.ok) {
          return {
            status: "error",
            message: "Inventory changed while checking out. Please review your cart.",
          };
        }
        return { status: "success" };
      },
      onInfo: (message) => {
        if (message.code === "checkout_completed" && message.payload?.order?.id) {
          onOrderComplete(String(message.payload.order.id));
        }
      },
    });
  }, [sessionId, projectKey, region, locale, onOrderComplete]);

  return <div id="ctc-payment-container" />;
}
