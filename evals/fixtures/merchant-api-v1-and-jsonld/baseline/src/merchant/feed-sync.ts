export async function insertLegacyShoppingProduct(
  merchantId: string,
  accessToken: string,
  product: Record<string, unknown>,
) {
  const url = `https://shoppingcontent.googleapis.com/content/v2.1/${merchantId}/products`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(product),
  });
  return res.json();
}
