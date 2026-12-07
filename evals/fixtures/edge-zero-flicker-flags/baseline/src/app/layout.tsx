export function AntiFlickerHead() {
  return (
    <head>
      <style>{`.async-hide { opacity: 0 !important }`}</style>
      <script
        dangerouslySetInnerHTML={{
          __html: `setTimeout(function(){ document.documentElement.className = ""; }, 4000);`,
        }}
      />
      <script src="https://cdn.optimizely.com/js/123456789.js"></script>
    </head>
  );
}
