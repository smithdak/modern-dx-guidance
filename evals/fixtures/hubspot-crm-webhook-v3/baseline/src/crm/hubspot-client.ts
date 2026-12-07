export async function getLegacyHubSpotContact(email: string, apiKey: string) {
  const url = `https://api.hubapi.com/contacts/v1/contact/email/${encodeURIComponent(email)}/profile?hapikey=${apiKey}`;
  const res = await fetch(url);
  return res.json();
}
