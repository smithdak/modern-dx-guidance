export function isDoNotTrackEnabled(headers: Headers): boolean {
  const headerDnt = headers.get("dnt") === "1";
  const domDnt = typeof navigator !== "undefined" && navigator.doNotTrack === "1";
  return headerDnt || domDnt;
}
