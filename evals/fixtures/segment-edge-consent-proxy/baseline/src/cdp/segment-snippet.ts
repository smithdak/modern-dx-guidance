export function getLegacySegmentHtml(writeKey: string): string {
  return `
    <script>
      var analytics = window.analytics = window.analytics || [];
      analytics.SNIPPET_VERSION = "4.15.3";
      analytics.load("${writeKey}");
      var s = document.createElement("script");
      s.src = "https://cdn.segment.com/analytics.js/v1/" + "${writeKey}" + "/analytics.min.js";
    </script>
  `;
}
