export interface MerchantProductInputPayload {
  offerId: string;
  contentLanguage: string;
  feedLabel: string;
  productAttributes: {
    title: string;
    description: string;
    link: string;
    imageLink: string;
    availability: "IN_STOCK" | "OUT_OF_STOCK" | "PREORDER";
    condition: "NEW" | "REFURBISHED" | "USED";
    price: {
      amountMicros: string;
      currencyCode: string;
    };
  };
}

export async function upsertMerchantProductInput(params: {
  merchantAccountId: string;
  dataSourceName: string;
  payload: MerchantProductInputPayload;
  accessToken: string;
}): Promise<{ name: string }> {
  const url = new URL(
    `https://merchantapi.googleapis.com/products/v1/accounts/${params.merchantAccountId}/productInputs:insert`,
  );
  url.searchParams.set("dataSource", params.dataSourceName);

  const response = await fetch(url.toString(), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(params.payload),
  });

  if (!response.ok) {
    throw new Error(`ProductInput insert failed: ${response.status}`);
  }
  return (await response.json()) as { name: string };
}
