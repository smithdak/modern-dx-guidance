import { data, type ActionFunctionArgs } from "react-router";
import type { CartLineInput } from "@shopify/hydrogen/storefront-api-types";

export async function action({ request, context }: ActionFunctionArgs) {
  const { cart } = context as {
    cart: {
      addLines: (lines: CartLineInput[]) => Promise<{
        cart: { id: string };
        errors?: unknown[];
        userErrors?: unknown[];
      }>;
      setCartId: (id: string) => Headers;
    };
  };
  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "");

  if (intent === "add") {
    const merchandiseId = String(formData.get("merchandiseId") ?? "");
    const quantity = Number(formData.get("quantity") ?? 1);

    if (
      !merchandiseId.startsWith("gid://shopify/ProductVariant/") ||
      !Number.isInteger(quantity) ||
      quantity < 1
    ) {
      return data({ error: "Invalid variant or quantity" }, { status: 400 });
    }

    const lines: CartLineInput[] = [{ merchandiseId, quantity }];
    const result = await cart.addLines(lines);

    if (result.errors?.length || result.userErrors?.length) {
      return data(
        { errors: result.errors ?? result.userErrors },
        { status: 400 },
      );
    }

    const headers = cart.setCartId(result.cart.id);
    return data({ cart: result.cart }, { headers });
  }

  return data({ error: "Unsupported cart intent" }, { status: 405 });
}
