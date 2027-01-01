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

  if (BUILD.tester) document.title = "Chain Burst (Test)";

  // Android back button: close whatever is on top, else leave the match, else exit.
  // Order matters: things that open on top of others come first.
  var App = cap.Plugins && cap.Plugins.App;
  if (!App) return;
  var closers = [
    ["colorWheelOverlay", null],                   // colour wheel: back just closes it
    ["achievementModal", "closeAchievementBtn"],   // can open on top of Stats
    ["statsModal", "closeStatsBtn"],
    ["leaderboardModal", "closeLeaderboardBtn"],
    ["replaysModal", "closeReplaysBtn"],
    ["vpvpModal", "vpvpCloseBtn"],
    ["boardEditor", "beBackBtn"],
    ["levelSelectModal", "closeLevelSelectBtn"],
    ["puzzleSelectModal", "closePuzzleSelectBtn"],
    ["adModal", "closeAdBtn"],
    ["tutorialOverlay", "tutSkipBtn"],
    ["levelIntroOverlay", null],                   // hide it, then leave the match below
    ["levelCompleteOverlay", "lcMenu"],
    ["puzzleModal", "pzMenu"],
    ["gameModal", "modalMenuBtn"],
  ];
  App.addListener("backButton", function () {
    var ul = $("unlockSheet");
    if (ul && ul.classList.contains("active")) { $("unlockClose").click(); return; }
    var setup = $("setupSheet");
    if (setup && setup.classList.contains("active")) { $("setupClose").click(); return; }
    var sheet = $("systemSidebar");
    if (sheet && sheet.classList.contains("active")) { $("closeSidebar").click(); return; }
    for (var i = 0; i < closers.length; i++) {
      var el = $(closers[i][0]);
      if (!shown(el)) continue;
      var btn = closers[i][1] && $(closers[i][1]);
      if (btn) { btn.click(); return; }
      el.style.display = "none";                   // no close button: just hide it
      if (closers[i][0] !== "levelIntroOverlay") return;
      break;                                       // intro: also leave the match
    }
    var gv = $("gameView");
    if (gv && gv.classList.contains("active")) { $("backBtn").click(); return; }
    // Any other open pop-up that is not listed above: hide it instead of exiting.
    var open = Array.prototype.filter.call(document.querySelectorAll(".modal-overlay"), shown);
    if (open.length) { open[open.length - 1].style.display = "none"; return; }
    var home = $("bnHome");                      // Shop or Looks: back to the Play page first
    if (home && !home.classList.contains("active")) { home.click(); return; }
    App.exitApp();
  });
})();
