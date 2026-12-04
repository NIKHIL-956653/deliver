// js/native.js — small fixes that only apply inside the Android app (Capacitor).
// Does nothing on the website.
(function () {
  var cap = window.Capacitor;
  if (!cap || !cap.isNativePlatform || !cap.isNativePlatform()) return;
  var BUILD = window.NEON_BUILD || {};
  var $ = function (id) { return document.getElementById(id); };
  var shown = function (el) { return !!el && getComputedStyle(el).display !== "none" && el.getClientRects().length > 0; };

  // No "install app" button inside the installed app.
  var inst = $("installBtn"); if (inst) inst.remove();

  // No real ads yet: reward buttons become plain free rewards.
  if (BUILD.noAds) {
    var w = $("watchAdBtn"); if (w) w.textContent = "🎁 Get 3 free hints";
    var s1 = $("sagaSkipBtn"); if (s1) s1.textContent = "⏭ Skip Level";
    var s2 = $("modalSkipBtn"); if (s2) s2.textContent = "⏭ Skip Level";
  }
  // The lag tip points to "the web version"; in the app, just point to the setting.
  var pn = document.querySelector("#perfNote .pn-text span");
  if (pn) pn.innerHTML = "Set <b>Graphics → Low</b> and try the <b>Classic</b> theme for silky-smooth chains.";
  if (BUILD.tester) document.title = "Chain Reaction (Test)";

  // Android back button: close the top sheet/modal, else leave the match, else exit.
  var App = cap.Plugins && cap.Plugins.App;
  if (!App) return;
  App.addListener("backButton", function () {
    var pw = $("paywallSheet");
    if (pw && pw.classList.contains("active")) { $("paywallClose").click(); return; }
    var sheet = $("systemSidebar");
    if (sheet && sheet.classList.contains("active")) { $("closeSidebar").click(); return; }
    var closers = [
      ["levelSelectModal", "closeLevelSelectBtn"], ["puzzleSelectModal", "closePuzzleSelectBtn"],
      ["adModal", "closeAdBtn"],
    ];
    for (var i = 0; i < closers.length; i++) {
      if (shown($(closers[i][0]))) { $(closers[i][1]).click(); return; }
    }
    var gv = $("gameView");
    if (gv && gv.classList.contains("active")) { $("backBtn").click(); return; }
    App.exitApp();
  });
})();
