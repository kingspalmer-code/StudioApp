/* Oatcake website enquiry form. Paste where the form should go:
   <script src="https://oatcake.xyz/embed.js" data-oatcake="your-link-name" async></script>
   Optional: data-accent="1f3a5f" (button colour), data-theme="dark", data-intro="0" (no heading). */
(function () {
  var scripts = document.querySelectorAll("script[data-oatcake]:not([data-oatcake-done])");
  var base = "";
  for (var i = 0; i < scripts.length; i++) {
    var s = scripts[i];
    s.setAttribute("data-oatcake-done", "1");
    base = new URL(s.src).origin;
    var q = [];
    ["accent", "theme", "intro"].forEach(function (k) {
      var v = s.getAttribute("data-" + k);
      if (v) q.push(k + "=" + encodeURIComponent(v.replace(/^#/, "")));
    });
    var f = document.createElement("iframe");
    f.src = base + "/r/" + encodeURIComponent(s.getAttribute("data-oatcake")) + "/embed" + (q.length ? "?" + q.join("&") : "");
    f.title = "Enquiry form";
    f.loading = "lazy";
    f.setAttribute("allow", "camera");
    f.style.cssText = "display:block;width:100%;max-width:680px;margin:0 auto;border:0;min-height:600px;background:transparent;color-scheme:normal";
    f.setAttribute("allowtransparency", "true");
    s.parentNode.insertBefore(f, s.nextSibling);
  }
  if (window.__oatcakeEmbed) return;
  window.__oatcakeEmbed = true;
  window.addEventListener("message", function (e) {
    if (!e.data || !e.data.oatcake) return;
    var frames = document.querySelectorAll("iframe");
    for (var j = 0; j < frames.length; j++) {
      if (frames[j].contentWindow !== e.source) continue;
      if (e.data.oatcake === "height") { frames[j].style.minHeight = "0"; frames[j].style.height = e.data.height + "px"; }
      if (e.data.oatcake === "sent") frames[j].scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });
})();
