export interface Ga4PurchaseInput {
  measurementId: string;
  apiSecret: string;
  clientId: string;
  sessionId?: string;
  transactionId: string;
  currency: string;
  value: number;
  items: Array<{
    item_id: string;
    item_name: string;
    price: number;
    quantity: number;
  }>;
  debug?: boolean;
}

export async function sendGa4Purchase(input: Ga4PurchaseInput): Promise<{
  ok: boolean;
  validationMessages: Array<{ fieldPath?: string; description: string; validationCode: string }>;
}> {
  const endpointPath = input.debug ? "/debug/mp/collect" : "/mp/collect";
  const url = new URL(`https://www.google-analytics.com${endpointPath}`);
  url.searchParams.set("measurement_id", input.measurementId);
  url.searchParams.set("api_secret", input.apiSecret);

  const body = {
    client_id: input.clientId,
    events: [
      {
        name: "purchase",
        params: {
          transaction_id: input.transactionId,
          currency: input.currency,
          value: input.value,
          ...(input.sessionId ? { session_id: input.sessionId } : {}),
          engagement_time_msec: 100,
          items: input.items,
        },
      },
    ],
  };

  const res = await fetch(url.toString(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (input.debug) {
    const json = (await res.json()) as {
      validationMessages?: Array<{ fieldPath?: string; description: string; validationCode: string }>;
    };
    const validationMessages = json.validationMessages ?? [];
    return { ok: res.ok && validationMessages.length === 0, validationMessages };
  }

  return { ok: res.status === 204 || res.ok, validationMessages: [] };
}
