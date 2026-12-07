export function anonymizeIpAddress(rawIp) {
  const trimmed = String(rawIp || "").trim();
  if (!trimmed) {
    return "";
  }
  if (trimmed.includes(".")) {
    const octets = trimmed.split(".");
    if (octets.length === 4) {
      return octets.slice(0, 3).join(".") + ".0";
    }
    return "";
  }
  if (trimmed.includes(":")) {
    const groups = trimmed.split(":");
    return groups.slice(0, 3).join(":") + "::";
  }
  return "";
}

export function getAnonymizedIpAddress(rawIp) {
  return anonymizeIpAddress(rawIp);
}

export function buildRedactedServerPayload(event, rawIp) {
  return {
    ...event,
    ip_override: getAnonymizedIpAddress(rawIp),
  };
}
