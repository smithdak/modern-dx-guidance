import type { AlloyInstance } from "@adobe/alloy";

export async function sendXdmPurchaseEvent(
  alloy: AlloyInstance,
  input: {
    orderId: string;
    currency: string;
    total: number;
    crmId?: string;
    hashedEmailSha256?: string;
  },
): Promise<void> {
  const identityMap: Record<
    string,
    Array<{
      id: string;
      authenticatedState: "authenticated" | "ambiguous" | "loggedOut";
      primary?: boolean;
    }>
  > = {};

  if (input.crmId) {
    identityMap["CRM_ID"] = [
      { id: input.crmId, authenticatedState: "authenticated", primary: true },
    ];
  }
  if (input.hashedEmailSha256) {
    identityMap["Email_LC_SHA256"] = [
      {
        id: input.hashedEmailSha256,
        authenticatedState: input.crmId ? "authenticated" : "ambiguous",
        primary: !input.crmId,
      },
    ];
  }

  await alloy("sendEvent", {
    xdm: {
      eventType: "commerce.purchases",
      identityMap,
      commerce: {
        order: {
          purchaseID: input.orderId,
          priceTotal: input.total,
          currencyCode: input.currency,
        },
        purchases: { value: 1 },
      },
    },
  });
}
