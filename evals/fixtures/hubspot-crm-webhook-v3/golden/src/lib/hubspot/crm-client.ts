const HUBSPOT_API_VERSION = "2026-03";
const HUBSPOT_BASE = `https://api.hubapi.com/crm/objects/${HUBSPOT_API_VERSION}`;

export interface HubSpotContactInput {
  email: string;
  firstname?: string;
  lastname?: string;
}

export async function searchContactByEmail(
  email: string,
  bearerToken: string,
): Promise<{ id: string; properties: Record<string, string | null> } | null> {
  const response = await fetch(`${HUBSPOT_BASE}/contacts/search`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${bearerToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      filterGroups: [
        {
          filters: [{ propertyName: "email", operator: "EQ", value: email }],
        },
      ],
      properties: ["email", "firstname", "lastname"],
      limit: 1,
    }),
  });

  if (!response.ok) {
    throw new Error(`HubSpot search failed: ${response.status}`);
  }

  const data = (await response.json()) as {
    results: Array<{ id: string; properties: Record<string, string | null> }>;
  };
  return data.results[0] ?? null;
}

export async function createContact(
  input: HubSpotContactInput,
  bearerToken: string,
): Promise<{ id: string }> {
  const response = await fetch(`${HUBSPOT_BASE}/contacts`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${bearerToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ properties: input }),
  });

  if (!response.ok) {
    throw new Error(`HubSpot createContact failed: ${response.status}`);
  }
  return (await response.json()) as { id: string };
}
