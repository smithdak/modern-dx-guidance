declare class AppMeasurement {
  account: string;
  t(): void;
}
declare const Visitor: { getInstance: (orgId: string) => unknown };
declare function mboxCreate(name: string): void;

export function trackAdobeLegacy(orgId: string): void {
  Visitor.getInstance(orgId);
  const s = new AppMeasurement();
  s.account = "exampleprod";
  s.t();
  mboxCreate("hero-banner");
}
