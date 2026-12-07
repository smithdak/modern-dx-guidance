import { createInstance, type AlloyInstance } from "@adobe/alloy";

let alloyInstance: AlloyInstance | null = null;

export async function initAdobeAlloy(params: {
  datastreamId: string;
  orgId: string;
  edgeDomain?: string;
  isMigratingFromLegacy: boolean;
  initialConsent: "in" | "out" | "pending";
}): Promise<AlloyInstance> {
  if (alloyInstance) return alloyInstance;

  const alloy = createInstance({ name: "alloy" });

  await alloy("configure", {
    datastreamId: params.datastreamId,
    orgId: params.orgId,
    ...(params.edgeDomain ? { edgeDomain: params.edgeDomain } : {}),
    defaultConsent: params.initialConsent,
    idMigrationEnabled: params.isMigratingFromLegacy,
    targetMigrationEnabled: params.isMigratingFromLegacy,
    thirdPartyCookiesEnabled: false,
    clickCollectionEnabled: true,
  });

  alloyInstance = alloy;
  return alloy;
}

export async function updateAdobeConsent(
  alloy: AlloyInstance,
  granted: boolean,
): Promise<void> {
  await alloy("setConsent", {
    consent: [
      {
        standard: "Adobe",
        version: "2.0",
        value: {
          general: granted ? "in" : "out",
        },
      },
    ],
  });
}
