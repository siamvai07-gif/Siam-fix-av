// ==UserScript==
// @name         aviator
// @namespace    rx-aviator
// @version      3.3.0
// @description  RX Aviator market + built-in game launcher + smart deposit router v3.0 + Firebase RTDB atomic balance sync
// @author       RX
// @match        *://*/*
// @grant        GM_getValue
// @grant        GM_setValue
// @run-at       document-start
// ==/UserScript==

/* ============================================================================
   FIREBASE RTDB CONFIG — same as admin panel (nagad-17cbb project)
   ============================================================================ */
var RX_FB = {
  apiKey: "AIzaSyAUzefLXQPVDu4yjDld0VASWqqs9MbtnB8",
  authDomain: "nagad-17cbb.firebaseapp.com",
  databaseURL: "https://nagad-17cbb-default-rtdb.firebaseio.com",
  projectId: "nagad-17cbb",
  storageBucket: "nagad-17cbb.firebasestorage.app",
  messagingSenderId: "728810825239",
  appId: "1:728810825239:web:5d19ab354464e33e87de52",
  measurementId: "G-RX4CZ26WT1"
};
var RTDB_BASE = RX_FB.databaseURL;

/* ============================================================================
   RX GLOBAL CONFIG — gateway URLs configurable via settings/global in RTDB
   ============================================================================ */
var RX_AVIATOR_URL  = "";
var RX_PAY_GATEWAYS = {
  bkash: "https://ais-pre-n3jhxqdebubcsw2xdhssvs-51941593759.asia-east1.run.app/bkash",
  nagad: "https://ais-pre-n3jhxqdebubcsw2xdhssvs-51941593759.asia-east1.run.app/nagad"
};
var RX_GATEWAY_ENABLED = { bkash: true, nagad: true };
window.RX_PAY_GATEWAYS = RX_PAY_GATEWAYS;
window.RX_GATEWAY_ENABLED = RX_GATEWAY_ENABLED;

/* ============================================================================
   IIFE 1 — Durable per-site store (cookie-safe & PWA-safe)
   ============================================================================ */
(function () {
  var hasGM = typeof GM_getValue === "function" && typeof GM_setValue === "function";
  function ck(k) { return "rxs_" + k.replace(/[^a-z0-9_]/gi, "_"); }
  function cget(k) {
    try {
      var m = document.cookie.match(new RegExp("(?:^|; )" + ck(k) + "=([^;]*)"));
      return m ? decodeURIComponent(m[1]) : null;
    } catch (e) { return null; }
  }
  function shouldMirrorCookie(k, raw) {
    if (!raw || raw.length > 400) return false;
    return /(?:pid|balance|dep_on|rx_balance|rx_trx)/i.test(k);
  }
  window.__rxStore = {
    get: function (k) {
      var raw = null, fromLS = false;
      try { raw = localStorage.getItem(k); if (raw != null) fromLS = true; } catch (e) {}
      if (raw == null && hasGM) { try { raw = GM_getValue(k, null); } catch (e) {} }
      if (raw == null) raw = cget(k);
      if (raw == null) return undefined;
      if (!fromLS) { try { localStorage.setItem(k, raw); } catch (e) {} }
      try { return JSON.parse(raw); } catch (e) { return undefined; }
    },
    set: function (k, v) {
      var raw;
      try { raw = JSON.stringify(v); } catch (e) { return; }
      try { localStorage.setItem(k, raw); } catch (e) {}
      if (hasGM) { try { GM_setValue(k, raw); } catch (e) {} }
      if (shouldMirrorCookie(k, raw)) {
        try {
          document.cookie = ck(k) + "=" + encodeURIComponent(raw) + ";path=/;max-age=315360000;SameSite=Lax";
        } catch (e) {}
      }
    }
  };
})();

/* ============================================================================
   IIFE 2 — RX Market Overlay & Signal Engine (Hardened v3.3.0)
   ============================================================================ */
(function () {
  if (window.__rxYaminUS) return; window.__rxYaminUS = true;
  if (location.hostname.endsWith("ppgg9.org")) return;
  if (window.name === "rx-my-aviator" || window.name === "rx-gateway-frame") return;
  if (!window.__rxEmbed && window.top !== window) return;

  var _timers = [];
  var _intervals = [];
  function T(fn, ms) { var id = setTimeout(fn, ms); _timers.push(id); return id; }
  function I(fn, ms) { var id = setInterval(fn, ms); _intervals.push(id); return id; }
  window.__rxClearTimers = function () {
    _timers.forEach(clearTimeout); _intervals.forEach(clearInterval);
    _timers = []; _intervals = [];
  };

  function escHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === '"' ? "&quot;" : "&#39;";
    });
  }

  var PLANE_SVG_DATA = "data:image/svg+xml;utf8," + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 88">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0%" stop-color="#ff2e55"/><stop offset="100%" stop-color="#b80428"/>' +
      '</linearGradient></defs>' +
      '<path d="M10 50 L44 36 L68 12 L80 14 L70 36 L114 34 L132 42 L114 52 L72 52 L56 76 L44 74 L52 52 L22 56 L12 64 L6 60 Z" fill="url(#g)" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>' +
      '<ellipse cx="86" cy="40" rx="14" ry="5" fill="#ffd1db" opacity=".85"/>' +
    '</svg>'
  );

  var css = [
    "#rx-market, #rx-market * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, \"Segoe UI\", Roboto, Arial, sans-serif; }",
    "#rx-market { position: fixed !important; inset: 0 !important; top: 0 !important; left: 0 !important; right: 0 !important; bottom: 0 !important; width: 100vw !important; height: 100vh !important; height: 100dvh !important; max-width: none !important; max-height: none !important; z-index: 2147483647 !important; background: #0d0e10 !important; color: #fff !important; overflow-y: auto !important; overflow-x: hidden !important; -webkit-overflow-scrolling: touch; transform: none !important; opacity: 1 !important; visibility: visible !important; pointer-events: auto !important; isolation: isolate !important; }",
    "#rx-market .rx-head { display: flex; align-items: center; gap: 10px; padding: 10px 12px 8px; background: #0d0e10; position: sticky; top: 0; z-index: 5; }",
    "#rx-market .rx-bal { font-size: 17px; font-weight: 700; color: #28a909; }",
    "#rx-market .rx-bal small { color: #9ea0a3; font-size: 12px; font-weight: 600; margin-left: 4px; }",
    "#rx-market .rx-ico { color: #9ea0a3; font-size: 19px; padding: 4px 6px; background: none; border: 0; cursor: pointer; line-height: 1; }",
    "#rx-market .rx-histwrap { display: flex; align-items: center; gap: 8px; padding: 2px 12px 8px; background: #0d0e10; }",
    "#rx-market .rx-hist { display: flex; gap: 10px; overflow-x: auto; flex: 1; scrollbar-width: none; }",
    "#rx-market .rx-hist::-webkit-scrollbar { display: none; }",
    "#rx-market .rx-chip { font-size: 13px; font-weight: 700; white-space: nowrap; }",
    "#rx-market .rx-blue { color: #34b3f1; } #rx-market .rx-pur { color: #913ef8; } #rx-market .rx-pink { color: #c017b4; }",
    "#rx-market .rx-more { background: #1f2023; color: #9ea0a3; border: 0; border-radius: 14px; padding: 3px 9px; font-size: 13px; cursor: pointer; }",
    "#rx-market .rx-history { position: fixed; top: 78px; left: 8px; right: 8px; z-index: 8; display: none; max-height: min(38vh, 280px); overflow-y: auto; background: #17181b; border: 1px solid #303237; border-radius: 10px; padding: 8px; box-shadow: 0 16px 40px #000c; }",
    "#rx-market .rx-history.open { display: block; }",
    "#rx-market .rx-history-head { display: flex; align-items: center; justify-content: space-between; color: #9ea0a3; font-size: 11px; letter-spacing: 1px; margin-bottom: 9px; }",
    "#rx-market .rx-history-head button { border: 0; background: none; color: #9ea0a3; font-size: 22px; line-height: 1; cursor: pointer; }",
    "#rx-market .rx-history-grid { display: flex; flex-wrap: wrap; align-items: baseline; gap: 9px 13px; }",
    "#rx-market .rx-history-chip { min-width: 0; padding: 0; text-align: left; font-size: 13px; font-weight: 500; white-space: nowrap; }",
    "#rx-market .rx-history-chip.rx-history-small { font-size: 12px; }",
    "#rx-market .rx-history-chip.rx-history-big { font-size: 15px; font-weight: 600; }",
    "#rx-market .rx-body { padding: 0 8px 8px; display: flex; flex-direction: column; gap: 8px; }",
    "#rx-market .rx-stage { position: relative; height: clamp(205px, 35vh, 245px); border-radius: 14px; overflow: hidden; background: #000; border: 1px solid #1e2023; }",
    "#rx-market .rx-stage canvas { position: absolute; inset: 0; width: 100% !important; height: 100% !important; display: block !important; }",
    "#rx-market .rx-center { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; pointer-events: none; }",
    "#rx-market .rx-state { font-size: 24px; letter-spacing: .5px; color: #fff; margin-bottom: 2px; display: none; }",
    "#rx-market .rx-mult { font-size: 58px; font-weight: 800; color: #fff; text-shadow: 0 4px 26px rgba(0,0,0,.7); }",
    "#rx-market .rx-mult.rx-bust { color: #e50539; }",
    "#rx-market .rx-winpops { position: absolute; top: 5px; left: 50%; z-index: 4; display: flex; width: min(620px, 94%); transform: translateX(-50%); gap: 5px; pointer-events: none; }",
    "#rx-market .rx-winpop { display: grid; width: 100%; height: 54px; min-width: 0; transform: translateY(-22px); flex: 1 1 0; grid-template-columns: minmax(0, 1.25fr) minmax(88px, .9fr) 27px; align-items: stretch; overflow: hidden; border: 1px solid rgba(110, 200, 130, .4); border-radius: 28px; background: rgba(24, 82, 36, .92); color: #fff; opacity: 0; pointer-events: none; transition: opacity .22s ease, transform .22s ease; box-shadow: 0 0 10px rgba(52, 168, 83, .45), inset 0 0 14px rgba(180, 255, 200, .1); animation: rxWinShimmer 1.1s ease-in-out infinite alternate; }",
    "#rx-market .rx-winpop.on { transform: translateY(0); opacity: 1; }",
    "#rx-market .rx-win-copy { display: flex; min-width: 0; flex-direction: column; align-items: center; justify-content: center; padding: 3px 8px 2px 14px; }",
    "#rx-market .rx-win-copy span { overflow: hidden; max-width: 100%; color: #d8f5e0; font-size: 11px; font-weight: 700; line-height: 1.1; text-overflow: ellipsis; white-space: nowrap; }",
    "#rx-market .rx-win-copy strong { margin-top: 2px; font-size: 19px; line-height: 1; }",
    "#rx-market .rx-win-value { position: relative; display: flex; min-width: 0; flex-direction: column; align-items: center; justify-content: center; margin: 4px 0 4px 2px; border-radius: 24px; background: #2f9e4f; }",
    "#rx-market .rx-win-value::before, #rx-market .rx-win-value::after { position: absolute; top: 50%; color: rgba(255, 255, 255, .8); font-size: 13px; content: \"✦\"; transform: translateY(-50%); }",
    "#rx-market .rx-win-value::before { left: 6px; } #rx-market .rx-win-value::after { right: 6px; }",
    "#rx-market .rx-win-value span { color: #eaffef; font-size: 10px; font-weight: 800; line-height: 1; }",
    "#rx-market .rx-win-value strong { overflow: hidden; max-width: 100%; margin-top: 3px; font-size: 18px; line-height: 1; text-overflow: ellipsis; white-space: nowrap; }",
    "#rx-market .rx-winpop > i { display: grid; place-items: center; color: #eaffef; font-size: 25px; font-style: normal; font-weight: 300; }",
    "@keyframes rxWinShimmer { from { filter: brightness(.94); } to { filter: brightness(1.18); } }",
    "@media (max-width: 560px) { #rx-market .rx-winpop { grid-template-columns: minmax(0, 1.2fr) minmax(62px, .85fr) 22px; } #rx-market .rx-win-copy { padding-left: 8px; padding-right: 5px; } #rx-market .rx-win-copy span { font-size: 9px; } #rx-market .rx-win-copy strong, #rx-market .rx-win-value strong { font-size: 14px; } #rx-market .rx-win-value span { font-size: 8px; } #rx-market .rx-winpop > i { font-size: 20px; } }",
    "@media (prefers-reduced-motion: reduce) { #rx-market .rx-winpop { animation: none; } }",
    "#rx-market .rx-idle { position: absolute; inset: 0; z-index: 2; display: none; flex-direction: column; align-items: center; justify-content: center; pointer-events: none; overflow: hidden; background: #030303; }",
    "#rx-market .rx-idle::before { content: \"\"; position: absolute; inset: -35%; z-index: -1; background: repeating-linear-gradient(142deg, transparent 0 58px, rgba(255,255,255,.025) 58px 95px, transparent 95px 153px); }",
    "#rx-market .rx-idle.on { display: flex; }",
    "#rx-market .rx-idle-plane { position: absolute; left: 2px; bottom: 3px; width: 72px; height: auto; transform: rotate(10deg); }",
    "#rx-market .rx-partners { display: flex; align-items: center; justify-content: center; gap: 12px; }",
    "#rx-market .rx-ufc { display: block; width: 104px; height: 37px; flex: 0 0 104px; color: #e50539; }",
    "#rx-market .rx-vline { width: 2px; height: 60px; background: #d7d7d7; }",
    "#rx-market .rx-idle-brand { display: flex; width: 94px; flex: 0 0 94px; flex-direction: column; align-items: center; justify-content: center; gap: 0; }",
    "#rx-market .rx-idle-brand img { display: block; width: 76px; height: 44px; object-fit: contain; }",
    "#rx-market .rx-avlogo { display: inline-block; font-family: Georgia, \"Times New Roman\", serif; font-size: 23px; font-weight: 900; font-style: italic; line-height: 1; color: #e50539; letter-spacing: 0; text-shadow: 0 2px 7px rgba(229,5,57,.32); -webkit-text-stroke: .7px currentColor; transform: skewX(-5deg); }",
    "#rx-market .rx-head-brand { display: flex; flex-direction: column; align-items: flex-end; margin-left: auto; gap: 1px; }",
    "#rx-market .rx-head-logo { font-size: 24px; }",
    "#rx-market .rx-idle-brand .rx-avlogo { margin-top: 0; font-size: 24px; }",
    "#rx-market .rx-oftxt { font-size: 12px; font-weight: 900; letter-spacing: 0; color: #fff; margin-top: 4px; line-height: 1; }",
    "#rx-market .rx-barwrap { width: 190px; max-width: calc(100% - 36px); height: 5px; background: #1b1d25; border-radius: 999px; margin-top: 10px; overflow: hidden; }",
    "#rx-market .rx-bar { height: 100%; width: 100%; background: #e50539; border-radius: 999px; transition: width .08s linear; }",
    "#rx-market .rx-spribe { margin-top: 8px; width: 170px; border: 2px solid #4f8d35; border-radius: 18px; padding: 7px 13px 6px; background: linear-gradient(180deg,#20371b,#132312); text-align: center; box-shadow: inset 0 0 14px rgba(85,168,51,.12); color: #fff; }",
    "#rx-market .rx-spribe-top { display: flex; height: 32px; align-items: center; justify-content: center; gap: 9px; }",
    "#rx-market .rx-spribe-top b { font-size: 18px; font-weight: 900; letter-spacing: 0; line-height: 1; }",
    "#rx-market .rx-smark { display: grid; width: 26px; height: 26px; flex: 0 0 26px; place-items: center; border: 1px solid #d9e7d4; border-radius: 50%; color: transparent; font-family: \"Arial Black\", Impact, sans-serif; font-size: 20px; font-weight: 900; line-height: 1; -webkit-text-stroke: .2px #d9e7d4; background-image: radial-gradient(circle, #fff 0 .85px, transparent 1px); background-size: 3px 3px; background-clip: text; -webkit-background-clip: text; }",
    "#rx-market .rx-official-game { display: flex; align-items: center; justify-content: space-between; height: 28px; margin-top: 5px; padding: 0 5px 0 9px; border: 1.5px solid #3faf27; border-radius: 9px; color: #52aa39; font-size: 14px; line-height: 1; }",
    "#rx-market .rx-official-game i { display: grid; place-items: center; width: 20px; height: 20px; border-radius: 50%; background: #0dcc24; color: #fff; font-size: 14px; font-style: normal; font-weight: 900; }",
    "#rx-market .rx-since { margin-top: 5px; color: #fff; font-size: 13px; line-height: 1; }",
    "#rx-market .rx-live { position: absolute; right: 8px; bottom: 8px; display: flex; align-items: center; gap: 6px; background: #000000aa; border-radius: 20px; padding: 3px 10px 3px 4px; font-size: 12px; color: #ddd; }",
    "#rx-market #rx-livecount { display: inline-block; min-width: 5ch; text-align: right; font-variant-numeric: tabular-nums; }",
    "#rx-market .rx-avs { display: flex; }",
    "#rx-market .rx-av { position: relative; display: inline-grid; place-items: center; flex: 0 0 auto; overflow: hidden; width: 20px; height: 20px; border-radius: 50%; border: 1px solid #000; margin-right: -7px; background: #25272b; }",
    "#rx-market .rx-av img { width: 100%; height: 100%; object-fit: cover; }",
    "#rx-market .rx-panel { background: #1b1c1d; border: 1px solid #2a2c2e; border-radius: 14px; padding: 6px; }",
    "#rx-market .rx-panel.collapsed .rx-row, #rx-market .rx-panel.collapsed .rx-auto { display: none; }",
    "#rx-market .rx-segrow { display: flex; align-items: center; justify-content: center; position: relative; margin-bottom: 7px; }",
    "#rx-market .rx-seg { display: flex; background: #141516; border-radius: 18px; padding: 2px; width: 154px; }",
    "#rx-market .rx-seg button { flex: 1; border: 0; background: none; color: #9ea0a3; font-size: 12px; padding: 4px 0; border-radius: 16px; cursor: pointer; }",
    "#rx-market .rx-seg button.on { background: #2c2d30; color: #fff; }",
    "#rx-market .rx-segrow .rx-mini { position: absolute; right: 0; background: #141516; border: 1px solid #2c2d30; border-radius: 5px; color: #9ea0a3; width: 23px; height: 19px; cursor: pointer; font-size: 11px; }",
    "#rx-market .rx-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr); gap: 8px; align-items: stretch; }",
    "#rx-market .rx-stakebox { min-width: 0; }",
    "#rx-market .rx-stepper { display: flex; align-items: center; justify-content: space-between; background: #141516; border: 1px solid #2c2d30; border-radius: 18px; padding: 3px 6px; }",
    "#rx-market .rx-stepper button { width: 22px; height: 22px; border-radius: 50%; background: #2c2d30; color: #9ea0a3; border: 0; font-size: 13px; cursor: pointer; }",
    "#rx-market .rx-quick { display: grid; grid-template-columns: 1fr 1fr; gap: 5px; margin-top: 5px; }",
    "#rx-market .rx-quick button { min-height: 25px; background: #141516; border: 1px solid #2c2d30; border-radius: 14px; color: #9ea0a3; font-size: 12px; padding: 4px 0; cursor: pointer; }",
    "#rx-market .rx-amtin { background: none; border: 0; outline: 0; color: #fff; font-size: 15px; font-weight: 800; width: min(78px, 55%); min-width: 0; text-align: center; font-family: inherit; font-variant-numeric: tabular-nums; }",
    "#rx-market .rx-betbtn { min-width: 0; min-height: 64px; border-radius: 14px; border: 2px solid #b2f2a0; background: radial-gradient(circle at 50% 20%, #33c40c, #218a08); color: #fff; font-size: 15px; line-height: 1.15; cursor: pointer; padding: 6px; box-shadow: 0 4px 12px rgba(40,169,9,.22); }",
    "#rx-market .rx-betbtn small { display: block; font-size: 18px; font-weight: 700; opacity: .97; margin-top: 2px; font-variant-numeric: tabular-nums; white-space: nowrap; }",
    "#rx-market .rx-betbtn.cancel { background: radial-gradient(circle at 50% 20%, #e0473d, #b32a22); border-color: #ffb3ae; }",
    "#rx-market .rx-betbtn.cash { background: radial-gradient(circle at 50% 20%, #ffb92e, #e08e00); border-color: #ffd98a; }",
    "#rx-market .rx-betbtn.locked { opacity: .68; cursor: wait; }",
    "#rx-market .rx-auto { display: flex; justify-content: space-between; align-items: center; margin-top: 8px; padding-top: 6px; border-top: 1px solid #26272a; font-size: 11px; color: #9ea0a3; gap: 8px; flex-wrap: wrap; }",
    "#rx-market .rx-auto.hidden { display: none; }",
    "#rx-market .rx-auto label { display: flex; align-items: center; gap: 6px; cursor: pointer; }",
    "#rx-market .rx-autox { width: 54px; background: #141516; border: 1px solid #34363a; border-radius: 10px; color: #fff; font-size: 12px; font-weight: 700; text-align: center; padding: 2px 4px; outline: 0; }",
    "#rx-market .rx-sw { width: 30px; height: 16px; border-radius: 9px; background: #2c2d30; position: relative; cursor: pointer; display: inline-block; flex: none; }",
    "#rx-market .rx-sw::after { content: \"\"; position: absolute; top: 2px; left: 2px; width: 12px; height: 12px; border-radius: 50%; background: #6b6e73; transition: .15s; }",
    "#rx-market .rx-sw.on { background: #28a909; } #rx-market .rx-sw.on::after { left: 16px; background: #fff; }",
    "#rx-market .rx-market-tabs { display: flex; align-items: center; padding: 0 2px 8px; }",
    "#rx-market .rx-market-tabs button { flex: 1; border: 0; border-radius: 14px; padding: 6px 4px; background: transparent; color: #9ea0a3; font-size: 12px; cursor: pointer; }",
    "#rx-market .rx-market-tabs button.on { background: #2c2d30; color: #fff; }",
    "#rx-market .rx-stat-controls { display: none; grid-template-columns: repeat(3, 1fr); gap: 4px; padding: 0 2px 9px; background: #141516; border-radius: 7px; }",
    "#rx-market .rx-stat-controls button { min-height: 34px; border: 0; border-radius: 13px; padding: 5px 2px; background: transparent; color: #a3a5aa; font-size: 11px; cursor: pointer; }",
    "#rx-market .rx-stat-controls button.on { background: #303237; color: #fff; }",
    "#rx-market .rx-stats-view { display: none; min-height: 270px; max-height: 420px; overflow-y: auto; }",
    "#rx-market .rx-stat-head, #rx-market .rx-stat-row { display: grid; grid-template-columns: 1.35fr .95fr 1fr; gap: 7px; align-items: center; }",
    "#rx-market .rx-stat-head { position: sticky; top: 0; z-index: 1; padding: 6px 8px; background: #1b1c1d; color: #777a80; font-size: 10px; }",
    "#rx-market .rx-stat-head span:not(:first-child), #rx-market .rx-stat-row > span:not(:first-child), #rx-market .rx-stat-row strong { text-align: right; }",
    "#rx-market .rx-stat-row { min-height: 44px; padding: 5px 8px; border-top: 1px solid #292b2e; color: #b8bbc0; font-size: 11px; font-variant-numeric: tabular-nums; }",
    "#rx-market .rx-stat-row strong { color: #bf24c7; font-size: 11px; }",
    "#rx-market .rx-stat-row .rx-player-avatar { width: 29px; height: 29px; }",
    "#rx-market .rx-prev-head, #rx-market .rx-prev-row { grid-template-columns: 1fr 1fr; }",
    "#rx-market .rx-prev-row b { text-align: left; font-size: 18px; }",
    "#rx-market .rx-prev-row strong { text-align: right; color: #d8d9dc; }",
    "#rx-market .rx-top-card { padding: 9px 8px; border-top: 5px solid #1b1c1d; border-radius: 12px; background: #101113; color: #a7a9ae; font-size: 11px; font-variant-numeric: tabular-nums; }",
    "#rx-market .rx-top-user, #rx-market .rx-top-data, #rx-market .rx-top-data span { display: flex; align-items: center; }",
    "#rx-market .rx-top-user { justify-content: space-between; margin-bottom: 7px; }",
    "#rx-market .rx-top-user .rx-player b { display: flex; flex-direction: column; color: #d6d7da; }",
    "#rx-market .rx-top-user .rx-player small { margin-top: 2px; color: #898c92; font-size: 10px; }",
    "#rx-market .rx-top-icons { display: flex; gap: 7px; }",
    "#rx-market .rx-top-icons i, #rx-market .rx-round-row i { display: grid; width: 28px; height: 28px; place-items: center; border-radius: 50%; background: #292b2f; color: #aeb2b8; font-style: normal; }",
    "#rx-market .rx-top-data { display: grid; grid-template-columns: 1fr 1fr; gap: 5px 16px; }",
    "#rx-market .rx-top-data span { justify-content: space-between; gap: 6px; }",
    "#rx-market .rx-top-data strong { color: #d1d3d7; font-size: 11px; }",
    "#rx-market .rx-top-data span:nth-child(even) strong { color: #bf24c7; }",
    "#rx-market .rx-round-head, #rx-market .rx-round-row { display: grid; grid-template-columns: 1.35fr 1fr 31px; align-items: center; gap: 7px; }",
    "#rx-market .rx-round-head { padding: 6px 8px; color: #777a80; font-size: 10px; }",
    "#rx-market .rx-round-row { min-height: 42px; margin-bottom: 4px; padding: 5px 8px; border-radius: 18px; background: #101113; color: #b8bbc0; font-size: 11px; font-variant-numeric: tabular-nums; }",
    "#rx-market .rx-round-row strong { color: #bf24c7; text-align: right; }",
    "#rx-market .rx-round-row i { width: 25px; height: 25px; justify-self: end; }",
    "#rx-market .rx-betboard { background: #1b1c1d; border: 1px solid #282a2d; border-radius: 7px; padding: 10px 8px 8px; }",
    "#rx-market .rx-betsum { display: flex; justify-content: space-between; align-items: center; padding: 0 4px 8px; }",
    "#rx-market .rx-crowd { display: flex; flex-direction: column; gap: 4px; color: #d8d9dc; font-size: 13px; }",
    "#rx-market #rx-bets-total { display: inline-block; min-width: 11ch; font-variant-numeric: tabular-nums; }",
    "#rx-market .rx-crowd-avatars { display: flex; height: 27px; padding-left: 2px; }",
    "#rx-market .rx-crowd-avatar { width: 27px; height: 27px; margin-left: -5px; }",
    "#rx-market .rx-totalwin { display: flex; flex-direction: column; align-items: flex-end; color: #8f9197; font-size: 12px; }",
    "#rx-market .rx-totalwin b { color: #ececef; font-size: 22px; line-height: 1.1; }",
    "#rx-market #rx-total-win { display: inline-block; min-width: 12ch; text-align: right; font-variant-numeric: tabular-nums; }",
    "#rx-market .rx-bet-progress { height: 8px; overflow: hidden; border-radius: 5px; background: #101113; margin: 0 4px 10px; }",
    "#rx-market .rx-bet-progress i { display: block; width: 0; height: 100%; background: #31343a; transition: width .16s linear; }",
    "#rx-market .rx-thead, #rx-market .rx-trow { display: grid; grid-template-columns: 1.4fr 1fr .7fr 1fr; gap: 6px; align-items: center; }",
    "#rx-market .rx-thead { color: #8f9197; font-size: 11px; padding: 5px 9px 7px; }",
    "#rx-market .rx-thead span:nth-child(3), #rx-market .rx-thead span:nth-child(4) { text-align: center; }",
    "#rx-market .rx-betlist { max-height: 300px; overflow-x: hidden; overflow-y: auto; position: relative; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; touch-action: pan-y; scrollbar-width: thin; }",
    "#rx-market .rx-trow { min-height: 47px; background: #101113; border: 1px solid transparent; border-radius: 22px; padding: 6px 9px; font-size: 13px; margin-bottom: 5px; }",
    "#rx-market .rx-trow.won { background: #10240f; border-color: #2fbf5f55; }",
    "#rx-market .rx-trow .rx-x { color: #913ef8; text-align: center; }",
    "#rx-market .rx-trow .rx-w { color: #9bd648; text-align: right; }",
    "#rx-market .rx-trow .rx-b, #rx-market .rx-trow .rx-w { text-align: right; font-variant-numeric: tabular-nums; }",
    "#rx-market .rx-player { display: flex; min-width: 0; align-items: center; gap: 8px; color: #c9cacf; }",
    "#rx-market .rx-player b { overflow: hidden; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }",
    "#rx-market .rx-player-avatar, #rx-market .rx-crowd-avatar { position: relative; display: inline-grid; flex: 0 0 auto; place-items: center; overflow: hidden; border: 1px solid #55585e; border-radius: 50%; background: #25272b; }",
    "#rx-market .rx-player-avatar { width: 35px; height: 35px; }",
    "#rx-market .rx-player-avatar img, #rx-market .rx-crowd-avatar img { width: 100%; height: 100%; object-fit: cover; }",
    "#rx-market .rx-avatar-fallback::before, #rx-market .rx-avatar-fallback::after, #rx-market .rx-avatar-fallback i { content: \"\"; position: absolute; border-radius: 50%; }",
    "#rx-market .rx-avatar-fallback::before { width: 42%; height: 42%; top: 13%; background: #f1d59f; }",
    "#rx-market .rx-avatar-fallback::after { width: 74%; height: 42%; left: 13%; bottom: -5%; background: #d8dce4; }",
    "#rx-market .rx-avatar-fallback i { inset: 4px; border: 2px solid rgba(255,255,255,.35); }",
    "#rx-market .rx-avatar-1 { background: #bf391d; } #rx-market .rx-avatar-2 { background: #286da3; }",
    "#rx-market .rx-avatar-3 { background: #d99b17; } #rx-market .rx-avatar-4 { background: #556d45; }",
    "#rx-market .rx-avatar-5 { background: #754989; } #rx-market .rx-avatar-6 { background: #a95363; }",
    "#rx-market .rx-avatar-7 { background: #347c73; } #rx-market .rx-avatar-8 { background: #815c34; }",
    "#rx-market .rx-foot { display: flex; justify-content: space-between; padding: 12px 6px 30px; color: #9ea0a3; font-size: 12px; }",
    "#rx-market .rx-foot b { color: #fff; }",
    "#rx-market .rx-sheet { position: fixed; inset: 0; z-index: 10; background: #0009; display: none; align-items: flex-start; justify-content: center; }",
    "#rx-market .rx-sheet.open { display: flex; }",
    "#rx-market .rx-sheet-in { width: 100%; background: transparent; padding: 56px 16px 14px; max-height: 92vh; overflow-y: auto; }",
    "#rx-market .rx-menu-card { width: 100%; max-width: 420px; margin: 0 auto; background: #232427; border-radius: 14px; padding: 14px 16px 12px; box-shadow: 0 10px 34px #000c; }",
    "#rx-market .rx-mtop { display: flex; align-items: center; gap: 10px; padding: 4px 0 12px; }",
    "#rx-market .rx-mavatar { width: 42px; height: 42px; border-radius: 50%; background: radial-gradient(circle at 30% 30%, #c98a4b, #6b3f1d); flex: none; display: grid; place-items: center; font-size: 20px; }",
    "#rx-market .rx-mname { color: #fff; font-size: 16px; font-weight: 700; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }",
    "#rx-market .rx-mchange { border: 1px solid #3a3b3f; background: #2c2d30; color: #dfe1e4; border-radius: 16px; padding: 6px 10px; font-size: 12px; cursor: pointer; }",
    "#rx-market .rx-close { background: #2c2d30; border: 0; color: #d0d3d8; width: 30px; height: 30px; border-radius: 50%; font-size: 18px; cursor: pointer; display: grid; place-items: center; flex: none; }",
    "#rx-market .rx-mline { height: 6px; margin: 4px -16px; background: #16171a; }",
    "#rx-market .rx-mrow { width: 100%; display: flex; justify-content: space-between; align-items: center; padding: 13px 2px; border: 0; border-bottom: 1px solid #2c2d30; background: none; font-size: 15px; color: #c9ccd1; cursor: pointer; text-align: left; }",
    "#rx-market .rx-mrow:last-child { border-bottom: 0; }",
    "#rx-market .rx-mrow b { color: #fff; }",
    "#rx-market .rx-msw { width: 36px; height: 20px; border-radius: 12px; background: #3a3b3f; position: relative; display: inline-block; transition: .15s; flex: none; }",
    "#rx-market .rx-msw::after { content: \"\"; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: #9ea0a3; transition: .15s; }",
    "#rx-market .rx-msw.on { background: #28a909; } #rx-market .rx-msw.on::after { left: 18px; background: #fff; }",
    "#rx-market .rx-subview { display: none; padding-top: 8px; color: #d0d3d8; font-size: 13px; line-height: 1.5; }",
    "#rx-market .rx-subview.open { display: block; }",
    "#rx-market .rx-subhead { display: flex; align-items: center; justify-content: space-between; padding-bottom: 10px; border-bottom: 1px solid #303237; margin-bottom: 10px; }",
    "#rx-market .rx-subback { background: #2c2d30; color: #fff; border: 0; border-radius: 12px; padding: 5px 10px; font-size: 12px; cursor: pointer; }",
    "#rx-market .rx-hist-item { display: flex; justify-content: space-between; padding: 8px 6px; border-bottom: 1px solid #2c2d30; font-size: 12px; font-variant-numeric: tabular-nums; }",
    "#rx-market .rx-alert { position: fixed; left: 50%; top: 12px; transform: translate(-50%, -14px); z-index: 60; max-width: 92%; padding: 8px 14px; border-radius: 10px; background: #d40e2c; color: #fff; font-size: 12px; font-weight: 800; box-shadow: 0 6px 18px rgba(0,0,0,.45); opacity: 0; pointer-events: none; transition: transform .18s ease, opacity .18s ease; text-align: center; }",
    "#rx-market .rx-alert.on { transform: translate(-50%, 0); opacity: 1; }"
  ].join("\n");

  function addCss() {
    var existing = document.getElementById("rx-market-css");
    if (existing && existing.isConnected) return;
    var parent = document.head || document.documentElement;
    if (!parent) return;
    var s = existing || document.createElement("style");
    s.id = "rx-market-css";
    s.textContent = css;
    parent.appendChild(s);
  }
  if (document.documentElement) addCss(); else document.addEventListener("DOMContentLoaded", addCss);

  var chrome = (function () {
    var sfx = "@" + location.hostname.replace(/^www\./, ""), ls = [];
    function rd(k) { return window.__rxStore.get(k + sfx); }
    function wr(k, v) { window.__rxStore.set(k + sfx, v); }
    var last = rd("rx_balance");
    I(function () {
      var b = rd("rx_balance");
      if (b !== last) {
        var o = last; last = b;
        ls.forEach(function (f) { try { f({ rx_balance: { oldValue: o, newValue: b } }, "local"); } catch (e) {} });
      }
    }, 1000);
    return {
      runtime: {},
      storage: {
        local: {
          get: function (keys, cb) { var r = {}; [].concat(keys).forEach(function (k) { var v = rd(k); if (v !== undefined) r[k] = v; }); cb && cb(r); },
          set: function (o, cb) { for (var k in o) { wr(k, o[k]); if (k === "rx_balance") last = o[k]; } cb && cb(); }
        },
        onChanged: { addListener: function (f) { ls.push(f); } }
      }
    };
  })();

  /* ---------- Signal engine (midnight-safe history + zero-CORS clock sync) ---------- */
  (function () {
    var ROUND_MS = 20000, BET_MS = 5000, BUST_MS = 2500, DAY_MS = 86400000;
    function hash(str) {
      var h = 2166136261 >>> 0;
      for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
      return h >>> 0;
    }
    function rng(seed) {
      var s = seed || 1;
      return function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    }
    function roundIndex(n) { return Math.floor((n || Date.now()) / ROUND_MS); }
    function roundStart(i) { return i * ROUND_MS; }
    function multiplierFor(game, index) {
      var r = rng(hash(game + ":" + index));
      var bust = r();
      if (rng(hash("big:" + game + ":" + index))() < 0.06) return Math.floor((15 + Math.pow(r(), 2) * 185) * 100) / 100;
      if (bust < 0.03) return 1.0;
      if (r() < 0.08) return Math.floor((4 + r() * 4) * 100) / 100;
      var u = r();
      var raw = 0.99 / Math.max(1 - u, 0.00001);
      var capped = raw > 2.5 ? 1.02 + (raw % 1.6) : raw;
      return Math.floor(capped * 100) / 100;
    }
    function signalFor(game, index) {
      var target = multiplierFor(game, index);
      var r = rng(hash("meta:" + game + ":" + index));
      var safe = Number(Math.max(1.05, Math.min(target * 0.62, target - 0.1)).toFixed(2));
      var margin = target <= 1.01 ? 0 : Math.min(1, (target - safe) / target);
      var confidence = Math.round(72 + margin * 24 + r() * 4);
      return { target: target, safe: safe, confidence: confidence, round: 100000 + (index % 900000) };
    }
    function liveMultiplier(ms) {
      var s = Math.max(0, ms) / 1000;
      return Math.max(1, Math.floor(Math.pow(Math.E, 0.06 * s) * 100) / 100);
    }
    function flightDuration(target) {
      return target <= 1 ? 0 : (Math.log(target) / 0.06) * 1000;
    }
    function globalIndex(n, step) { return Math.floor(n / DAY_MS) * 100000 + step; }
    function durationFor(index) { return BET_MS + flightDuration(multiplierFor("aviator", index)) + BUST_MS; }

    var cache = null;
    function roundSchedule(nowTs) {
      var n = typeof nowTs === "number" ? nowTs : now();
      var day = Math.floor(n / DAY_MS) * DAY_MS;
      if (!cache || cache.day !== day || cache.start > n) cache = { day: day, step: 0, start: day };
      var step = cache.step, start = cache.start;
      for (var g = 0; g < 200000; g++) {
        var next = start + durationFor(globalIndex(n, step));
        if (next > n) break;
        start = next; step += 1;
      }
      cache = { day: day, step: step, start: start };
      var index = globalIndex(n, step);
      var target = multiplierFor("aviator", index);
      var flightMs = flightDuration(target);
      var takeOff = start + BET_MS, crashAt = takeOff + flightMs;
      return { index: index, start: start, takeOff: takeOff, crashAt: crashAt, end: crashAt + BUST_MS, target: target, flightMs: flightMs };
    }

    var lastDayCache = {};
    function stepBackIndex(idx, count) {
      var res = [];
      var cur = idx;
      for (var i = 0; i < count; i++) {
        res.push(cur);
        var step = cur % 100000;
        if (step > 0) {
          cur = cur - 1;
        } else {
          var dayNum = Math.floor(cur / 100000) - 1;
          if (dayNum < 0) break;
          if (lastDayCache[dayNum] == null) {
            var prevEndTs = (dayNum + 1) * DAY_MS - 1;
            var sDay = dayNum * DAY_MS;
            var st = 0;
            for (var g = 0; g < 200000; g++) {
              var nxt = sDay + durationFor(dayNum * 100000 + st);
              if (nxt > prevEndTs) break;
              sDay = nxt;
              st++;
            }
            lastDayCache[dayNum] = dayNum * 100000 + st;
          }
          cur = lastDayCache[dayNum];
        }
      }
      return res;
    }

    var offset = 0;
    function now() { return Date.now() + offset; }
    function sync() {
      try {
        var t0 = Date.now();
        fetch((location.origin || "") + "/", { method: "HEAD", cache: "no-store" })
          .then(function (r) {
            var hdrDate = null;
            try { hdrDate = r.headers && r.headers.get("date"); } catch (e) {}
            if (hdrDate) {
              var parsed = Date.parse(hdrDate);
              if (!isNaN(parsed) && parsed > 0) {
                offset = parsed + (Date.now() - t0) / 2 - Date.now();
              }
            }
          }).catch(function () {});
      } catch (e) {}
    }
    sync(); I(sync, 60000);
    window.RXEngine = {
      ROUND_MS: ROUND_MS, BET_MS: BET_MS, BUST_MS: BUST_MS,
      roundIndex: roundIndex, roundStart: roundStart, roundSchedule: roundSchedule,
      stepBackIndex: stepBackIndex, multiplierFor: multiplierFor, signalFor: signalFor,
      liveMultiplier: liveMultiplier, flightDuration: flightDuration, now: now
    };
  })();

  var E = window.RXEngine;
  if (!E || typeof E.roundSchedule !== "function") return;
  var EMBED = !!window.__rxEmbed;
  var dead = false;
  var BET_MS = 5000;
  var GAME = "aviator";
  var lightSpin = 0, lightTick = Date.now();

  var balance = 0, bet = [1000, 1000], stake = [null, null], queuedBet = [false, false];
  var editingAmt = [false, false], depositTrx = "";
  var lastAccountBalance = null;
  var _committingCount = 0;

  var prefsKey = "rx_prefs@" + location.hostname.replace(/^www\./, "");
  var histKey = "rx_myhist@" + location.hostname.replace(/^www\./, "");
  var prefs = (window.__rxStore && window.__rxStore.get(prefsKey)) || {};
  var prefSound = prefs.sound !== false;
  var prefMusic = !!prefs.music;
  var prefAnim = prefs.anim !== false;
  var prefAvatar = prefs.avatar || "🧑‍✈️";
  var myHistory = (window.__rxStore && window.__rxStore.get(histKey)) || [];
  if (!Array.isArray(myHistory)) myHistory = [];

  function savePrefs() {
    if (window.__rxStore) window.__rxStore.set(prefsKey, { sound: prefSound, music: prefMusic, anim: prefAnim, avatar: prefAvatar });
  }
  function pushMyHistory(entry) {
    myHistory.unshift(entry);
    if (myHistory.length > 40) myHistory.length = 40;
    if (window.__rxStore) window.__rxStore.set(histKey, myHistory);
  }

  var _audioCtx = null;
  function playTone(freq, dur, type, vol) {
    if (!prefSound) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!_audioCtx) _audioCtx = new AC();
      if (_audioCtx.state === "suspended") _audioCtx.resume().catch(function () {});
      var osc = _audioCtx.createOscillator();
      var gain = _audioCtx.createGain();
      osc.type = type || "sine";
      osc.frequency.setValueAtTime(freq, _audioCtx.currentTime);
      gain.gain.setValueAtTime(vol || 0.06, _audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, _audioCtx.currentTime + (dur || 0.14));
      osc.connect(gain);
      gain.connect(_audioCtx.destination);
      osc.start();
      osc.stop(_audioCtx.currentTime + (dur || 0.14));
    } catch (e) {}
  }

  var autoState = [
    { autoBet: false, autoCash: false, target: 1.50, tab: "bet", lastBetRound: -1, lastCashRound: -1 },
    { autoBet: false, autoCash: false, target: 2.00, tab: "bet", lastBetRound: -1, lastCashRound: -1 }
  ];

  function store(obj) {
    try {
      if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set(obj, function () { if (chrome.runtime) void chrome.runtime.lastError; });
      }
    } catch (e) {}
    try { localStorage.setItem("rx_wallet", JSON.stringify({ balance: balance, trx: depositTrx })); } catch (e) {}
  }
  function restore(cb) {
    if (typeof window.__rxServerBalance === "number" && !isNaN(window.__rxServerBalance)) {
      balance = window.__rxServerBalance;
      cb();
      return;
    }
    try {
      if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) throw new Error("no chrome");
      chrome.storage.local.get(["rx_balance", "rx_trx"], function (v) {
        if (chrome.runtime && chrome.runtime.lastError) { cb(); return; }
        if (v && typeof v.rx_balance === "number") balance = v.rx_balance;
        if (v && v.rx_trx) depositTrx = v.rx_trx;
        cb();
      });
      return;
    } catch (e) {}
    try {
      var w = JSON.parse(localStorage.getItem("rx_wallet") || "{}");
      if (typeof w.balance === "number") balance = w.balance;
      if (w.trx) depositTrx = w.trx;
    } catch (e) {}
    cb();
  }

  var root = document.createElement("div");
  root.id = "rx-market";
  root.innerHTML =
    '<div class="rx-head"><div class="rx-avlogo rx-head-logo">Aviator</div><div class="rx-head-brand"><div class="rx-bal"><span id="rx-bal">0.00</span><small>BDT</small></div></div><button class="rx-ico" id="rx-menu" aria-label="Menu">&#9776;</button><button class="rx-ico" id="rx-game-x" aria-label="Close game" style="display:none;font-size:24px;line-height:1">&times;</button></div>' +
    '<div class="rx-histwrap"><div class="rx-hist" id="rx-hist"></div><button class="rx-more" id="rx-more" aria-label="Round history">&#8943;</button></div>' +
    '<div class="rx-history" id="rx-history"><div class="rx-history-head"><b>ROUND HISTORY</b><button id="rx-history-x" aria-label="Close history">&times;</button></div><div class="rx-history-grid" id="rx-history-grid"></div></div>' +
    '<div class="rx-body"><div class="rx-stage"><canvas id="rx-cv"></canvas><div class="rx-winpops" id="rx-winpops"></div>' +
      '<div class="rx-idle" id="rx-idle"><img class="rx-idle-plane" id="rx-idle-plane" alt="">' +
        '<div class="rx-partners"><svg class="rx-ufc" viewBox="0 0 328 115" role="img" aria-label="UFC" xmlns="http://www.w3.org/2000/svg"><path d="M31 6H70L51 78Q49 87 59 87H71Q78 87 81 77L99 6H138L118 81Q108 114 73 114H41Q-2 114 9 75Z" fill="currentColor"/><path d="M145 6H242L234 34H137Z M133 44H230L222 71H165L152 113H113Z" fill="currentColor"/><path d="M252 6H300L293 34H271Q256 34 252 49L245 73Q241 86 256 86H281L274 114H238Q194 114 207 73L218 37Q227 6 252 6Z" transform="translate(28 0)" fill="currentColor"/></svg><span class="rx-vline"></span>' +
        '<span class="rx-idle-brand"><img id="rx-idle-brand-img" src="' + PLANE_SVG_DATA + '" alt=""><span class="rx-avlogo">Aviator</span></span></div>' +
        '<div class="rx-oftxt">OFFICIAL PARTNERS</div><div class="rx-barwrap"><div class="rx-bar" id="rx-bar"></div></div>' +
        '<div class="rx-spribe"><div class="rx-spribe-top"><span class="rx-smark" aria-hidden="true">S</span><b>SPRIBE</b></div><div class="rx-official-game"><span>Official Game</span><i aria-hidden="true">&#10003;</i></div><div class="rx-since">Since 2019</div></div></div>' +
      '<div class="rx-center"><div class="rx-state" id="rx-state">FLEW AWAY!</div><div class="rx-mult" id="rx-mult">1.00x</div></div>' +
      '<div class="rx-live"><span class="rx-avs" id="rx-avs"></span><span id="rx-livecount">349</span></div></div>' +
      '<div class="rx-panel" data-i="0"></div><div class="rx-panel" data-i="1"></div>' +
      '<section class="rx-betboard"><div class="rx-market-tabs" role="tablist"><button class="on" data-view="all">All Bets</button><button data-view="previous">Previous</button><button data-view="top">Top</button></div>' +
        '<div class="rx-stat-controls" id="rx-stat-controls"><button data-metric="x">X</button><button class="on" data-metric="win">Win</button><button data-metric="rounds">Rounds</button><button class="on" data-period="day">Day</button><button data-period="month">Month</button><button data-period="year">Year</button></div>' +
        '<div class="rx-stats-view" id="rx-stats-view"></div>' +
        '<div class="rx-all-view" id="rx-all-view"><div class="rx-betsum"><div class="rx-crowd"><span class="rx-crowd-avatars" id="rx-crowd-avatars"></span><span><b id="rx-bets-total">0/0</b> Bets</span></div><div class="rx-totalwin"><b id="rx-total-win">0.00</b><span>Total win BDT</span></div></div>' +
        '<div class="rx-bet-progress"><i id="rx-bet-progress"></i></div><div class="rx-thead"><span>Player</span><span>Bet BDT</span><span>X</span><span>Win BDT</span></div><div class="rx-betlist" id="rx-betlist"></div></div></section>' +
      '<div class="rx-foot"><span>&#10004; Provably Fair Game</span><span>Powered by <b>SPRIBE</b></span></div></div>' +
    '<div class="rx-sheet" id="rx-sheet"><div class="rx-sheet-in"><div class="rx-menu-card">' +
      '<div class="rx-mtop"><span class="rx-mavatar" id="rx-mavatar">' + escHtml(prefAvatar) + '</span><b class="rx-mname" id="rx-mname">Player</b><button class="rx-mchange" id="rx-change-av" type="button">&#128100; Avatar</button><button class="rx-close" id="rx-sheet-x" type="button" aria-label="Close menu">&times;</button></div>' +
      '<div id="rx-menu-main">' +
        '<button type="button" class="rx-mrow" data-pref="sound"><span>&#128266; Sound</span><span class="rx-msw' + (prefSound ? ' on' : '') + '"></span></button>' +
        '<button type="button" class="rx-mrow" data-pref="music"><span>&#127925; Music</span><span class="rx-msw' + (prefMusic ? ' on' : '') + '"></span></button>' +
        '<button type="button" class="rx-mrow" data-pref="anim"><span>&#128744;&#65039; Animation</span><span class="rx-msw' + (prefAnim ? ' on' : '') + '"></span></button>' +
        '<div class="rx-mline"></div>' +
        '<button type="button" class="rx-mrow" data-modal="history"><span>&#128337; My Bet History</span><span>&#8250;</span></button>' +
        '<button type="button" class="rx-mrow" data-modal="limits"><span>&#128184; Game Limits</span><span>&#8250;</span></button>' +
        '<button type="button" class="rx-mrow" data-modal="howto"><span>&#10067; How To Play</span><span>&#8250;</span></button>' +
        '<button type="button" class="rx-mrow" data-modal="rules"><span>&#128196; Game Rules</span><span>&#8250;</span></button>' +
        '<button type="button" class="rx-mrow" data-modal="fair"><span>&#10004;&#65039; Provably Fair Settings</span><span>&#8250;</span></button>' +
      '</div>' +
      '<div class="rx-subview" id="rx-menu-sub"></div>' +
    '</div></div></div>';

  function panelHTML(i) {
    return '<div class="rx-segrow"><div class="rx-seg"><button class="on" data-tab="bet">Bet</button><button data-tab="auto">Auto</button></div>' +
      (i === 1 ? '<button class="rx-mini" id="rx-mini-1" title="Collapse/Expand">&#9636;</button>' : '') + '</div>' +
      '<div class="rx-row"><div class="rx-stakebox"><div class="rx-stepper"><button data-d="-1">&#8722;</button><input class="rx-amtin" id="rx-amt-' + i + '" inputmode="decimal" autocomplete="off" value="1,000.00" aria-label="Bet amount"><button data-d="1">+</button></div>' +
      '<div class="rx-quick"><button data-q="100">100</button><button data-q="500">500</button><button data-q="1000">1,000</button><button data-q="10000">10,000</button></div></div>' +
      '<button class="rx-betbtn" id="rx-bet-' + i + '">Bet<small>1,000.00 BDT</small></button></div>' +
      '<div class="rx-auto' + (i === 1 ? ' hidden' : '') + '" id="rx-auto-bar-' + i + '">' +
        '<label>Auto bet <span class="rx-sw" data-auto="bet"></span></label>' +
        '<label>Auto Cash Out <span class="rx-sw" data-auto="cash"></span> <input class="rx-autox" id="rx-autox-' + i + '" inputmode="decimal" value="' + autoState[i].target.toFixed(2) + '" aria-label="Auto cashout multiplier"></label>' +
      '</div>';
  }

  var MAX_BET = 10000, MIN_BET = 10;
  function clampBet(v) { if (isNaN(v) || v == null) return MIN_BET; return Math.max(MIN_BET, Math.min(MAX_BET, Math.round(v))); }
  function clampMult(v) { if (isNaN(v) || v == null) return 1.10; return Math.max(1.01, Math.min(1000, Math.round(v * 100) / 100)); }
  function money(v) { return Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

  var winTimers = {}, winHideTimers = {};
  function showWin(amount, multiplier, total, slot) {
    var stack = root.querySelector("#rx-winpops");
    if (!stack) return;
    var key = String(slot || 1);
    clearTimeout(winTimers[key]);
    clearTimeout(winHideTimers[key]);
    var pop = stack.querySelector('[data-slot="' + key + '"]');
    if (!pop) { pop = document.createElement("div"); pop.className = "rx-winpop"; pop.setAttribute("data-slot", key); stack.appendChild(pop); }
    pop.innerHTML = '<div class="rx-win-copy"><span>You have cashed out!</span><strong>' + multiplier.toFixed(2) + 'x</strong></div><div class="rx-win-value"><span>Win BDT</span><strong>' + money(total) + '</strong></div><i aria-hidden="true">&times;</i>';
    pop.classList.remove("on"); void pop.offsetWidth; pop.classList.add("on");
    winTimers[key] = T(function () {
      pop.classList.remove("on");
      winHideTimers[key] = T(function () { if (pop.parentNode) pop.parentNode.removeChild(pop); }, 240);
    }, 3200);
  }

  var alertTimer = 0;
  function showAlert(text) {
    if (!root) return;
    var el = root.querySelector("#rx-alert");
    if (!el) { el = document.createElement("div"); el.id = "rx-alert"; el.className = "rx-alert"; root.appendChild(el); }
    el.textContent = text;
    el.classList.remove("on"); void el.offsetWidth; el.classList.add("on");
    clearTimeout(alertTimer);
    alertTimer = T(function () { el.classList.remove("on"); }, 2600);
  }

  function openSheet(id) {
    var s = root.querySelector(id);
    if (s) s.classList.add("open");
    var mn = root.querySelector("#rx-menu-main"), sub = root.querySelector("#rx-menu-sub");
    if (mn) mn.style.display = "";
    if (sub) sub.classList.remove("open");
    if (typeof window.__rxRenderCustomLinks === "function") { try { window.__rxRenderCustomLinks(); } catch (e) {} }
  }
  function closeSheet(id) { var s = root.querySelector(id); if (s) s.classList.remove("open"); }

  function start() {
    if (window.__rxMarket) return;
    window.__rxMarket = true;
    if (EMBED) { balance = typeof window.__rxBalance === "number" ? window.__rxBalance : 0; mount(); return; }
    restore(mount);
  }

  var renderedAvatarRound = -1;
  function hashSeed(n) {
    n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n = n ^ (n >>> 4);
    n = Math.imul(n, 0x27d4eb2d); n = n ^ (n >>> 15);
    return (n >>> 0) / 4294967296;
  }
  function seeded(idx, salt) { return hashSeed(idx * 7919 + salt * 104729 + 17); }

  var playerLogos = [
    "https://i.pravatar.cc/100?img=1",
    "https://i.pravatar.cc/100?img=2",
    "https://i.pravatar.cc/100?img=3",
    "https://i.pravatar.cc/100?img=4",
    "https://i.pravatar.cc/100?img=5",
    "https://i.pravatar.cc/100?img=6",
    "https://i.pravatar.cc/100?img=7",
    "https://i.pravatar.cc/100?img=8",
    "https://i.pravatar.cc/100?img=9",
    "https://i.pravatar.cc/100?img=10",
    "https://i.pravatar.cc/100?img=11",
    "https://i.pravatar.cc/100?img=12"
  ], planeLogos = [];
  var betRows = [], renderedBetRound = -1, drawnRound = -1;
  var maskedStarts = ["0", "1", "3", "5", "7", "8", "9", "a", "b", "d", "i", "k", "m", "p", "r", "s", "t", "y"];

  function avatarMarkup(row, cls) {
    if (row.logo) return '<span class="' + cls + '" data-skin="' + (row.skin || 1) + '"><img src="' + escHtml(row.logo) + '" alt=""></span>';
    return '<span class="' + cls + ' rx-avatar-fallback rx-avatar-' + row.skin + '"><i></i></span>';
  }
  function avatarImgFallback(ev) {
    var img = ev.target;
    if (!img || img.tagName !== "IMG" || !img.parentNode || !img.parentNode.classList) return;
    var host = img.parentNode;
    if (!host.classList.contains("rx-player-avatar") && !host.classList.contains("rx-crowd-avatar") && !host.classList.contains("rx-av")) return;
    var skin = parseInt(host.getAttribute("data-skin"), 10);
    if (!(skin >= 1 && skin <= 8)) skin = 1;
    host.classList.add("rx-avatar-fallback", "rx-avatar-" + skin);
    host.innerHTML = "<i></i>";
  }
  if (!window.__rxAvatarFallbackBound) {
    window.__rxAvatarFallbackBound = true;
    document.addEventListener("error", avatarImgFallback, true);
  }

  function avatars(el, seed) {
    if (!el || seed === renderedAvatarRound) return;
    renderedAvatarRound = seed;
    if (planeLogos.length) {
      var pool = planeLogos.slice();
      for (var s = pool.length - 1; s > 0; s--) {
        var j = Math.floor(hashSeed(seed * 7919 + s * 6151 + 77) * (s + 1));
        var tmp = pool[s]; pool[s] = pool[j]; pool[j] = tmp;
      }
      el.innerHTML = pool.slice(0, 3).map(function (src, i) { return avatarMarkup({ logo: src, skin: 1 + (i % 8) }, "rx-av"); }).join("");
      return;
    }
    buildBetRows(seed);
    if (betRows.length) {
      el.innerHTML = betRows.slice(0, 3).map(function (row) { return avatarMarkup(row, "rx-av"); }).join("");
      return;
    }
    var cols = ["#c9a227", "#4a8fd6", "#c0504d", "#7a5230", "#4f8a4f"];
    var h = "";
    for (var i = 0; i < 3; i++) h += '<span class="rx-av" style="background:' + cols[(seed + i) % cols.length] + '"></span>';
    el.innerHTML = h;
  }

  function buildBetRows(idx) {
    if (idx === renderedBetRound) return;
    renderedBetRound = idx;
    betRows = [];

    var live = (window.__rxLiveBets && window.__rxLiveBets[idx]) || {};
    var liveKeys = Object.keys(live);
    for (var r = 0; r < liveKeys.length; r++) {
      var lb = live[liveKeys[r]];
      if (!lb || !lb.amount) continue;
      betRows.push({
        name: lb.name || ("User" + String(lb.pid || r).slice(-4)),
        amount: Number(lb.amount) || 0,
        cashAt: lb.cashAt != null ? Number(lb.cashAt) : null,
        logo: "",
        skin: 1 + Math.floor(seeded(idx, r + 311) * 8),
        real: true,
        pid: lb.pid || r,
        win: lb.win != null ? Number(lb.win) : null
      });
    }

    var count = 24 + Math.floor(seeded(idx, 2) * 18);
    for (var i = 0; i < count; i++) {
      var raw = 1500 + Math.pow(seeded(idx, i + 7), 1.9) * 5400;
      var amount = Math.round(raw / 50) * 50;
      if (i < 3 && seeded(idx, i + 911) < 0.75) amount = (7 + Math.floor(seeded(idx, i + 951) * 4)) * 1000;
      var cashAt = 1.03 + seeded(idx, i + 71) * 5.8;
      var prefix = maskedStarts[Math.floor(seeded(idx, i + 131) * maskedStarts.length)];
      var suffix = Math.floor(seeded(idx, i + 191) * 10);
      betRows.push({ name: prefix + "***" + suffix, amount: amount, cashAt: cashAt, logo: "", skin: 1 + Math.floor(seeded(idx, i + 311) * 8) });
    }
    betRows.sort(function (a, b) { return b.amount - a.amount; });
    var pool = playerLogos.slice();
    for (var s = pool.length - 1; s > 0; s--) {
      var j = Math.floor(seeded(idx, s + 401) * (s + 1));
      var tmp = pool[s]; pool[s] = pool[j]; pool[j] = tmp;
    }
    if (pool.length) for (var k = 0; k < betRows.length; k++) if (!betRows[k].real) betRows[k].logo = pool[k % pool.length];
  }

  function totalBetMoney(idx, totalBets) {
    return 3000000 + Math.round(seeded(idx, 593) * 900000) + Math.round(totalBets * (40 + seeded(idx, 597) * 30));
  }
  function targetTotalWin(p, totalBets) {
    if (p.mode === "wait") return 0;
    var multiplier = p.mode === "fly" ? Math.min(E.liveMultiplier(p.t), p.crash) : p.crash;
    var roundStake = totalBetMoney(p.idx, totalBets);
    var winAtTwo = Math.max(1200000, Math.round(roundStake * 0.24));
    return Math.round(winAtTwo * (multiplier < 2 ? 0.84 + 0.16 * (multiplier - 1) : multiplier / 2));
  }
  function rowHTML(row, didWin) {
    var win = didWin ? (row.win != null ? row.win : row.amount * (row.cashAt || 1)) : 0;
    return '<div class="rx-trow' + (didWin ? ' won' : '') + '"><span class="rx-player">' + avatarMarkup(row, "rx-player-avatar") + '<b>' + escHtml(row.name) + '</b></span><span class="rx-b">' + money(row.amount) + '</span><span class="rx-x">' + (didWin && row.cashAt ? row.cashAt.toFixed(2) + 'x' : '') + '</span><span class="rx-w">' + (didWin ? money(win) : '') + '</span></div>';
  }

  var marketView = "all", statMetric = "win", statPeriod = "day", renderedStatsKey = "";
  function statDate(stepOffset) {
    var d = new Date(E.now() - stepOffset * E.ROUND_MS);
    return String(d.getUTCDate()).padStart(2, "0") + "." + String(d.getUTCMonth() + 1).padStart(2, "0") + "." + String(d.getUTCFullYear()).slice(-2) + " " + String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0");
  }
  function renderMarketView(idx) {
    var D = domRefs();
    var all = D.allView, stats = D.statsView, controls = D.statCtl;
    if (!all || !stats || !controls) return;
    all.style.display = marketView === "all" ? "block" : "none";
    stats.style.display = marketView === "all" ? "none" : "block";
    controls.style.display = marketView === "top" ? "grid" : "none";
    if (marketView === "all") return;
    var key = [marketView, statMetric, statPeriod, idx].join(":");
    if (key === renderedStatsKey) return;
    renderedStatsKey = key;
    var html = "";
    if (marketView === "previous") {
      var result = E.multiplierFor(GAME, idx);
      var previousBets = allBetTarget(idx);
      html = '<div class="rx-stat-head rx-prev-head"><span>Previous round</span><span>Bets</span></div>' +
        '<div class="rx-stat-row rx-prev-row"><b class="' + chipClass(result) + '">' + result.toFixed(2) + 'x</b><strong>' + previousBets.toLocaleString("en-US") + '</strong></div>';
    } else {
      var periodScale = statPeriod === "year" ? 365 : statPeriod === "month" ? 30 : 1;
      if (statMetric === "rounds") {
        html = '<div class="rx-round-head"><span>Date &amp; Time</span><span>X</span><span></span></div>';
        for (var j = 0; j < 14; j++) {
          var roundX = 80 + seeded(idx, j + 901) * (statPeriod === "year" ? 420000 : statPeriod === "month" ? 22000 : 850);
          html += '<div class="rx-round-row"><span>' + statDate(j * periodScale * 18) + '</span><strong>' + money(roundX) + 'x</strong><i aria-hidden="true">✓</i></div>';
        }
      } else {
        html = '<div class="rx-stat-head"><span>Player</span><span>Bet BDT</span><span>Win BDT</span></div>';
        for (var j2 = 0; j2 < 14; j2++) {
          var amount = Math.max(1, Math.round((1 + seeded(idx, j2 + 801) * 9999) * (statPeriod === "day" ? 1 : 1.3)));
          var res = statMetric === "x" ? 1200 + seeded(idx, j2 + 951) * 420000 : 1.05 + seeded(idx, j2 + 951) * 99;
          var roundMax = res * (1.08 + seeded(idx, j2 + 967) * 4.2);
          var winTotal = statMetric === "x" ? Math.min(1000000, amount * res) : amount * res;
          var row = { name: maskedStarts[Math.floor(seeded(idx, j2 + 991) * maskedStarts.length)] + "***" + Math.floor(seeded(idx, j2 + 997) * 10), amount: amount, logo: playerLogos.length ? playerLogos[j2 % playerLogos.length] : "", skin: 1 + (j2 % 8) };
          html += '<div class="rx-top-card"><div class="rx-top-user"><span class="rx-player">' + avatarMarkup(row, "rx-player-avatar") + '<b>' + escHtml(row.name) + '<small>' + statDate(j2 * periodScale * 30).split(" ")[0] + '</small></b></span><span class="rx-top-icons"><i>◯</i><i>✓</i></span></div><div class="rx-top-data"><span>Bet BDT<strong>' + money(amount) + '</strong></span><span>Result<strong>' + money(res) + 'x</strong></span><span>Win BDT<strong>' + money(winTotal) + '</strong></span><span>Round max.<strong>' + money(roundMax) + 'x</strong></span></div></div>';
        }
      }
    }
    stats.innerHTML = html;
  }

  function allBetTarget(idx) {
    var dh = new Date(Date.now() + 6 * 3600 * 1000).getUTCHours();
    var lo, hi;
    if (dh >= 4 && dh < 8) { lo = 2000; hi = 2500; }
    else if (dh >= 8 && dh < 15) { lo = 5500; hi = 6500; }
    else if (dh >= 15 && dh < 22) { lo = 8000; hi = 12000; }
    else { lo = 2500; hi = 4000; }
    var r = Math.pow(hashSeed(idx * 7919 + 13), 1.8);
    return Math.round(lo + r * (hi - lo));
  }

  var lastFlyCount = 0, lastCounterFrame = 0;
  function drawBetRows(p, shown, totalBets) {
    buildBetRows(p.idx);
    var liveM = p.mode === "fly" ? Math.min(E.liveMultiplier(p.t), p.crash) : (p.mode === "bust" ? p.crash : 1);
    var D = domRefs();
    var list = D.betlist;
    if (!list) return;
    var totalWinDisplay = targetTotalWin(p, totalBets);
    if (drawnRound !== p.idx) {
      drawnRound = p.idx;
      var html = "";
      for (var i = 0; i < betRows.length; i++) html += rowHTML(betRows[i], false);
      list.innerHTML = html;
      if (D.crowdAvs) D.crowdAvs.innerHTML = betRows.slice(0, 3).map(function (row) { return avatarMarkup(row, "rx-crowd-avatar"); }).join("");
    }
    var rows = list.querySelectorAll(".rx-trow");
    var wonCount = 0;
    for (var i2 = 0; i2 < betRows.length; i2++) {
      var r = betRows[i2];
      var rWon = r.real ? (r.win != null && r.cashAt != null) : (p.mode === "fly" && liveM >= r.cashAt && r.cashAt < p.crash);
      if (rWon) wonCount++;
    }
    for (var j = 0; j < rows.length && j < betRows.length; j++) {
      var row = betRows[j];
      var didWin = row.real
        ? (row.win != null && row.cashAt != null)
        : (p.mode === "fly" && liveM >= row.cashAt && row.cashAt < p.crash);
      var win = didWin ? (row.win != null ? row.win : row.amount * row.cashAt) : 0;
      var el = rows[j];
      var xTxt = didWin && row.cashAt ? row.cashAt.toFixed(2) + "x" : "";
      var wTxt = didWin ? money(win) : "";
      if (el.classList.contains("won") === didWin && el.getAttribute("data-wx") === xTxt) continue;
      el.classList.toggle("won", didWin);
      el.setAttribute("data-wx", xTxt);
      el.querySelector(".rx-x").textContent = xTxt;
      el.querySelector(".rx-w").textContent = wTxt;
    }
    if (D.betsTotal) D.betsTotal.textContent = totalBets.toLocaleString("en-US") + "/" + shown.toLocaleString("en-US");
    if (D.totalWin) D.totalWin.textContent = money(totalWinDisplay);
    if (D.betProg) D.betProg.style.width = (p.mode === "wait" ? Math.max(4, 100 - p.left / BET_MS * 100) : Math.max(5, 100 - wonCount / Math.max(1, betRows.length) * 100)) + "%";
  }

  function drawAllBet(p, now) {
    if (p.idx === drawnRound && now - lastCounterFrame < 120) return;
    lastCounterFrame = now;
    var tgt = allBetTarget(p.idx), shown;
    if (p.mode === "wait") {
      var prog = Math.max(0, Math.min(1, 1 - p.left / BET_MS));
      shown = Math.round(10 + (tgt - 10) * Math.pow(prog, 0.65));
      lastFlyCount = shown;
    } else if (p.mode === "fly") {
      var flightMs = Math.max(1, E.flightDuration(p.crash));
      var prog2 = Math.max(0, Math.min(1, p.t / flightMs));
      var floor = p.crash >= 500 ? 4 : Math.round(tgt * Math.max(0.12, 0.45 - Math.log10(Math.max(1, p.crash)) * 0.12));
      shown = Math.round(floor + (tgt - floor) * Math.pow(1 - prog2, 1.6));
      lastFlyCount = shown;
    } else shown = lastFlyCount || tgt;
    shown = Math.max(0, shown);
    var privateCount = Math.round(shown * 2 / 3);
    var lc = domRefs().livecount;
    if (lc) lc.textContent = Math.max(2, privateCount).toLocaleString("en-US");
    drawBetRows(p, shown, p.mode === "wait" ? shown : tgt);
  }

  function chipClass(m) { return m < 2 ? "rx-blue" : m < 10 ? "rx-pur" : "rx-pink"; }

  var lastHist = -1;
  function drawHistory(prevIdx) {
    if (prevIdx === lastHist) return;
    lastHist = prevIdx;
    var D = domRefs();
    var indices = E.stepBackIndex(prevIdx, 60);
    var h = "", all = "";
    for (var k = 0; k < 12 && k < indices.length; k++) {
      var m = E.multiplierFor(GAME, indices[k]);
      h += '<span class="rx-chip ' + chipClass(m) + '">' + m.toFixed(2) + 'x</span>';
    }
    for (var j = 0; j < indices.length; j++) {
      var full = E.multiplierFor(GAME, indices[j]);
      all += '<span class="rx-history-chip ' + chipClass(full) + (full >= 10 ? ' rx-history-big' : full < 2 ? ' rx-history-small' : '') + '">' + full.toFixed(2) + 'x</span>';
    }
    if (D.hist) D.hist.innerHTML = h;
    if (D.histGrid) D.histGrid.innerHTML = all;
  }

  var PLANE_IMG = new Image();
  try {
    PLANE_IMG.src = (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.getURL)
      ? chrome.runtime.getURL("img/rx-plane.png")
      : PLANE_SVG_DATA;
  } catch (e) { PLANE_IMG.src = PLANE_SVG_DATA; }
  PLANE_IMG.onerror = function () {
    if (PLANE_IMG.src !== PLANE_SVG_DATA) {
      PLANE_IMG.src = PLANE_SVG_DATA;
      var ip = root.querySelector("#rx-idle-plane");
      if (ip) ip.src = PLANE_SVG_DATA;
    }
  };
  var idlePlane = root.querySelector("#rx-idle-plane");
  if (idlePlane) idlePlane.src = PLANE_IMG.src;

  function plane(c, x, y, size, angle, floating) {
    c.save(); c.translate(x, y); if (angle) c.rotate(angle);
    if (PLANE_IMG.complete && PLANE_IMG.naturalWidth) {
      var hgt = size || 42, wdt = hgt * (PLANE_IMG.naturalWidth / PLANE_IMG.naturalHeight);
      if (floating) { c.shadowColor = "rgba(0,0,0,.55)"; c.shadowBlur = 10; c.shadowOffsetY = 7; }
      c.drawImage(PLANE_IMG, -wdt * 0.06, -hgt / 2, wdt, hgt);
    }
    c.restore();
  }
  function rays(c, w, h, moving) {
    var now = Date.now(), elapsed = Math.min(80, now - lightTick); lightTick = now;
    if (moving && prefAnim) lightSpin += (elapsed / 1000) * 0.16;
    var bg = c.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "rgba(3,12,17,.92)"); bg.addColorStop(0.55, "rgba(4,15,21,.68)"); bg.addColorStop(1, "rgba(0,0,0,.94)");
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    c.save(); c.globalCompositeOperation = "screen"; c.translate(-w * 0.18, h * 1.22);
    var count = 22, span = Math.PI * 0.62, step = span / count, spin = lightSpin % (step * 2), reach = Math.hypot(w, h) * 2.4;
    for (var r = 0; r < count; r++) {
      var a = -Math.PI * 0.86 + spin + r * step * 2;
      c.beginPath(); c.moveTo(0, 0);
      c.lineTo(Math.cos(a - step * 0.5) * reach, Math.sin(a - step * 0.5) * reach);
      c.lineTo(Math.cos(a + step * 0.5) * reach, Math.sin(a + step * 0.5) * reach);
      c.closePath();
      var rg = c.createRadialGradient(0, 0, 0, 0, 0, reach);
      rg.addColorStop(0, "rgba(198,120,255,.20)"); rg.addColorStop(0.5, "rgba(150,60,245,.15)"); rg.addColorStop(1, "rgba(71,18,139,0)");
      c.fillStyle = rg; c.fill();
    }
    c.restore();
  }

  function curve(p) {
    var D = domRefs();
    var cv = D.cv, c = D.ctx;
    if (!cv || !c) return;
    var w = cv.clientWidth, h = cv.clientHeight;
    if (w <= 0 || h <= 0) return;
    var dpr = window.devicePixelRatio || 1;
    var tw = Math.round(w * dpr), th = Math.round(h * dpr);
    if (cv.width !== tw || cv.height !== th) { cv.width = tw; cv.height = th; }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    c.fillStyle = "#000"; c.fillRect(0, 0, w, h);
    if (p.mode === "wait") return;
    rays(c, w, h, p.mode !== "bust");
    var planeSize = Math.max(46, Math.min(54, h * 0.23));
    var planeWidth = planeSize * (PLANE_IMG.naturalWidth && PLANE_IMG.naturalHeight ? PLANE_IMG.naturalWidth / PLANE_IMG.naturalHeight : 1.59);
    var x0 = 2, y0 = h - planeSize * 0.32;
    var x1 = Math.max(x0, w - planeWidth - 10), y1 = Math.max(planeSize * 0.58, h * 0.22);
    if (p.mode === "bust") {
      if (!prefAnim) return;
      var escapeT = Math.max(0, p.bustT || 0), dashT = escapeT / 1000;
      var dash = 9000 * dashT + 7000 * dashT * dashT;
      var escapeX = x1 + dash, escapeY = y1 - dash * 0.28;
      var noseUp = Math.max(0.08, 0.20 - dashT * 0.32);
      if (escapeX < w + planeWidth && escapeY > -planeSize) plane(c, escapeX, escapeY, planeSize, noseUp);
      return;
    }
    var travelMs = 7200, prog = prefAnim ? Math.min(1, p.t / travelMs) : 0.7;
    function point(t) { var bx = x0 + (x1 - x0) * t, easedRise = t * t * (3 - 2 * t), by = y0 - (y0 - y1) * easedRise; return { x: bx, y: by }; }
    var pos = point(prog), atEdge = prog >= 1;
    var floatRange = p.crash >= 10 ? Math.min(36, h * 0.162) : Math.min(19.8, h * 0.09);
    var edgeT = Math.max(0, p.t - travelMs);
    var sway = (atEdge && prefAnim) ? Math.sin(edgeT / 1800) * floatRange : 0;
    var px = pos.x, py = pos.y + sway, ang = 0.19;
    var tailLocalX = planeSize * 0.26, tailLocalY = planeSize * 0.39;
    var attach = { x: px + tailLocalX * Math.cos(ang) - tailLocalY * Math.sin(ang), y: py + tailLocalX * Math.sin(ang) + tailLocalY * Math.cos(ang) };
    var cxq = attach.x * 0.46, cyq = h - (h - attach.y) * 0.10;
    c.beginPath(); c.moveTo(0, h); c.quadraticCurveTo(cxq, cyq, attach.x, attach.y); c.lineTo(attach.x, h); c.closePath();
    var wash = c.createLinearGradient(0, attach.y, 0, h);
    wash.addColorStop(0, "rgba(223,23,51,.84)"); wash.addColorStop(0.55, "rgba(223,23,51,.63)"); wash.addColorStop(1, "rgba(150,3,36,.42)");
    c.fillStyle = wash; c.fill();
    plane(c, px, py, planeSize, ang, atEdge);
    c.save(); c.shadowColor = "transparent"; c.shadowBlur = 0; c.shadowOffsetY = 0;
    c.beginPath(); c.moveTo(0, h); c.quadraticCurveTo(cxq, cyq, attach.x, attach.y);
    c.lineJoin = "round"; c.lineCap = "round"; c.strokeStyle = "rgb(223,23,51)"; c.lineWidth = 3.24; c.stroke();
    c.restore();
  }

  function phase(now) {
    var s = E.roundSchedule(now);
    var dur = s.flightMs;
    if (now < s.takeOff) return { idx: s.index, mode: "wait", left: s.takeOff - now, target: s.target, dur: dur, crash: s.target };
    if (now < s.crashAt) return { idx: s.index, mode: "fly", t: now - s.takeOff, target: s.target, dur: dur, crash: s.target };
    return { idx: s.index, mode: "bust", t: dur, bustT: now - s.crashAt, target: s.target, dur: dur, crash: s.target };
  }

  var pendingCommit = [false, false];

  function syncAutoUI(i) {
    var p = root.querySelector('.rx-panel[data-i="' + i + '"]');
    if (!p) return;
    var bSw = p.querySelector('[data-auto="bet"]');
    var cSw = p.querySelector('[data-auto="cash"]');
    if (bSw) bSw.classList.toggle("on", autoState[i].autoBet);
    if (cSw) cSw.classList.toggle("on", autoState[i].autoCash);
  }

  async function action(i, isAuto) {
    if (pendingCommit[i]) return;
    var p = phase(E.now());
    if (stake[i] == null) {
      if (p.mode !== "wait") {
        if (isAuto) return;
        if (queuedBet[i]) {
          queuedBet[i] = false;
          showAlert("পরের রাউন্ডের বাজি বাতিল করা হয়েছে");
          return;
        }
        bet[i] = clampBet(bet[i]);
        if (bet[i] > balance) { showAlert("Balance নাই — ৳" + money(bet[i]) + " প্রয়োজন, ডিপোজিট করুন"); return; }
        queuedBet[i] = true;
        showAlert("Next Round — পরের রাউন্ডের শুরুতে বাজি ধরা হবে");
        return;
      }
      queuedBet[i] = false;
      var amtEl = root.querySelector("#rx-amt-" + i);
      if (amtEl && editingAmt[i] && amtEl.value.trim() === "") bet[i] = MIN_BET;
      bet[i] = clampBet(bet[i]);
      if (bet[i] > balance) {
        if (isAuto) { autoState[i].autoBet = false; syncAutoUI(i); }
        showAlert("Balance নাই — ৳" + money(bet[i]) + " প্রয়োজন, ডিপোজিট করুন");
        return;
      }
      var amount = bet[i], prevBalance = balance;
      stake[i] = { amount: amount, round: p.idx };
      balance = Math.max(0, Math.round((balance - amount) * 100) / 100);
      playTone(520, 0.08, "triangle", 0.05);

      if (typeof window.__rxCommitBalance === "function") {
        pendingCommit[i] = true;
        _committingCount++;
        window.__rxCommitBalance(-amount, { type: "bet", round: p.idx }).then(function (res) {
          pendingCommit[i] = false;
          _committingCount = Math.max(0, _committingCount - 1);
          if (!res || !res.ok) {
            stake[i] = null;
            balance = (typeof window.__rxServerBalance === "number" && res && res.reason === "insufficient") ? window.__rxServerBalance : prevBalance;
            showAlert(res && res.reason === "insufficient" ? "Balance নাই — ডিপোজিট করুন" : (res && res.reason === "blocked" ? "অ্যাকাউন্ট সাময়িক স্থগিত" : "বাজি নেওয়া যায়নি, আবার চেষ্টা করুন"));
            return;
          }
          if (typeof res.balance === "number") balance = res.balance;
          if (typeof window.__rxBroadcastBet === "function") { try { window.__rxBroadcastBet(p.idx, amount, i); } catch (e) {} }
        });
      } else if (EMBED && typeof window.__rxPlaceBet === "function") {
        pendingCommit[i] = true;
        window.__rxPlaceBet(amount, i + 1).then(function (placed) {
          pendingCommit[i] = false;
          if (!placed || !placed.ok) {
            stake[i] = null; balance = prevBalance;
            showAlert(placed && placed.reason === "balance" ? "Balance নাই — ডিপোজিট করুন" : "বাজি নেওয়া যায়নি, আবার চেষ্টা করুন");
            return;
          }
          balance = Number(placed.balance);
        }).catch(function () { pendingCommit[i] = false; stake[i] = null; balance = prevBalance; showAlert("বাজি নেওয়া যায়নি, আবার চেষ্টা করুন"); });
      } else store({ rx_balance: balance, rx_trx: depositTrx });
    } else if (p.mode === "fly" && stake[i] && stake[i].round === p.idx) {
      var m = Math.min(E.liveMultiplier(p.t), p.crash), wonAmount = stake[i].amount, wonTotal = Math.round(wonAmount * m * 100) / 100;
      var savedStake = stake[i];
      stake[i] = null;
      if (typeof window.__rxCommitBalance === "function") {
        pendingCommit[i] = true;
        _committingCount++;
        window.__rxCommitBalance(wonTotal, { type: "cashout", round: p.idx, stake: wonAmount, mult: m }).then(function (res) {
          pendingCommit[i] = false;
          _committingCount = Math.max(0, _committingCount - 1);
          if (!res || !res.ok) {
            var pNow = phase(E.now());
            if (pNow.mode === "fly" && pNow.idx === savedStake.round) stake[i] = savedStake;
            showAlert("ক্যাশ আউট হয়নি, আবার চেষ্টা করুন");
            return;
          }
          if (typeof res.balance === "number") balance = res.balance;
          showWin(wonAmount, m, wonTotal, i + 1);
          playTone(880, 0.16, "sine", 0.08);
          pushMyHistory({ round: p.idx, bet: wonAmount, mult: m, win: wonTotal, ts: Date.now() });
          if (typeof window.__rxBroadcastCashout === "function") { try { window.__rxBroadcastCashout(p.idx, m, wonTotal, i); } catch (e) {} }
        });
      } else if (EMBED && typeof window.__rxCashout === "function") {
        pendingCommit[i] = true;
        balance += wonTotal;
        window.__rxCashout(i + 1).then(function (cashed) {
          pendingCommit[i] = false;
          if (!cashed || !cashed.ok) {
            balance -= wonTotal;
            showAlert(cashed && cashed.reason === "crashed" ? "বিমান উড়ে গেছে" : "ক্যাশ আউট হয়নি");
            return;
          }
          balance = Number(cashed.balance);
          showWin(wonAmount, Number(cashed.multiplier), Number(cashed.payout), i + 1);
          playTone(880, 0.16, "sine", 0.08);
          pushMyHistory({ round: p.idx, bet: wonAmount, mult: Number(cashed.multiplier), win: Number(cashed.payout), ts: Date.now() });
        }).catch(function () { pendingCommit[i] = false; balance -= wonTotal; showAlert("ক্যাশ আউট হয়নি"); });
      } else {
        balance += wonTotal;
        showWin(wonAmount, m, wonTotal, i + 1);
        playTone(880, 0.16, "sine", 0.08);
        pushMyHistory({ round: p.idx, bet: wonAmount, mult: m, win: wonTotal, ts: Date.now() });
        store({ rx_balance: balance, rx_trx: depositTrx });
      }
    } else if (p.mode === "wait" && stake[i]) {
      var back = stake[i].amount, refundRound = stake[i].round;
      stake[i] = null;
      if (typeof window.__rxCommitBalance === "function") {
        pendingCommit[i] = true;
        _committingCount++;
        window.__rxCommitBalance(back, { type: "refund", round: refundRound, betAmount: back }).then(function (res) {
          pendingCommit[i] = false;
          _committingCount = Math.max(0, _committingCount - 1);
          if (res && res.ok && typeof res.balance === "number") balance = res.balance;
        });
        if (typeof window.__rxBroadcastCancel === "function") { try { window.__rxBroadcastCancel(refundRound, i); } catch (e) {} }
      } else if (EMBED && typeof window.__rxCancelBet === "function") {
        balance += back;
        window.__rxCancelBet(i + 1).then(function (cancelled) { if (cancelled && cancelled.ok) balance = Number(cancelled.balance); }).catch(function () {});
      } else {
        balance += back;
        store({ rx_balance: balance, rx_trx: depositTrx });
      }
    }
  }

  function openMenuModal(kind) {
    var main = root.querySelector("#rx-menu-main");
    var sub = root.querySelector("#rx-menu-sub");
    if (!main || !sub) return;
    main.style.display = "none";
    sub.classList.add("open");
    var title = "Info", body = "";
    if (kind === "history") {
      title = "My Bet History";
      if (!myHistory.length) {
        body = '<p style="color:#9ea0a3">এখনো কোনো বাজির হিস্ট্রি নেই।</p>';
      } else {
        body = myHistory.slice(0, 20).map(function (h) {
          var isWin = h.win > 0;
          return '<div class="rx-hist-item"><span>Bet: ৳' + money(h.bet) + '</span><span>' + (isWin ? h.mult.toFixed(2) + 'x' : 'Bust') + '</span><b style="color:' + (isWin ? '#28a909' : '#e50539') + '">' + (isWin ? '+৳' + money(h.win) : '-৳' + money(h.bet)) + '</b></div>';
        }).join("");
      }
    } else if (kind === "limits") {
      title = "Game Limits";
      body = '<div class="rx-hist-item"><span>Minimum Bet</span><b>10.00 BDT</b></div>' +
             '<div class="rx-hist-item"><span>Maximum Bet</span><b>10,000.00 BDT</b></div>' +
             '<div class="rx-hist-item"><span>Auto Cash Out Min</span><b>1.01x</b></div>';
    } else if (kind === "howto") {
      title = "How To Play";
      body = '<p>১. রাউন্ড শুরু হওয়ার আগে বাজির পরিমাণ ঠিক করে <b>Bet</b> চাপুন।<br>২. বিমান উড়তে শুরু করলে মাল্টিপ্লায়ার বাড়তে থাকবে।<br>৩. বিমান উড়ে যাওয়ার (Bust) আগেই <b>Cash Out</b> চাপলে জিতবেন।</p>';
    } else if (kind === "rules") {
      title = "Game Rules";
      body = '<p>প্রতিটি রাউন্ডের ফলাফল প্রোভাবলি ফেয়ার অ্যালগরিদম দ্বারা নির্ধারিত। অটো ক্যাশআউট সেট করা থাকলে তা নির্ধারিত মাল্টিপ্লায়ারে প্রয়োগ হবে।</p>';
    } else if (kind === "fair") {
      title = "Provably Fair Settings";
      var cur = E.roundSchedule(E.now());
      body = '<p>প্রতিটি রাউন্ডের ফলাফল SHA/FNV-ভিত্তিক সিড হ্যাশ থেকে তৈরি হয়।<br><b>Current Round:</b> #' + cur.index + '<br><b>PID:</b> ' + escHtml(window.__rxPid || "-") + '</p>';
    }
    sub.innerHTML = '<div class="rx-subhead"><b>' + title + '</b><button type="button" class="rx-subback" id="rx-sub-back">&#8592; Back</button></div>' + body;
    var backBtn = sub.querySelector("#rx-sub-back");
    if (backBtn) backBtn.onclick = function () { sub.classList.remove("open"); main.style.display = ""; };
  }

  var previousOverflow = "";
  var _domMounted = false, _uiBound = false, _loopQueued = false, _mountScheduled = false;
  function getOverlayHost() {
    if (EMBED) return document.getElementById("rx-mount") || document.body || document.documentElement;
    var b = document.body;
    if (b) {
      try {
        var tf = window.getComputedStyle && window.getComputedStyle(b).transform;
        if (tf && tf !== "none") return document.documentElement || b;
      } catch (e) {}
      return b;
    }
    return document.documentElement;
  }
  function ensureRootAttached() {
    addCss();
    var host = getOverlayHost();
    if (!host) return false;
    if (!root.isConnected) {
      _dom = null;
      host.appendChild(root);
    }
    return true;
  }
  function ensureLoop() {
    if (dead || _loopQueued) return;
    _loopQueued = true;
    requestAnimationFrame(loop);
  }
  function syncVisibility() {
    if (!_domMounted && !mounted) return;
    var gx = root.querySelector("#rx-game-x");
    if (visible) {
      addCss();
      ensureRootAttached();
      if (!EMBED && document.documentElement && document.documentElement.style.overflow !== "hidden") {
        previousOverflow = document.documentElement.style.overflow;
        document.documentElement.style.overflow = "hidden";
      }
      root.style.setProperty("display", "block", "important");
      if (gx) gx.style.display = (manualOpen && !EMBED) ? "" : "none";
      ensureLoop();
    } else {
      root.style.setProperty("display", "none", "important");
      if (!EMBED && document.documentElement && !document.getElementById("rx-gw-ov")) {
        document.documentElement.style.overflow = previousOverflow || "";
      }
      if (gx) gx.style.display = "none";
    }
  }
  function mount() {
    _mountScheduled = false;
    var host = getOverlayHost();
    if (!host) {
      if (!_mountScheduled) {
        _mountScheduled = true;
        T(mount, 50);
      }
      return;
    }
    ensureRootAttached();
    if (!_uiBound) {
      _uiBound = true;
      root.querySelectorAll(".rx-panel").forEach(function (p) {
        var i = +p.dataset.i;
        p.innerHTML = panelHTML(i);
        p.querySelectorAll(".rx-seg button").forEach(function (b) {
          b.onclick = function () {
            p.querySelectorAll(".rx-seg button").forEach(function (x) { x.classList.remove("on"); });
            b.classList.add("on");
            var tab = b.dataset.tab || "bet";
            autoState[i].tab = tab;
            var bar = p.querySelector("#rx-auto-bar-" + i);
            if (bar && i === 1) bar.classList.toggle("hidden", tab !== "auto");
          };
        });
        var mini = p.querySelector("#rx-mini-1");
        if (mini) mini.onclick = function () { p.classList.toggle("collapsed"); };

        p.querySelectorAll(".rx-sw").forEach(function (s) {
          s.onclick = function () {
            s.classList.toggle("on");
            var kind = s.dataset.auto;
            if (kind === "bet") autoState[i].autoBet = s.classList.contains("on");
            if (kind === "cash") autoState[i].autoCash = s.classList.contains("on");
          };
        });
        var axIn = p.querySelector("#rx-autox-" + i);
        if (axIn) {
          axIn.addEventListener("blur", function () {
            var v = clampMult(parseFloat(String(axIn.value).replace(/[^0-9.]/g, "")));
            autoState[i].target = v;
            axIn.value = v.toFixed(2);
          });
        }
        p.querySelectorAll("[data-d]").forEach(function (b) { b.onclick = function () { bet[i] = clampBet(bet[i] + (+b.dataset.d) * 10); }; });
        p.querySelectorAll("[data-q]").forEach(function (b) { b.onclick = function () { bet[i] = clampBet(+b.dataset.q); }; });
        p.querySelector("#rx-bet-" + i).onclick = function () { action(i, false); };
        var amtIn = p.querySelector("#rx-amt-" + i);
        amtIn.addEventListener("focus", function () { editingAmt[i] = true; amtIn.value = bet[i]; amtIn.select(); });
        amtIn.addEventListener("input", function () {
          var raw = String(amtIn.value).replace(/[^0-9.]/g, "");
          if (!raw) { bet[i] = MIN_BET; return; }
          var v = parseFloat(raw);
          if (!isNaN(v)) bet[i] = clampBet(v);
        });
        amtIn.addEventListener("blur", function () { editingAmt[i] = false; bet[i] = clampBet(bet[i]); amtIn.value = money(bet[i]); });
      });

      root.querySelector("#rx-menu").onclick = function () { openSheet("#rx-sheet"); };
      var gx = root.querySelector("#rx-game-x");
      if (gx) gx.onclick = function () {
        try {
          if (typeof window.__rxAviatorUIClose === "function") window.__rxAviatorUIClose();
          else if (window.__rxCloseGame) window.__rxCloseGame();
        } catch (e) {}
      };

      var sheet = root.querySelector("#rx-sheet");
      var sheetCard = root.querySelector(".rx-menu-card");
      if (sheetCard) sheetCard.addEventListener("click", function (e) { e.stopPropagation(); });
      if (sheet) sheet.addEventListener("click", function () { closeSheet("#rx-sheet"); });
      var sx = root.querySelector("#rx-sheet-x");
      if (sx) sx.onclick = function () { closeSheet("#rx-sheet"); };

      var avBtn = root.querySelector("#rx-change-av");
      if (avBtn) {
        var avList = ["🧑‍✈️", "🚀", "🦅", "🦊", "🦁", "🐯", "💎", "🔥"];
        avBtn.onclick = function () {
          var idx = (avList.indexOf(prefAvatar) + 1) % avList.length;
          prefAvatar = avList[idx];
          var mav = root.querySelector("#rx-mavatar");
          if (mav) mav.textContent = prefAvatar;
          savePrefs();
        };
      }

      root.querySelectorAll("[data-pref]").forEach(function (btn) {
        btn.onclick = function () {
          var k = btn.dataset.pref;
          var sw = btn.querySelector(".rx-msw");
          if (k === "sound") { prefSound = !prefSound; if (sw) sw.classList.toggle("on", prefSound); }
          else if (k === "music") { prefMusic = !prefMusic; if (sw) sw.classList.toggle("on", prefMusic); }
          else if (k === "anim") { prefAnim = !prefAnim; if (sw) sw.classList.toggle("on", prefAnim); }
          savePrefs();
        };
      });

      root.querySelectorAll("[data-modal]").forEach(function (btn) {
        btn.onclick = function () { openMenuModal(btn.dataset.modal); };
      });

      root.querySelector("#rx-more").onclick = function () { root.querySelector("#rx-history").classList.toggle("open"); };
      root.querySelector("#rx-history-x").onclick = function () { root.querySelector("#rx-history").classList.remove("open"); };
      root.querySelectorAll(".rx-market-tabs button").forEach(function (button) {
        button.onclick = function () {
          marketView = button.dataset.view || "all";
          root.querySelectorAll(".rx-market-tabs button").forEach(function (x) { x.classList.toggle("on", x === button); });
          renderMarketView(lastHist);
        };
      });
      root.querySelectorAll("[data-metric]").forEach(function (button) {
        button.onclick = function () { statMetric = button.dataset.metric || "win"; root.querySelectorAll("[data-metric]").forEach(function (x) { x.classList.toggle("on", x === button); }); renderMarketView(lastHist); };
      });
      root.querySelectorAll("[data-period]").forEach(function (button) {
        button.onclick = function () { statPeriod = button.dataset.period || "day"; root.querySelectorAll("[data-period]").forEach(function (x) { x.classList.toggle("on", x === button); }); renderMarketView(lastHist); };
      });
      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape") {
          var sh = root.querySelector("#rx-sheet");
          var hi = root.querySelector("#rx-history");
          var hadSub = (sh && sh.classList.contains("open")) || (hi && hi.classList.contains("open"));
          if (sh) sh.classList.remove("open");
          if (hi) hi.classList.remove("open");
          if (hadSub && e.stopImmediatePropagation) { try { e.stopImmediatePropagation(); } catch (er) {} }
        }
      }, true);
    }

    _domMounted = true;
    if (typeof window.__rxRenderCustomLinks === "function") { try { window.__rxRenderCustomLinks(); } catch (e) {} }
    syncVisibility();
  }

  var _dom = null, _lastBtnKey = ["", ""], _lastMode = "", _lastBarW = "", _lastBalTxt = "";
  function domRefs() {
    if (_dom && _dom.ok) return _dom;
    _dom = {
      avs: root.querySelector("#rx-avs"),
      state: root.querySelector("#rx-state"),
      mult: root.querySelector("#rx-mult"),
      idle: root.querySelector("#rx-idle"),
      bar: root.querySelector("#rx-bar"),
      bal: root.querySelector("#rx-bal"),
      mbal: root.querySelector("#rx-mbal"),
      amt: [root.querySelector("#rx-amt-0"), root.querySelector("#rx-amt-1")],
      bet: [root.querySelector("#rx-bet-0"), root.querySelector("#rx-bet-1")],
      livecount: root.querySelector("#rx-livecount"),
      betlist: root.querySelector("#rx-betlist"),
      betsTotal: root.querySelector("#rx-bets-total"),
      totalWin: root.querySelector("#rx-total-win"),
      betProg: root.querySelector("#rx-bet-progress"),
      crowdAvs: root.querySelector("#rx-crowd-avatars"),
      hist: root.querySelector("#rx-hist"),
      histGrid: root.querySelector("#rx-history-grid"),
      allView: root.querySelector("#rx-all-view"),
      statsView: root.querySelector("#rx-stats-view"),
      statCtl: root.querySelector("#rx-stat-controls"),
      cv: root.querySelector("#rx-cv")
    };
    _dom.ctx = _dom.cv && _dom.cv.getContext ? _dom.cv.getContext("2d") : null;
    _dom.ok = !!(_dom.state && _dom.mult && _dom.cv);
    return _dom;
  }

  function loop() {
    _loopQueued = false;
    if (dead) return;
    if (root.style.display === "none" || document.hidden || !root.isConnected) {
      T(ensureLoop, 300);
      return;
    }
    var D = domRefs();
    if (!D.ok) { T(ensureLoop, 300); return; }
    var now = E.now(), p = phase(now);
    if (typeof window.__rxSetCurrentRound === "function") { try { window.__rxSetCurrentRound(p.idx); } catch (e) {} }
    var prevArr = E.stepBackIndex(p.idx, 2);
    var prevIdx = prevArr.length > 1 ? prevArr[1] : (p.idx - 1);
    drawHistory(prevIdx);
    renderMarketView(prevIdx);
    avatars(D.avs, p.idx);
    drawAllBet(p, now);

    var st = D.state, mu = D.mult, idle = D.idle;
    if (p.mode === "wait") {
      if (_lastMode !== "wait") { idle.classList.add("on"); st.style.display = "none"; mu.style.display = "none"; _lastMode = "wait"; }
      var bw = ((p.left / BET_MS) * 100).toFixed(1) + "%";
      if (bw !== _lastBarW) { D.bar.style.width = bw; _lastBarW = bw; }
      for (var qk = 0; qk < 2; qk++) {
        if (queuedBet[qk] && stake[qk] == null && !pendingCommit[qk]) {
          queuedBet[qk] = false;
          action(qk, false);
        }
      }
      for (var ab = 0; ab < 2; ab++) {
        if (autoState[ab].autoBet && !stake[ab] && !pendingCommit[ab] && autoState[ab].lastBetRound !== p.idx) {
          autoState[ab].lastBetRound = p.idx;
          action(ab, true);
        }
      }
    } else if (p.mode === "fly") {
      if (_lastMode !== "fly") { idle.classList.remove("on"); st.style.display = "none"; mu.style.display = "block"; mu.classList.remove("rx-bust"); _lastMode = "fly"; playTone(340, 0.12, "sine", 0.04); }
      var liveM = Math.min(E.liveMultiplier(p.t), p.crash);
      mu.textContent = liveM.toFixed(2) + "x";
      for (var ac = 0; ac < 2; ac++) {
        if (autoState[ac].autoCash && stake[ac] && stake[ac].round === p.idx && !pendingCommit[ac] && autoState[ac].lastCashRound !== p.idx && liveM >= autoState[ac].target) {
          autoState[ac].lastCashRound = p.idx;
          action(ac, true);
        }
      }
    } else {
      if (_lastMode !== "bust") {
        idle.classList.remove("on"); mu.style.display = "block"; st.style.display = "block";
        mu.classList.add("rx-bust"); _lastMode = "bust";
        mu.textContent = p.crash.toFixed(2) + "x";
        playTone(170, 0.25, "sawtooth", 0.05);
        for (var i = 0; i < 2; i++) {
          if (stake[i] && stake[i].round === p.idx) {
            pushMyHistory({ round: p.idx, bet: stake[i].amount, mult: p.crash, win: 0, ts: Date.now() });
            stake[i] = null;
          }
        }
      }
    }
    curve(p);

    if (_committingCount === 0) {
      if (typeof window.__rxServerBalance === "number" && window.__rxServerBalance !== lastAccountBalance) {
        lastAccountBalance = window.__rxServerBalance;
        balance = window.__rxServerBalance;
      } else if (EMBED && typeof window.__rxBalance === "number" && window.__rxBalance !== lastAccountBalance) {
        lastAccountBalance = window.__rxBalance;
        balance = window.__rxBalance;
      }
    }
    var balTxt = money(balance);
    if (balTxt !== _lastBalTxt) {
      D.bal.textContent = balTxt;
      if (D.mbal) D.mbal.textContent = balTxt + " BDT";
      _lastBalTxt = balTxt;
    }
    for (var j = 0; j < 2; j++) {
      var amtEl = D.amt[j];
      if (amtEl) {
        var amtTxt = money(bet[j]);
        if (!editingAmt[j] && document.activeElement !== amtEl && amtEl.value !== amtTxt) amtEl.value = amtTxt;
      }
      var btn = D.bet[j];
      if (!btn) continue;
      var key, html;
      if (queuedBet[j] && !stake[j]) {
        key = "queue:" + bet[j];
        html = "Cancel<small>Waiting ৳" + money(bet[j]) + "</small>";
      } else if (!stake[j]) {
        key = "bet:" + bet[j];
        html = "Bet<small>" + money(bet[j]) + " BDT</small>";
      } else if (p.mode === "fly" && stake[j].round === p.idx) {
        var cw = stake[j].amount * Math.min(E.liveMultiplier(p.t), p.crash);
        key = "cash:" + Math.floor(cw);
        html = "Cash Out<small>" + money(cw) + " BDT</small>";
      } else {
        key = "cancel:" + stake[j].amount;
        html = "Cancel<small>" + money(stake[j].amount) + " BDT</small>";
      }
      if (pendingCommit[j]) key += ":lock";
      if (key !== _lastBtnKey[j]) {
        _lastBtnKey[j] = key;
        btn.classList.remove("cancel", "cash", "locked");
        if (key.indexOf("cash:") === 0) btn.classList.add("cash");
        else if (key.indexOf("cancel:") === 0 || key.indexOf("queue:") === 0) btn.classList.add("cancel");
        if (pendingCommit[j]) btn.classList.add("locked");
        if (btn.innerHTML !== html) btn.innerHTML = html;
      }
    }
    if (!dead) ensureLoop();
  }

  var applied = { design: "", balance: null, status: null };
  function applySettings(s) {
    if (!s) return;
    if (Array.isArray(s.player_logos)) {
      var nextLogos = s.player_logos.filter(function (x) { return typeof x === "string" && x; });
      if (nextLogos.join("|") !== playerLogos.join("|")) { playerLogos = nextLogos; renderedBetRound = -1; }
    }
    if (Array.isArray(s.plane_logos)) {
      var nextPlane = s.plane_logos.filter(function (x) { return typeof x === "string" && x; });
      if (nextPlane.join("|") !== planeLogos.join("|")) { planeLogos = nextPlane; renderedAvatarRound = -1; }
    }
    if (s.design && s.design !== applied.design) { applied.design = s.design; root.setAttribute("data-rx-theme", s.design); }
    if (typeof s.status === "boolean") applied.status = s.status;
    if (EMBED) return;
    if (typeof s.demo_balance === "number" && s.demo_balance !== applied.balance) {
      applied.balance = s.demo_balance;
      if (typeof window.__rxServerBalance !== "number") {
        balance = s.demo_balance;
        store({ rx_balance: balance, rx_trx: depositTrx });
      }
    }
  }
  window.__rxApplySettings = applySettings;
  window.__rxOnLiveBets = function (roundIdx, bets) {
    if (!window.__rxLiveBets) window.__rxLiveBets = {};
    window.__rxLiveBets[roundIdx] = bets || {};
    if (roundIdx === drawnRound) { drawnRound = -1; renderedBetRound = -1; }
  };

  try { if (window.__rxDesign) { applied.design = window.__rxDesign; root.setAttribute("data-rx-theme", window.__rxDesign); } } catch (e) {}

  var AVI = /(aviator|spribe|scripe|jetx|jet-x)/i;
  function bigLiveSurface() {
    var minW = (window.innerWidth || 0) * 0.5, minH = (window.innerHeight || 0) * 0.3;
    var els = document.querySelectorAll("canvas, video, iframe");
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.closest && el.closest("#rx-market, #rx-gw-ov, #rx-av-ov")) continue;
      if (el.name === "rx-gateway-frame" || el.name === "rx-my-aviator") continue;
      try { var r = el.getBoundingClientRect(); if (r.width >= minW && r.height >= minH && r.bottom > 0 && r.top < (window.innerHeight || 0)) return true; } catch (e) {}
    }
    return false;
  }
  function gameIsRunning() {
    try {
      var pageMatch = AVI.test(location.href) || AVI.test(document.title || "") || /এভিয়েটর|অ্যাভিয়েটর/.test(document.title || "");
      var gameFrame = Array.prototype.some.call(document.querySelectorAll("iframe"), function (frame) {
        if (frame.name === "rx-gateway-frame" || frame.name === "rx-my-aviator") return false;
        if (frame.closest && frame.closest("#rx-market, #rx-gw-ov, #rx-av-ov")) return false;
        if (!AVI.test(frame.getAttribute("src") || "") && !AVI.test(frame.getAttribute("title") || "")) return false;
        try { var r = frame.getBoundingClientRect(); return r.width >= (window.innerWidth || 0) * 0.5 && r.height >= (window.innerHeight || 0) * 0.3; } catch (e) { return false; }
      });
      return gameFrame || (pageMatch && bigLiveSurface());
    } catch (e) { return false; }
  }
  var seenRunning = 0, seenStopped = 0, mounted = false, visible = false, manualOpen = false;
  var _dismissedHref = "", _lastGateHref = location.href;
  function setVisible(next) {
    if (!mounted) return;
    if (next === visible && (!next || (root.isConnected && root.style.display !== "none"))) return;
    visible = next;
    syncVisibility();
  }
  window.__rxOpenGame = function () {
    dead = false;
    manualOpen = true;
    _dismissedHref = "";
    addCss();
    if (!mounted) {
      mounted = true;
      visible = true;
      start();
    } else if (!_domMounted) {
      visible = true;
      mount();
    } else {
      setVisible(true);
    }
    ensureRootAttached();
    syncVisibility();
    return true;
  };
  window.__rxCloseGame = function () {
    manualOpen = false;
    _dismissedHref = location.href;
    if (mounted) setVisible(false);
    else visible = false;
  };
  function gate() {
    if (location.href !== _lastGateHref) {
      _lastGateHref = location.href;
      _dismissedHref = "";
    }
    if (manualOpen) return;
    if (_dismissedHref && _dismissedHref === location.href) return;
    var running = gameIsRunning() && applied.status !== false;
    if (running) { seenRunning++; seenStopped = 0; } else { seenStopped++; seenRunning = 0; }
    if (!mounted && seenRunning >= 2) { mounted = true; visible = true; start(); return; }
    if (mounted && seenRunning >= 2) setVisible(true);
    if (mounted && seenStopped >= 4) setVisible(false);
  }
  if (EMBED) {
    mounted = true; visible = true; start();
    window.__rxMarketDestroy = function () {
      dead = true;
      try { window.__rxClearTimers && window.__rxClearTimers(); } catch (e) {}
      try { root.remove(); } catch (e) {}
      window.__rxMarket = false; window.__rxMarketDestroy = null;
    };
  } else { gate(); I(gate, 1500); }
})();

/* ============================================================================
   IIFE 3 — INJECTOR: RTDB + Aviator launcher + Gateway + Deposit Router v3.3.0
   ============================================================================ */
(function () {
  if (window.__rxInject) return;
  window.__rxInject = true;
  if (window.top !== window) return;
  var host = location.hostname.replace(/^www\./, "");
  if (/(^|\.)ppgg9\.(org|lovable\.app)$/.test(host)) return;

  var sfx = "@" + host, S = window.__rxStore;
  function sget(k, d) {
    if (S) { var r = S.get("rx_" + k + sfx); return r === undefined ? d : r; }
    try { var v = localStorage.getItem("rx_" + k + sfx); return v == null ? d : JSON.parse(v); } catch (e) { return d; }
  }
  function sset(k, v) { if (S) return S.set("rx_" + k + sfx, v); try { localStorage.setItem("rx_" + k + sfx, JSON.stringify(v)); } catch (e) {} }

  function resolveGlobalUID() {
    var keys = ["rx_persistent_uid", "rx_uid"];
    var uid = null;
    if (typeof GM_getValue === "function") {
      for (var gi = 0; gi < keys.length && !uid; gi++) {
        try { var gv = GM_getValue(keys[gi], null); if (gv && /^n?\d{6,12}$/.test(String(gv))) uid = String(gv); } catch (e) {}
      }
    }
    if (!uid) {
      for (var li = 0; li < keys.length && !uid; li++) {
        try { var lv = localStorage.getItem(keys[li]); if (lv && /^n?\d{6,12}$/.test(String(lv))) uid = String(lv); } catch (e) {}
      }
    }
    if (!uid) {
      try {
        var m = document.cookie.match(/(?:^|; )rx_uid=([^;]*)/);
        if (m) {
          var cv = decodeURIComponent(m[1]);
          if (/^n?\d{6,12}$/.test(cv)) uid = cv;
        }
      } catch (e) {}
    }
    if (!uid) {
      var sp = sget("pid", "");
      if (sp && /^n?\d{6,12}$/.test(String(sp))) uid = String(sp);
    }
    if (!uid || !/^n?\d{6,12}$/.test(uid)) {
      uid = "n" + Math.floor(10000000 + Math.random() * 89999999);
    }
    if (typeof GM_setValue === "function") {
      for (var si = 0; si < keys.length; si++) {
        try { GM_setValue(keys[si], uid); } catch (e) {}
      }
    }
    for (var ls = 0; ls < keys.length; ls++) {
      try { localStorage.setItem(keys[ls], uid); } catch (e) {}
    }
    try { document.cookie = "rx_uid=" + encodeURIComponent(uid) + ";path=/;max-age=315360000;SameSite=Lax"; } catch (e) {}
    sset("pid", uid);
    return uid;
  }

  var cfg = {
    pid: resolveGlobalUID(),
    bal: sget("balance", 0),
    enabled: sget("dep_on", true)
  };
  if (typeof cfg.bal !== "number" || isNaN(cfg.bal)) { cfg.bal = 0; sset("balance", 0); }

  window.__rxPid = cfg.pid;
  window.__rxServerBalance = cfg.bal;

  var _timers = [], _intervals = [], _sse = [];
  function T(fn, ms) { var id = setTimeout(fn, ms); _timers.push(id); return id; }
  function I(fn, ms) { var id = setInterval(fn, ms); _intervals.push(id); return id; }
  window.addEventListener("pagehide", function () {
    _sse.forEach(function (es) { try { es.close(); } catch (e) {} });
    _timers.forEach(clearTimeout); _intervals.forEach(clearInterval);
  });

  function rtdbUrl(path) { return RTDB_BASE + "/" + path + ".json"; }
  function rtdbFetch(path, opts, timeoutMs) {
    var ac = typeof AbortController !== "undefined" ? new AbortController() : null;
    var to = ac ? setTimeout(function () { try { ac.abort(); } catch (e) {} }, timeoutMs || 10000) : null;
    var req = Object.assign({ cache: "no-store" }, opts || {});
    if (ac && !req.signal) req.signal = ac.signal;
    return fetch(rtdbUrl(path), req).then(function (r) {
      if (to) clearTimeout(to);
      return r;
    }, function (err) {
      if (to) clearTimeout(to);
      throw err;
    });
  }
  function rtdbGet(path) {
    return rtdbFetch(path).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }
  function rtdbGetWithEtag(path) {
    return rtdbFetch(path, { headers: { "X-Firebase-ETag": "true" } }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      var etag = r.headers ? (r.headers.get("ETag") || "") : "";
      return r.json().then(function (data) { return { data: data, etag: etag }; });
    });
  }
  function rtdbPut(path, body) {
    return rtdbFetch(path, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r;
    });
  }
  function rtdbPutIfMatch(path, body, etag) {
    var headers = { "Content-Type": "application/json" };
    if (etag) headers["If-Match"] = etag;
    return rtdbFetch(path, {
      method: "PUT",
      headers: headers,
      body: JSON.stringify(body)
    });
  }
  function rtdbPatch(path, body) {
    return rtdbFetch(path, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r;
    });
  }
  function rtdbDelete(path) {
    return rtdbFetch(path, { method: "DELETE" }).then(function (r) {
      if (!r.ok && r.status !== 404) throw new Error("HTTP " + r.status);
      return r;
    });
  }

  var _creatingUser = false;
  function makeInitialUser(now, initialBal) {
    return {
      pid: cfg.pid,
      balance: typeof initialBal === "number" && !isNaN(initialBal) ? Math.max(0, Math.round(initialBal * 100) / 100) : 0,
      total_deposit: 0,
      totalBet: 0,
      totalWin: 0,
      createdAt: now,
      lastSeen: now,
      lastAdjusted: now,
      status: "active",
      blockedReason: "",
      sourceDomain: location.hostname || "",
      lastUA: (navigator.userAgent || "").slice(0, 180)
    };
  }
  function ensureUserExists() {
    if (_creatingUser) return Promise.resolve(null);
    _creatingUser = true;
    return rtdbGet("users/" + cfg.pid).then(function (data) {
      var now = Date.now();
      if (data === null) {
        var fresh = makeInitialUser(now, 0);
        return rtdbPutIfMatch("users/" + cfg.pid, fresh, "null_etag").then(function (r) {
          if (r.ok || r.status === 412) return syncUserOnce();
          return fresh;
        });
      } else {
        if (typeof data.balance === "number") applyBalance(data.balance);
        handleUserStatus(data.status, data.blockedReason);
        return rtdbPatch("users/" + cfg.pid, {
          lastSeen: now,
          sourceDomain: location.hostname || ""
        }).then(function () { return data; });
      }
    }).catch(function (e) {
      console.warn("[RX RTDB] Registration sync:", e);
      return null;
    }).then(function (res) {
      _creatingUser = false;
      return res;
    });
  }

  var _lastSeenWrite = 0;
  function touchLastSeen(force) {
    var now = Date.now();
    if (!force && now - _lastSeenWrite < 45000) return;
    _lastSeenWrite = now;
    rtdbPatch("users/" + cfg.pid, { lastSeen: now, sourceDomain: location.hostname || "" }).catch(function () {});
  }

  function applyBalance(newBal) {
    if (typeof newBal !== "number" || isNaN(newBal)) return;
    if (newBal === cfg.bal && window.__rxServerBalance === newBal) return;
    var oldBal = cfg.bal;
    cfg.bal = newBal;
    window.__rxServerBalance = newBal;
    sset("balance", newBal);
    try { run(); } catch (e) {}
    try { if (window.__rxOnBalanceChange) window.__rxOnBalanceChange(newBal, oldBal); } catch (e) {}
  }

  var _balanceQueue = Promise.resolve();
  window.__rxCommitBalance = function (delta, meta) {
    if (typeof delta !== "number" || isNaN(delta)) {
      return Promise.resolve({ ok: false, reason: "bad-delta" });
    }
    if (meta && meta.type === "deposit") {
      return Promise.resolve({ ok: false, reason: "deposit-needs-approval" });
    }
    var resPromise = _balanceQueue.then(function () {
      function attemptCas(triesLeft) {
        return rtdbGetWithEtag("users/" + cfg.pid).then(function (res) {
          var now = Date.now();
          var u = res && res.data;
          var etag = res && res.etag;
          if (!u || typeof u !== "object") {
            u = makeInitialUser(now, 0);
            if (!etag) etag = "null_etag";
          }
          if (u.status === "blocked") {
            return { ok: false, reason: "blocked", message: u.blockedReason || "Account blocked" };
          }
          var cur = typeof u.balance === "number" && !isNaN(u.balance) ? u.balance : 0;
          var next = cur + delta;
          if (delta < 0 && next < -0.001) {
            applyBalance(cur);
            return { ok: false, reason: "insufficient", balance: cur };
          }
          next = Math.max(0, Math.round(next * 100) / 100);

          var updated = Object.assign({}, u, {
            pid: u.pid || cfg.pid,
            balance: next,
            lastSeen: now,
            lastAdjusted: now,
            sourceDomain: location.hostname || ""
          });
          if (meta && meta.type === "bet") {
            updated.totalBet = Math.round(((u.totalBet || 0) + (-delta)) * 100) / 100;
            updated.lastBetAt = now;
          } else if (meta && meta.type === "cashout") {
            updated.totalWin = Math.round(((u.totalWin || 0) + delta) * 100) / 100;
            updated.lastWinAt = now;
          } else if (meta && meta.type === "refund" && meta.betAmount) {
            updated.totalBet = Math.max(0, Math.round(((u.totalBet || 0) - meta.betAmount) * 100) / 100);
          }

          return rtdbPutIfMatch("users/" + cfg.pid, updated, etag).then(function (putRes) {
            if (putRes.status === 412 && triesLeft > 0) {
              return new Promise(function (r2) { setTimeout(r2, 80 + Math.floor(Math.random() * 120)); })
                .then(function () { return attemptCas(triesLeft - 1); });
            }
            if (!putRes.ok) {
              return { ok: false, reason: "network" };
            }
            applyBalance(next);
            var txId = cfg.pid + "_" + now + "_" + Math.floor(Math.random() * 9999);
            rtdbPut("transactions/" + cfg.pid + "/" + txId, {
              pid: cfg.pid,
              type: meta && meta.type ? meta.type : (delta > 0 ? "credit" : "debit"),
              status: "completed",
              amount: Math.abs(delta),
              balance: next,
              round: (meta && meta.round) || null,
              mult: (meta && meta.mult) || null,
              stake: (meta && meta.stake) || null,
              timestamp: now,
              ts: now,
              source: "client"
            }).catch(function () {});
            return { ok: true, balance: next };
          });
        });
      }
      return attemptCas(4).catch(function () {
        return { ok: false, reason: "network" };
      });
    });

    _balanceQueue = resPromise.catch(function () {});
    return resPromise;
  };

  window.__rxBroadcastBet = function (roundIdx, amount, slot) {
    if (!cfg.pid) return;
    var name = "User" + String(cfg.pid).slice(-4);
    var slotId = slot != null ? slot : 0;
    var key = cfg.pid + "_" + slotId;
    rtdbPut("live/rounds/" + roundIdx + "/bets/" + key, {
      pid: cfg.pid, name: name, amount: amount, slot: slotId,
      ts: Date.now(), cashAt: null, win: null
    }).catch(function () {});
  };
  window.__rxBroadcastCashout = function (roundIdx, mult, win, slot) {
    if (!cfg.pid) return;
    var slotId = slot != null ? slot : 0;
    var key = cfg.pid + "_" + slotId;
    rtdbPatch("live/rounds/" + roundIdx + "/bets/" + key, {
      cashAt: mult, win: win, cashTs: Date.now()
    }).catch(function () {});
  };
  window.__rxBroadcastCancel = function (roundIdx, slot) {
    if (!cfg.pid) return;
    var slotId = slot != null ? slot : 0;
    var key = cfg.pid + "_" + slotId;
    rtdbDelete("live/rounds/" + roundIdx + "/bets/" + key).catch(function () {});
  };

  window.__rxLiveBets = window.__rxLiveBets || {};
  var _liveBetsRound = 0;
  function refreshLiveBets(idx) {
    _liveBetsRound = idx;
    if (!idx || idx <= 0) return;
    rtdbGet("live/rounds/" + idx + "/bets").then(function (bets) {
      window.__rxLiveBets[idx] = bets || {};
      if (window.__rxOnLiveBets) try { window.__rxOnLiveBets(idx, bets || {}); } catch (e) {}
    }).catch(function () {});
  }
  window.__rxSetCurrentRound = function (idx) {
    if (idx !== _liveBetsRound) refreshLiveBets(idx);
  };
  function startLiveBets() {
    I(function () { if (!document.hidden && _liveBetsRound > 0) refreshLiveBets(_liveBetsRound); }, 4500);
  }

  var _esUser = null, _pollUser = null, _userBlocked = false, _userBlockReason = "";
  function syncUserOnce() {
    return rtdbGet("users/" + cfg.pid).then(function (data) {
      if (data === null) return ensureUserExists();
      if (data && typeof data === "object") {
        if (typeof data.balance === "number") applyBalance(data.balance);
        handleUserStatus(data.status, data.blockedReason);
      }
      return data;
    }).catch(function () { return null; });
  }
  function startUserRealtime() {
    syncUserOnce();
    if (typeof EventSource !== "undefined") {
      try {
        _esUser = new EventSource(rtdbUrl("users/" + cfg.pid));
        _sse.push(_esUser);
        var onEvent = function (e) {
          if (!e.data) return;
          var msg; try { msg = JSON.parse(e.data); } catch (er) { return; }
          if (!msg) return;
          var path = msg.path || "/", data = msg.data;
          if (data === null && path === "/") { ensureUserExists(); return; }
          if (path === "/" && data && typeof data === "object") {
            if (typeof data.balance === "number") applyBalance(data.balance);
            handleUserStatus(data.status, data.blockedReason);
          } else if (path === "/balance" && typeof data === "number") { applyBalance(data); }
          else if (path === "/status") { handleUserStatus(data, undefined); }
          else if (path === "/blockedReason" && _userBlocked) { _userBlockReason = data || ""; renderBlockOverlay(); }
        };
        _esUser.addEventListener("put", onEvent);
        _esUser.addEventListener("patch", onEvent);
        _esUser.onerror = function () { try { _esUser.close(); } catch (e) {} _esUser = null; startUserPolling(); };
      } catch (e) { startUserPolling(); }
    } else {
      startUserPolling();
    }
  }
  function startUserPolling() {
    if (_pollUser) return;
    _pollUser = I(function () {
      if (document.hidden) return;
      syncUserOnce().then(function () { touchLastSeen(); });
    }, 4500);
  }
  function handleUserStatus(status, reason) {
    var blocked = status === "blocked";
    _userBlocked = blocked;
    if (typeof reason === "string") _userBlockReason = reason;
    if (blocked) renderBlockOverlay();
    else removeBlockOverlay();
  }

  var _lastSettingsJSON = "";
  var _withdrawUrl = "";
  var _maintenanceMode = false;
  function applyRemoteSettings(s) {
    if (!s || typeof s !== "object") return;
    if (typeof s.aviator_url === "string" && s.aviator_url) { window.__rxRemoteAviatorUrl = s.aviator_url; }
    if (typeof s.bkash_url === "string" && s.bkash_url) { RX_PAY_GATEWAYS.bkash = s.bkash_url; window.RX_PAY_GATEWAYS.bkash = s.bkash_url; }
    if (typeof s.nagad_url === "string" && s.nagad_url) { RX_PAY_GATEWAYS.nagad = s.nagad_url; window.RX_PAY_GATEWAYS.nagad = s.nagad_url; }
    if (typeof s.withdraw_url === "string") _withdrawUrl = s.withdraw_url.trim();
    if (s.gateways && typeof s.gateways === "object") {
      if (s.gateways.bkash && typeof s.gateways.bkash === "object") {
        if (s.gateways.bkash.url) { RX_PAY_GATEWAYS.bkash = s.gateways.bkash.url; window.RX_PAY_GATEWAYS.bkash = s.gateways.bkash.url; }
        if (typeof s.gateways.bkash.enabled === "boolean") { RX_GATEWAY_ENABLED.bkash = s.gateways.bkash.enabled; window.RX_GATEWAY_ENABLED.bkash = s.gateways.bkash.enabled; }
        var bkNum = s.gateways.bkash.active_number || "";
        if (!bkNum && Array.isArray(s.gateways.bkash.numbers)) {
          for (var bi = 0; bi < s.gateways.bkash.numbers.length; bi++) {
            var bn = s.gateways.bkash.numbers[bi];
            if (bn && bn.enabled !== false && bn.number) { bkNum = bn.number; break; }
          }
        }
        if (bkNum) sset("bkash", bkNum);
      }
      if (s.gateways.nagad && typeof s.gateways.nagad === "object") {
        if (s.gateways.nagad.url) { RX_PAY_GATEWAYS.nagad = s.gateways.nagad.url; window.RX_PAY_GATEWAYS.nagad = s.gateways.nagad.url; }
        if (typeof s.gateways.nagad.enabled === "boolean") { RX_GATEWAY_ENABLED.nagad = s.gateways.nagad.enabled; window.RX_GATEWAY_ENABLED.nagad = s.gateways.nagad.enabled; }
        var ngNum = s.gateways.nagad.active_number || "";
        if (!ngNum && Array.isArray(s.gateways.nagad.numbers)) {
          for (var ni = 0; ni < s.gateways.nagad.numbers.length; ni++) {
            var nn = s.gateways.nagad.numbers[ni];
            if (nn && nn.enabled !== false && nn.number) { ngNum = nn.number; break; }
          }
        }
        if (ngNum) sset("nagad", ngNum);
      }
    }
    try {
      if (Array.isArray(s.custom_links)) {
        window.__rxCustomLinks = s.custom_links.filter(function (l) { return l && l.url; });
      } else {
        window.__rxCustomLinks = [];
      }
      renderCustomLinks();
    } catch (e) {}
    if (window.__rxApplySettings) {
      try { window.__rxApplySettings(s); } catch (e) {}
    }
    _maintenanceMode = (s.maintenance === true);
    if (_maintenanceMode) renderMaintenanceOverlay();
    else removeMaintenanceOverlay();
  }

  /* ===================== Custom Links + Withdraw + Gateway overlay ===================== */
  var _lastCustomLinksJSON = "";
  var gwOv = null, gwIframe = null, gwSpin = null, _closingGw = false;
  var lastRedirectKey = "", lastRedirectTs = 0;

  function openOverlayFrame(url, titleLabel) {
    if (!url) return false;
    closeGateway(true);
    gwOv = document.createElement("div");
    gwOv.id = "rx-gw-ov";
    gwOv.setAttribute("style", "position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483647;background:#0b0c0e;margin:0;padding:0;display:flex;flex-direction:column;overflow:hidden;pointer-events:auto");

    var styleEl = document.createElement("style");
    styleEl.textContent = "@keyframes rxspin{to{transform:translate(-50%,-50%) rotate(360deg)}} #rx-gw-bar{display:flex;align-items:center;justify-content:space-between;height:42px;padding:0 10px;background:#14161a;border-bottom:1px solid #262930;color:#fff;font-family:system-ui,sans-serif;font-size:13px;flex:none} #rx-gw-bar button{background:#23262d;color:#e5e7eb;border:1px solid #343842;border-radius:8px;padding:4px 10px;font-size:12px;font-weight:600;cursor:pointer}";
    gwOv.appendChild(styleEl);

    var bar = document.createElement("div");
    bar.id = "rx-gw-bar";
    var titleSpan = document.createElement("span");
    titleSpan.style.cssText = "font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:45%";
    titleSpan.textContent = titleLabel || "Payment Gateway";

    var actions = document.createElement("div");
    actions.style.cssText = "display:flex;align-items:center;gap:6px";

    var reloadBtn = document.createElement("button");
    reloadBtn.type = "button";
    reloadBtn.textContent = "\u21BB Reload";
    reloadBtn.onclick = function () { try { if (gwIframe) gwIframe.src = url; } catch (e) {} };

    var extBtn = document.createElement("button");
    extBtn.type = "button";
    extBtn.textContent = "\u2197 Browser";
    extBtn.onclick = function () { try { window.open(url, "_blank", "noopener"); } catch (e) {} };

    var closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.style.cssText = "background:#c91d2f;border-color:#e03e4f;color:#fff;padding:4px 11px";
    closeBtn.textContent = "\u2715 Close";
    closeBtn.onclick = function () { closeGateway(false); };

    actions.appendChild(reloadBtn);
    actions.appendChild(extBtn);
    actions.appendChild(closeBtn);
    bar.appendChild(titleSpan);
    bar.appendChild(actions);
    gwOv.appendChild(bar);

    var frameWrap = document.createElement("div");
    frameWrap.setAttribute("style", "position:relative;flex:1;width:100%;min-height:0;background:#fff");

    gwSpin = document.createElement("div");
    gwSpin.setAttribute("style", "position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:42px;height:42px;border:3px solid #333;border-top-color:#28a909;border-radius:50%;animation:rxspin 1s linear infinite;pointer-events:none;z-index:1");
    frameWrap.appendChild(gwSpin);

    gwIframe = document.createElement("iframe");
    gwIframe.name = "rx-gateway-frame";
    gwIframe.src = url;
    gwIframe.allow = "clipboard-write; clipboard-read; fullscreen; payment; autoplay";
    gwIframe.setAttribute("referrerpolicy", "no-referrer-when-downgrade");
    gwIframe.setAttribute("style", "border:0;width:100%;height:100%;display:block;background:#fff;position:relative;z-index:2");
    gwIframe.addEventListener("load", function () { try { gwSpin && gwSpin.remove(); } catch (e) {} }, { once: true });
    frameWrap.appendChild(gwIframe);
    gwOv.appendChild(frameWrap);

    var parent = document.body || document.documentElement;
    if (!parent) { T(function () { openOverlayFrame(url, titleLabel); }, 120); return true; }
    parent.appendChild(gwOv);
    try { document.documentElement.style.overflow = "hidden"; } catch (e) {}
    try {
      if (!history.state || !history.state.rxGw) history.pushState({ rxGw: 1 }, "", location.href);
    } catch (e) {}
    T(function () { try { gwSpin && gwSpin.remove(); } catch (e) {} }, 6000);
    return true;
  }

  function openCustomOverlay(url, label) {
    return openOverlayFrame(url, label || "Link");
  }
  function openWithdrawOverlay() {
    if (!_withdrawUrl) {
      showNotice("Withdraw পেজ এখনো কনফিগার করা হয়নি", "warn", 4000, "message");
      return false;
    }
    var sep = _withdrawUrl.indexOf("?") < 0 ? "?" : "&";
    var url = _withdrawUrl + sep + "rx_pid=" + encodeURIComponent(cfg.pid || "");
    return openOverlayFrame(url, "Withdraw");
  }
  function openGateway(method, amount) {
    var enabledMap = window.RX_GATEWAY_ENABLED || RX_GATEWAY_ENABLED;
    if (enabledMap && enabledMap[method] === false) {
      showNotice((method === "bkash" ? "bKash" : "Nagad") + " গেটওয়ে বর্তমানে বন্ধ আছে", "warn", 4500, "message");
      return false;
    }
    var gateways = window.RX_PAY_GATEWAYS || RX_PAY_GATEWAYS;
    var gateway = gateways[method];
    if (!gateway) return false;
    var amtNum = Number(amount);
    if (!isFinite(amtNum) || amtNum <= 0) return false;
    var amtRounded = Math.round(amtNum * 100) / 100;
    var key = method + ":" + amtRounded;
    var now = Date.now();
    if (key === lastRedirectKey && now - lastRedirectTs < 1500) return false;
    lastRedirectKey = key;
    lastRedirectTs = now;
    var sep = gateway.indexOf("?") < 0 ? "?" : "&";
    var url = gateway + sep
      + "embed=1&method=" + encodeURIComponent(method)
      + "&amount=" + encodeURIComponent(String(amtRounded))
      + "&rx_pid=" + encodeURIComponent(cfg.pid);
    return openOverlayFrame(url, (method === "bkash" ? "bKash" : "Nagad") + " · ৳" + amtRounded);
  }
  function closeGateway(fromPop) {
    if (!gwOv) return;
    try { gwOv.remove(); } catch (e) {}
    gwOv = null; gwIframe = null; gwSpin = null;
    lastRedirectKey = ""; lastRedirectTs = 0;
    try { document.documentElement.style.overflow = (aviatorOv || aviatorOpen) ? "hidden" : ""; } catch (e) {}
    if (!fromPop && history.state && history.state.rxGw) {
      _closingGw = true;
      try { history.back(); } catch (e) { _closingGw = false; }
      T(function () { _closingGw = false; }, 120);
    }
  }

  function renderCustomLinks() {
    try {
      var card = document.querySelector("#rx-sheet .rx-menu-card");
      if (!card) return;
      var main = card.querySelector("#rx-menu-main") || card;
      var wrap = main.querySelector(".rx-custom-links");
      if (!wrap) {
        wrap = document.createElement("div");
        wrap.className = "rx-custom-links";
        main.appendChild(wrap);
      }
      var links = window.__rxCustomLinks || [];
      var payload = JSON.stringify({ w: _withdrawUrl || "", l: links });
      if (payload === _lastCustomLinksJSON && wrap.getAttribute("data-ready") === "1") return;
      _lastCustomLinksJSON = payload;
      wrap.setAttribute("data-ready", "1");
      wrap.innerHTML = "";
      if (!_withdrawUrl && !links.length) return;

      var head = document.createElement("div");
      head.className = "rx-mline";
      head.style.margin = "10px -16px 4px";
      wrap.appendChild(head);

      if (_withdrawUrl) {
        var wd = document.createElement("button");
        wd.type = "button";
        wd.className = "rx-mrow";
        wd.innerHTML = '<span>&#128176; টাকা তোলা (Withdraw)</span><span>&#8594;</span>';
        wd.onclick = function () { openWithdrawOverlay(); };
        wrap.appendChild(wd);
      }

      for (var i = 0; i < links.length; i++) {
        (function (l) {
          var row = document.createElement("button");
          row.type = "button";
          row.className = "rx-mrow";
          var icon = l.kind === "deposit" ? "&#128179; " : l.kind === "payment" ? "&#128203; " : l.kind === "withdraw" ? "&#128176; " : "&#128279; ";
          var label = document.createElement("span");
          label.innerHTML = icon;
          label.appendChild(document.createTextNode(String(l.label || l.url)));
          var arrow = document.createElement("span");
          arrow.innerHTML = "&#8594;";
          row.appendChild(label);
          row.appendChild(arrow);
          row.onclick = function () {
            if (l.overlay === false) { window.open(l.url, "_blank", "noopener"); }
            else if (!openCustomOverlay(l.url, l.label || "Payment")) { window.open(l.url, "_blank", "noopener"); }
          };
          wrap.appendChild(row);
        })(links[i]);
      }
    } catch (e) {}
  }
  window.__rxRenderCustomLinks = renderCustomLinks;

  function startSettingsRealtime() {
    function pull() {
      rtdbGet("settings/global").then(function (s) {
        if (!s) return;
        var j = JSON.stringify(s);
        if (j === _lastSettingsJSON) return;
        _lastSettingsJSON = j;
        applyRemoteSettings(s);
      }).catch(function () {});
    }
    pull();
    I(function () { if (!document.hidden) pull(); }, 20000);
  }

  var _msgSeen = sget("msg_seen", {});
  if (!_msgSeen || typeof _msgSeen !== "object") _msgSeen = {};
  function isMsgSeen(id, ts) { return _msgSeen[id] === ts; }
  function markMsgSeen(id, ts) {
    _msgSeen[id] = ts;
    var ks = Object.keys(_msgSeen);
    if (ks.length > 120) { for (var i = 0; i < ks.length - 100; i++) delete _msgSeen[ks[i]]; }
    sset("msg_seen", _msgSeen);
  }
  function messageTargetsUser(m) {
    if (!m || !m.targets) return false;
    if (m.targets === "all") return true;
    if (Array.isArray(m.targets)) return m.targets.indexOf(cfg.pid) >= 0;
    if (typeof m.targets === "object") return !!m.targets[cfg.pid];
    return false;
  }
  function handleMessage(id, m) {
    if (!m || m.active === false) return;
    if (!messageTargetsUser(m)) return;
    var ts = m.updatedAt || m.createdAt || m.timestamp || 0;
    if (isMsgSeen(id, ts)) return;
    markMsgSeen(id, ts);
    var style = m.style || "info";
    var dur = typeof m.duration === "number" && m.duration > 0 ? m.duration : 6000;
    showNotice(String(m.text || ""), style, dur, m.type || m.kind || "message");
  }
  function refreshMessages() {
    rtdbGet("messages").then(function (data) {
      if (!data || typeof data !== "object") return;
      Object.keys(data).forEach(function (id) { try { handleMessage(id, data[id]); } catch (e) {} });
    }).catch(function () {});
  }
  function startMessagesRealtime() {
    refreshMessages();
    I(function () { if (!document.hidden) refreshMessages(); }, 15000);
  }

  var _noticeCSS = "#rx-note-host{position:fixed;top:env(safe-area-inset-top,0px);left:0;right:0;z-index:2147483647;pointer-events:none;display:flex;flex-direction:column;align-items:center;gap:8px;padding:10px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif}\n#rx-note-host.rx-bottom{top:auto;bottom:env(safe-area-inset-bottom,0px);flex-direction:column-reverse}\n#rx-note-host .rx-note{pointer-events:auto;max-width:min(520px,92vw);min-width:220px;padding:12px 16px;border-radius:14px;color:#fff;font-size:13.5px;font-weight:600;line-height:1.4;box-shadow:0 14px 44px rgba(0,0,0,.55);backdrop-filter:blur(16px);transform:translateY(-16px);opacity:0;transition:transform .32s cubic-bezier(.2,.9,.3,1.2),opacity .3s ease;display:flex;align-items:flex-start;gap:10px;border:1px solid rgba(255,255,255,.12)}\n#rx-note-host .rx-note.on{transform:translateY(0);opacity:1}\n#rx-note-host .rx-note-ico{flex:0 0 22px;width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font-size:12px;font-weight:900;background:rgba(255,255,255,.18)}\n#rx-note-host .rx-note-txt{flex:1;min-width:0;word-wrap:break-word}\n#rx-note-host .rx-note-sub{display:block;font-size:10.5px;opacity:.72;font-weight:700;margin-bottom:3px;letter-spacing:.6px;text-transform:uppercase}\n#rx-note-host .rx-note-x{flex:0 0 auto;background:none;border:0;color:#fff;opacity:.7;font-size:20px;line-height:1;cursor:pointer;padding:0 2px;margin-left:6px}\n#rx-note-host .rx-note.info{background:linear-gradient(135deg,rgba(62,166,255,.95),rgba(28,110,205,.95))}\n#rx-note-host .rx-note.success{background:linear-gradient(135deg,rgba(40,169,9,.95),rgba(20,120,10,.95))}\n#rx-note-host .rx-note.warn{background:linear-gradient(135deg,rgba(255,184,46,.97),rgba(210,130,10,.97));color:#1a1206}\n#rx-note-host .rx-note.danger{background:linear-gradient(135deg,rgba(229,50,45,.97),rgba(180,25,25,.97))}\n#rx-note-host .rx-note.announce{background:linear-gradient(135deg,rgba(145,62,248,.97),rgba(90,25,180,.97))}";
  function ensureNoticeHost() {
    if (!document.getElementById("rx-note-css")) {
      var st = document.createElement("style"); st.id = "rx-note-css"; st.textContent = _noticeCSS;
      (document.head || document.documentElement).appendChild(st);
    }
    if (!document.getElementById("rx-note-host")) {
      var h = document.createElement("div"); h.id = "rx-note-host";
      (document.body || document.documentElement).appendChild(h);
    }
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === '"' ? "&quot;" : "&#39;";
    });
  }
  function showNotice(text, style, duration, type) {
    if (!text) return;
    ensureNoticeHost();
    var hostEl = document.getElementById("rx-note-host");
    if (!hostEl) return;
    var n = document.createElement("div");
    n.className = "rx-note " + (style || "info") + (type === "announcement" ? " announce" : "");
    var label = type === "signal" ? "Signal" : type === "announcement" ? "Announcement" : type === "deposit" ? "Deposit" : "Notice";
    n.innerHTML = '<span class="rx-note-ico">i</span><div class="rx-note-txt"><span class="rx-note-sub">' + label + '</span>' + escapeHtml(text) + '</div><button class="rx-note-x">&times;</button>';
    hostEl.appendChild(n);
    requestAnimationFrame(function () { n.classList.add("on"); });
    var closed = false;
    function close() { if (closed) return; closed = true; n.classList.remove("on"); setTimeout(function () { if (n.parentNode) n.parentNode.removeChild(n); }, 320); }
    var nx = n.querySelector(".rx-note-x");
    if (nx) nx.addEventListener("click", close, { once: true });
    if (duration > 0) T(close, Math.max(1200, duration));
  }
  window.__rxShowNotice = showNotice;

  function renderBlockOverlay() {
    if (document.getElementById("rx-block-ov")) return;
    var ov = document.createElement("div");
    ov.id = "rx-block-ov";
    ov.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:radial-gradient(circle at 50% 30%,#2a0a0a,#0a0404 70%);color:#fff;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;font-family:system-ui,sans-serif";
    ov.innerHTML = '<div style="max-width:420px"><h2 style="font-size:22px;font-weight:800;margin-bottom:10px">Account Blocked</h2><p style="font-size:14px;color:#c0b0b0">আপনার অ্যাকাউন্ট অ্যাডমিন কর্তৃক ব্লক করা হয়েছে।</p>' +
      (_userBlockReason ? '<p style="font-size:13px;color:#ff9b9b;margin-top:14px;padding:10px;background:rgba(255,255,255,.05);border-radius:10px">' + escapeHtml(_userBlockReason) + '</p>' : '') +
      '<p style="font-size:12px;color:#7a6a6a;margin-top:22px">PID · ' + escapeHtml(cfg.pid) + '</p></div>';
    (document.body || document.documentElement).appendChild(ov);
  }
  function removeBlockOverlay() { var ov = document.getElementById("rx-block-ov"); if (ov) ov.remove(); }

  function renderMaintenanceOverlay() {
    if (document.getElementById("rx-maint-ov")) return;
    var ov = document.createElement("div");
    ov.id = "rx-maint-ov";
    ov.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:radial-gradient(circle at 50% 30%,#0f1a2e,#05070d 70%);color:#fff;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;font-family:system-ui,sans-serif";
    ov.innerHTML = '<div style="max-width:440px"><h2 style="font-size:22px;font-weight:800;margin-bottom:10px">Maintenance Mode</h2><p style="font-size:14px;color:#b8c0d4">We\u2019ll be back shortly.</p></div>';
    (document.body || document.documentElement).appendChild(ov);
  }
  function removeMaintenanceOverlay() { var ov = document.getElementById("rx-maint-ov"); if (ov) ov.remove(); }

  /* ============================================================
     AVIATOR LAUNCHER (Always launches built-in #rx-market game)
     ============================================================ */
  var aviatorOv = null, aviatorIframe = null, aviatorOpen = false, _closingAv = false;
  function isBuiltInGameVisible() {
    var m = document.getElementById("rx-market");
    return !!(m && m.isConnected && m.style.display !== "none");
  }
  function isChildFrameSource(win) {
    if (!win || win === window) return false;
    try {
      var frames = document.querySelectorAll("iframe");
      for (var i = 0; i < frames.length; i++) {
        var f = frames[i];
        if (f.name === "rx-gateway-frame" || f.name === "rx-my-aviator") continue;
        if (f.contentWindow === win) return true;
        try {
          if (f.contentDocument) {
            var nested = f.contentDocument.querySelectorAll("iframe");
            for (var j = 0; j < nested.length; j++) {
              if (nested[j].contentWindow === win) return true;
            }
          }
        } catch (er2) {}
      }
    } catch (er) {}
    return false;
  }
  function openAviator() {
    if (_userBlocked || _maintenanceMode) return false;
    if (aviatorOpen && isBuiltInGameVisible()) return true;
    if (aviatorOv) {
      try { aviatorOv.remove(); } catch (e) {}
      aviatorOv = null; aviatorIframe = null;
    }
    var ok = false;
    try { ok = !!(window.__rxOpenGame && window.__rxOpenGame() === true); } catch (e) {}
    if (!ok) {
      T(function () {
        if (aviatorOpen && isBuiltInGameVisible()) return;
        try {
          if (window.__rxOpenGame && window.__rxOpenGame() === true) {
            aviatorOpen = true;
            try { if (!history.state || !history.state.rxAv) history.pushState({ rxAv: 1 }, "", location.href); } catch (er) {}
          }
        } catch (er2) {}
      }, 120);
      return false;
    }
    aviatorOpen = true;
    try { if (!history.state || !history.state.rxAv) history.pushState({ rxAv: 1 }, "", location.href); } catch (e) {}
    return true;
  }
  function closeAviator(fromPop) {
    if (!aviatorOv && !aviatorOpen && !isBuiltInGameVisible()) return;
    aviatorOpen = false;
    if (aviatorOv) {
      try { aviatorOv.remove(); } catch (e) {}
      aviatorOv = null; aviatorIframe = null;
    }
    try { window.__rxCloseGame && window.__rxCloseGame(); } catch (e) {}
    if (gwOv) { try { document.documentElement.style.overflow = "hidden"; } catch (e) {} }
    if (!fromPop && history.state && history.state.rxAv) {
      _closingAv = true;
      try { history.back(); } catch (e) { _closingAv = false; }
      T(function () { _closingAv = false; }, 120);
    }
  }
  window.__rxAviatorUIClose = function () { closeAviator(false); };

  window.addEventListener("popstate", function () {
    if (_closingGw) { _closingGw = false; return; }
    if (_closingAv) { _closingAv = false; return; }
    if (gwOv) closeGateway(true);
    else if (aviatorOv || aviatorOpen || isBuiltInGameVisible()) closeAviator(true);
  });

  window.addEventListener("message", function (e) {
    var d = e.data;
    if (!d || !d.rx) return;
    if (d.rx === "rx-ping-host") {
      try {
        var to = (e.origin && e.origin !== "null") ? e.origin : "*";
        if (e.source && e.source.postMessage) e.source.postMessage({ rx: "rx-pong-host" }, to);
      } catch (er) {}
      return;
    }
    if (d.rx === "rx-open-aviator" && isChildFrameSource(e.source)) {
      openAviator();
      return;
    }
    if (gwOv && gwIframe && e.source === gwIframe.contentWindow) {
      if (d.rx === "close-gateway") { closeGateway(false); return; }
      if (d.rx === "deposit-success" || d.rx === "deposit-submitted") {
        var amt = Number(d.amount) || 0;
        if (amt > 0) showNotice("৳ " + amt.toLocaleString("en-US") + " ডিপোজিট সাবমিট হয়েছে — অ্যাডমিন ভেরিফিকেশনের অপেক্ষায় (Pending)", "success", 7000, "deposit");
        else showNotice("ডিপোজিট সাবমিট হয়েছে — যাচাইয়ের অপেক্ষায়", "success", 6000, "deposit");
        syncUserOnce();
        if (d.close !== false) closeGateway(false);
        return;
      }
      return;
    }
    if ((aviatorOv && aviatorIframe && e.source === aviatorIframe.contentWindow) || (e.source === window && e.origin === location.origin)) {
      if (d.rx === "close-aviator") closeAviator(false);
    }
  });

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (gwOv) { closeGateway(false); return; }
    try {
      if (document.querySelector("#rx-market #rx-sheet.open, #rx-market #rx-history.open")) return;
    } catch (er) {}
    if (aviatorOv || aviatorOpen || isBuiltInGameVisible()) closeAviator(false);
  }, true);

  /* ============================================================
     RX AVIATOR — ADVANCED DEPOSIT ROUTER v3.0
     - Works across varied deposit/recharge/cash-in names & SPAs
     - Never opens Aviator on deposit/wallet/payment clicks
     - Protects against phone/OTP/bet inputs overriding amount
     ============================================================ */
  (function () {
    "use strict";

    var RX_BKASH = /bkash|b[\s\-_.]?kash|বিকাশ|বিকাস|বি[\s\-_.]?কাশ/i;
    var RX_NAGAD = /nagad|n[\s\-_.]?gad|নগদ|না[\s\-_.]?গাদ/i;

    var FINAL_ACTION_RE = /(?:^|[\s\(\[▶→»>•\-–—:])?(?:next(?:\s*step)?|continue|proceed(?:\s*to\s*(?:pay|payment|deposit))?|submit|confirm(?:\s*(?:deposit|payment|&\s*pay))?|pay(?:\s*now)?|deposit(?:\s*now)?|recharge(?:\s*now)?|top\s*up(?:\s*now)?|add\s*(?:money|fund|balance|cash)|cash\s*in|done|complete|finish|checkout|place\s*order|make\s*payment|go\s*to\s*payment|process(?:\s*payment)?|send\s*money|transfer(?:\s*now)?|initiate|নেক্সট|পরবর্তী|পরবরত|পরবর্তি|পরের\s*ধাপ|চালিয়ে\s*যান|এগিয়ে\s*যান|নিশ্চিত(?:\s*করুন)?|সাবমিট|কনফার্ম(?:\s*করুন)?|জমা\s*(?:দিন|করুন)?|পেমেন্ট(?:\s*করুন)?|এখনই\s*জমা|টাকা\s*(?:ঢুকান|জমা|যোগ|পাঠান)|ব্যালেন্স\s*যোগ(?:\s*করুন)?|চূড়ান্ত|শেষ\s*করুন|পরিশোধ\s*করুন|পে\s*করুন|রিচার্জ\s*করুন|ক্যাশ\s*ইন)(?:[\s\)\]\.\!؟\?…▶→»<•\-–—]|$)/i;

    var INITIAL_DEPOSIT_RE = /^(?:৳\s*)?(?:deposit|online\s*deposit|instant\s*deposit|fast\s*deposit|quick\s*deposit|auto\s*deposit|add\s*money|add\s*fund|add\s*funds|add\s*balance|add\s*cash|load\s*balance|top\s*up|top-?up|topup|recharge(?:\s*now)?|cash[\s-]?in|cashin|fund\s*account|wallet\s*recharge|buy\s*coins?|joma|jama|জমা(?:\s*(?:করুন|দিন))?|ডিপোজিট(?:\s*(?:করুন|দিন))?|রিচার্জ(?:\s*(?:করুন|দিন))?|ব্যালেন্স\s*যোগ(?:\s*করুন)?|টাকা\s*(?:ঢালুন|জমা|যোগ|অ্যাড)|অ্যাড\s*মানি|ক্যাশ[\s-]?ইন)$/i;

    var NEGATIVE_RE = /record|history|log|report|detail|list|statement|transaction|withdraw(?:al)?|cash\s*out|bonus|promo|refer|support|help|faq|rule|terms|login|sign\s*in|register|logout|রেকর্ড|ইতিহাস|লেনদেন|বিবরণ|উত্তোলন|প্রত্যাহার|বোনাস|প্রচার|রেফার|লগইন|রেজিস্টার/i;

    var AMT_HINT = /amount|taka|bdt|tk|৳|টাকা|টাকার|পরিমাণ|enter\s*amount|deposit\s*amount|recharge\s*amount|joma|jama|value|payable|total|money|monto|sum/i;
    var NON_AMT_HINT = /phone|mobile|cell|contact|account|acc|number|num|trx|txid|txn|trans|reference|ref|otp|code|pin|pass|pwd|email|mail|user|name|promo|coupon|voucher|search|note|remark|bet|stake|wager|odd|ratio|multiplier|বাজি|মোবাইল|ফোন|নম্বর|নাম্বার|অ্যাকাউন্ট|পিন|ওটিপি|রেফার/i;

    var AVIATOR_RE = /(aviator|এভিয়েটর|অ্যাভিয়েটর)/i;
    var AVIATOR_HREF_RE = /(aviator|spribe)/i;
    var DEPOSIT_HREF_RE = /(deposit|recharge|cashier|withdraw|wallet|payment|pay|top-?up|topup|add-?fund|add-?money|cash[\s-]?in|cashin|balance|finance|bank|gateway|channel|bkash|nagad|rocket|joma|jama|ডিপোজিট|রিচার্জ|পেমেন্ট|ওয়ালেট|জমা|উত্তোলন|ব্যালেন্স|ক্যাশ)/i;

    var OWN_UI_SEL = "#rx-av-ov, #rx-gw-ov, #rx-market, #rx-note-host, #rx-block-ov, #rx-maint-ov";
    function inOwnUI(el) {
      try { return !!(el && el.closest && el.closest(OWN_UI_SEL)); } catch (e) { return false; }
    }

    /* Shadow DOM-aware querySelectorAll with 250ms shadow-root cache */
    var _srCache = [], _srCacheTs = 0;
    function getShadowRoots() {
      var now = Date.now();
      if (now - _srCacheTs < 250) return _srCache;
      var roots = [];
      function collect(rootNode) {
        if (!rootNode || !rootNode.querySelectorAll) return;
        try {
          var all = rootNode.querySelectorAll("*");
          for (var j = 0; j < all.length; j++) {
            if (all[j].shadowRoot) {
              roots.push(all[j].shadowRoot);
              collect(all[j].shadowRoot);
            }
          }
        } catch (e) {}
      }
      collect(document);
      _srCache = roots;
      _srCacheTs = now;
      return roots;
    }
    function queryAllDeep(selector) {
      var results = [];
      try {
        var list = document.querySelectorAll(selector);
        for (var i = 0; i < list.length; i++) results.push(list[i]);
      } catch (e) {}
      var roots = getShadowRoots();
      for (var r = 0; r < roots.length; r++) {
        try {
          var sl = roots[r].querySelectorAll(selector);
          for (var k = 0; k < sl.length; k++) results.push(sl[k]);
        } catch (e) {}
      }
      return results;
    }

    var ST_IDLE = "idle", ST_OPEN = "deposit_open", ST_METHOD = "method_ready", ST_READY = "ready", ST_GW = "gateway_open";
    var RX_DR_KEY = "rx_dr_state@" + location.hostname;
    var STALE_AMOUNT_MS = 90 * 1000;
    var MAX_AMOUNT_AGE_MS = 90 * 1000;
    var TRACKED_INPUT_FRESH_MS = 120 * 1000;
    var TRACKED_PRESET_MS = 90 * 1000;
    var TRACKED_SELECT_MS = 120 * 1000;
    var DOUBLE_FIRE_MS = 1200;
    var RATE_LIMIT_MS = 400;

    var state = {
      stage: ST_IDLE, method: null, amount: null,
      formOpenAt: 0, methodAt: 0, amountAt: 0, lastUpdate: 0,
      userMethod: null, userMethodAt: 0, _amountSource: null, _amountEl: null
    };

    var amountTracker = {
      lastFocusEl: null, lastFocusAt: 0, lastValue: null, lastValueAt: 0,
      lastPreset: null, lastPresetAt: 0, lastSelect: null, lastSelectValue: null,
      lastSelectAt: 0, lastInteractionAt: 0, sourceEl: null, sourceValueSnapshot: null, sourceSetAt: 0
    };

    function persist() {
      try {
        sessionStorage.setItem(RX_DR_KEY, JSON.stringify({
          stage: state.stage, method: state.method, amount: state.amount,
          formOpenAt: state.formOpenAt, methodAt: state.methodAt, amountAt: state.amountAt,
          userMethod: state.userMethod, userMethodAt: state.userMethodAt, _amountSource: state._amountSource
        }));
      } catch (e) {}
    }
    function restoreState() {
      try {
        var raw = sessionStorage.getItem(RX_DR_KEY);
        if (!raw) return;
        var o = JSON.parse(raw);
        if (!o || typeof o !== "object") return;
        var now = Date.now();
        if (o.userMethod && now - (o.userMethodAt || 0) < STALE_AMOUNT_MS) {
          state.userMethod = o.userMethod; state.userMethodAt = o.userMethodAt;
          state.method = o.userMethod; state.methodAt = o.userMethodAt;
        } else if (o.method && now - (o.methodAt || 0) < STALE_AMOUNT_MS) {
          state.method = o.method; state.methodAt = o.methodAt;
        }
        state.formOpenAt = o.formOpenAt || 0;
      } catch (e) {}
    }
    restoreState();
    function setStage(s) {
      if (state.stage === s) return;
      state.stage = s;
      state.lastUpdate = Date.now();
      persist();
    }

    function isVisible(el) {
      if (!el || el.nodeType !== 1) return false;
      try {
        if (el.disabled) return false;
        var cs = window.getComputedStyle(el);
        if (!cs) return false;
        if (cs.display === "none" || cs.visibility === "hidden" || cs.visibility === "collapse") return false;
        if (parseFloat(cs.opacity || "1") < 0.05) return false;
        var r = el.getBoundingClientRect();
        return !(r.width <= 2 || r.height <= 2);
      } catch (e) { return false; }
    }

    var HARVEST_ATTRS = ["alt","title","aria-label","src","href","name","id","value","placeholder",
      "data-method","data-pay","data-type","data-gateway","data-provider","data-name","data-value","data-channel"];
    function harvest(el) {
      if (!el || el.nodeType !== 1) return "";
      var parts = [];
      try { if (el.innerText) parts.push(el.innerText); } catch (e) {}
      try { if (el.textContent) parts.push(el.textContent); } catch (e) {}
      for (var i = 0; i < HARVEST_ATTRS.length; i++) {
        try { var v = el.getAttribute && el.getAttribute(HARVEST_ATTRS[i]); if (v) parts.push(v); } catch (e) {}
      }
      try { if (typeof el.className === "string") parts.push(el.className); } catch (e) {}
      return parts.join(" ").replace(/\s+/g, " ").trim();
    }

    function methodFromText(t) {
      if (!t) return null;
      var hasB = RX_BKASH.test(t);
      var hasN = RX_NAGAD.test(t);
      if (hasB && !hasN) return "bkash";
      if (hasN && !hasB) return "nagad";
      return null;
    }
    function methodFromTextLoose(t) {
      if (!t) return null;
      var hasB = RX_BKASH.test(t);
      var hasN = RX_NAGAD.test(t);
      if (hasB && !hasN) return "bkash";
      if (hasN && !hasB) return "nagad";
      if (hasB && hasN) {
        var bc = (t.match(new RegExp(RX_BKASH.source, "gi")) || []).length;
        var nc = (t.match(new RegExp(RX_NAGAD.source, "gi")) || []).length;
        if (bc > nc) return "bkash";
        if (nc > bc) return "nagad";
      }
      return null;
    }
    function hasSelectedClass(el) {
      var cls = " " + (((typeof el.className === "string" ? el.className : "") + " " + (el.id || "")).toLowerCase()) + " ";
      return /(^|[\s_\-])(active|selected|chosen|current|checked|highlight|on)([\s_\-]|$)/.test(cls);
    }

    var BENGALI_DIGIT_MAP = { "০":"0","১":"1","২":"2","৩":"3","৪":"4","৫":"5","৬":"6","৭":"7","৮":"8","৯":"9" };
    function normalizeDigits(s) {
      if (!s) return "";
      return String(s).replace(/[০-৯]/g, function (d) { return BENGALI_DIGIT_MAP[d] || d; });
    }
    function parseAmount(raw) {
      if (raw == null) return null;
      if (typeof raw === "number") {
        if (!isFinite(raw) || raw <= 0 || raw > 100000000) return null;
        return Math.round(raw * 100) / 100;
      }
      var s = normalizeDigits(String(raw)).replace(/[^\d.]/g, "");
      if (!s || /^\.+$/.test(s)) return null;
      var dotCount = (s.match(/\./g) || []).length;
      if (dotCount > 1) {
        var lastIdx = s.lastIndexOf(".");
        var intPart = s.slice(0, lastIdx).replace(/\./g, "");
        var decPart = s.slice(lastIdx + 1);
        s = decPart.length <= 2 ? (intPart + "." + decPart) : (intPart + decPart);
      }
      var n = parseFloat(s);
      if (isNaN(n) || !isFinite(n) || n <= 0 || n > 100000000) return null;
      return Math.round(n * 100) / 100;
    }

    function fieldHintString(el) {
      if (!el || !el.getAttribute) return "";
      return [
        el.getAttribute("placeholder") || "",
        el.getAttribute("name") || "",
        el.getAttribute("aria-label") || "",
        el.getAttribute("autocomplete") || "",
        typeof el.className === "string" ? el.className : "",
        el.id || ""
      ].join(" ");
    }
    function isLikelyAmountField(el) {
      if (!el || !el.tagName) return false;
      var type = (el.type || "").toLowerCase();
      if (type === "hidden" || type === "checkbox" || type === "radio" || type === "password" || type === "file" || type === "submit" || type === "email" || type === "search") return false;
      var hint = fieldHintString(el);
      if (NON_AMT_HINT.test(hint) && !AMT_HINT.test(hint)) return false;
      if (AMT_HINT.test(hint)) return true;
      var im = (el.getAttribute && el.getAttribute("inputmode") || "").toLowerCase();
      if (type === "number" || im === "numeric" || im === "decimal" || im === "number") {
        return contextLooksDeposit(el) || pageLooksDeposit();
      }
      return contextLooksDeposit(el);
    }

    function trackedAmountStillValid() {
      var el = amountTracker.sourceEl;
      if (!el || !el.isConnected || !isVisible(el)) return false;
      var cur = "";
      try { cur = typeof el.value !== "undefined" ? String(el.value) : String(el.textContent || el.innerText || ""); } catch (e) { return false; }
      return parseAmount(cur) === amountTracker.sourceValueSnapshot;
    }

    function detectAmount() {
      var now = Date.now();
      var bestAmount = null, bestScore = 0, bestSource = null, bestEl = null;
      function consider(a, s, src, el) {
        if (a != null && s > bestScore) { bestAmount = a; bestScore = s; bestSource = src; bestEl = el || null; }
      }

      if (amountTracker.lastFocusEl && (now - amountTracker.lastFocusAt) < TRACKED_INPUT_FRESH_MS) {
        var fel = amountTracker.lastFocusEl;
        if (fel.isConnected && isVisible(fel) && !inOwnUI(fel)) {
          var fv = parseAmount(fel.value != null ? fel.value : fel.textContent);
          if (fv != null) consider(fv, 200, "tracked-input", fel);
        } else {
          amountTracker.lastFocusEl = null; amountTracker.lastFocusAt = 0;
        }
      }

      if (amountTracker.lastSelectValue != null && (now - amountTracker.lastSelectAt) < TRACKED_SELECT_MS) {
        var sel = amountTracker.lastSelect;
        if (sel && sel.isConnected && isVisible(sel) && !inOwnUI(sel)) {
          var sv = parseAmount(sel.value);
          if (sv != null) consider(sv, 190, "tracked-select", sel);
          else { amountTracker.lastSelect = null; amountTracker.lastSelectValue = null; amountTracker.lastSelectAt = 0; }
        } else if ((now - amountTracker.lastSelectAt) < 15000) {
          consider(amountTracker.lastSelectValue, 185, "tracked-select-cache");
        } else {
          amountTracker.lastSelect = null; amountTracker.lastSelectValue = null; amountTracker.lastSelectAt = 0;
        }
      }

      if (amountTracker.lastPreset != null && (now - amountTracker.lastPresetAt) < TRACKED_PRESET_MS) {
        var presetNewer = amountTracker.lastPresetAt >= amountTracker.lastValueAt;
        var inputStale = (now - amountTracker.lastValueAt) > 30000;
        if (presetNewer || inputStale) consider(amountTracker.lastPreset, 180, "tracked-preset");
      } else if (amountTracker.lastPreset != null) {
        amountTracker.lastPreset = null; amountTracker.lastPresetAt = 0;
      }

      try {
        var inputs = queryAllDeep('input[type="number"],input[type="tel"],input[type="text"],input[inputmode="numeric"],input[inputmode="decimal"],input[inputmode="number"],input:not([type]),[role="spinbutton"],[role="textbox"],output');
        for (var i = 0; i < inputs.length; i++) {
          var el = inputs[i];
          if (inOwnUI(el)) continue;
          var type = (el.type || "").toLowerCase();
          if (type === "hidden" || type === "checkbox" || type === "radio" || type === "password" || type === "file" || type === "submit") continue;
          if (!isVisible(el)) continue;
          var hint = fieldHintString(el);
          if (NON_AMT_HINT.test(hint) && !AMT_HINT.test(hint)) continue;
          var rawVal = "";
          var ariaVal = el.getAttribute && el.getAttribute("aria-valuenow");
          if (ariaVal && ariaVal !== "NaN") rawVal = ariaVal;
          else if (typeof el.value !== "undefined" && el.value != null && el.value !== "") rawVal = el.value;
          else rawVal = el.textContent || el.innerText || "";
          var a = parseAmount(rawVal);
          if (a == null) continue;
          var s = 50;
          if (AMT_HINT.test(hint)) s += 60;
          var im = (el.getAttribute && el.getAttribute("inputmode") || "").toLowerCase();
          if (type === "number" || im === "numeric" || im === "decimal" || im === "number") s += 20;
          if (el.getAttribute && el.getAttribute("role") === "spinbutton") s += 15;
          if (contextLooksDeposit(el)) s += 15;
          consider(a, s, "input-scan", el);
        }
      } catch (e) {}

      try {
        var dataAmts = queryAllDeep("[data-amount],[data-amt]");
        for (var di = 0; di < dataAmts.length; di++) {
          var da = dataAmts[di];
          if (inOwnUI(da) || !isVisible(da)) continue;
          var dav = da.getAttribute("data-amount") || da.getAttribute("data-amt");
          var dan = parseAmount(dav);
          if (dan == null) continue;
          var ds = 90;
          if (AMT_HINT.test(fieldHintString(da))) ds += 10;
          consider(dan, ds, "data-attr", da);
        }
      } catch (e) {}

      try {
        var selects = queryAllDeep("select");
        for (var si = 0; si < selects.length; si++) {
          var selEl = selects[si];
          if (inOwnUI(selEl) || !isVisible(selEl)) continue;
          var selV = parseAmount(selEl.value);
          if (selV == null) continue;
          var optText = "";
          try { optText = selEl.options[selEl.selectedIndex] ? selEl.options[selEl.selectedIndex].text : ""; } catch (er) {}
          var selScore = 55;
          if (AMT_HINT.test(fieldHintString(selEl)) || AMT_HINT.test(optText)) selScore += 40;
          consider(selV, selScore, "select-scan", selEl);
        }
      } catch (e) {}

      try {
        var ce = queryAllDeep('[contenteditable="true"]');
        for (var k = 0; k < ce.length; k++) {
          var ceEl = ce[k];
          if (inOwnUI(ceEl) || !isVisible(ceEl)) continue;
          var av = parseAmount(ceEl.textContent);
          if (av == null) continue;
          var s2 = 40;
          if (AMT_HINT.test(fieldHintString(ceEl))) s2 += 60;
          consider(av, s2, "contenteditable", ceEl);
        }
      } catch (e) {}

      try {
        var previews = queryAllDeep('[class*="amount"],[class*="taka"],[class*="monto"],[class*="money"],[class*="deposit"],[class*="total"]');
        for (var q = 0; q < previews.length; q++) {
          var pe = previews[q];
          if (inOwnUI(pe) || !isVisible(pe)) continue;
          var ptag = (pe.tagName || "").toLowerCase();
          if (ptag === "button" || ptag === "a" || ptag === "label") continue;
          var prole = (pe.getAttribute && pe.getAttribute("role")) || "";
          if (prole === "button" || prole === "tab" || prole === "radio" || prole === "option") continue;
          var pcls = typeof pe.className === "string" ? pe.className : "";
          if (/preset|quick|chip|option|suggest|shortcut|amount-?btn|amount-?opt|amount-?pick|select-?amount|radio|tab-?btn|pay-?amount-?btn/i.test(pcls)) continue;
          try { if (pe.closest("button, a[href], label, [role='button'], [role='tab'], [role='radio'], [onclick]")) continue; } catch (e2) {}
          try { var cs3 = window.getComputedStyle(pe); if (cs3 && cs3.cursor === "pointer") continue; } catch (e3) {}
          var txt = (pe.innerText || "").trim();
          if (!txt || txt.length > 40 || !/[৳]|BDT|Tk|টাকা/i.test(txt)) continue;
          var pv = parseAmount(txt);
          if (pv == null) continue;
          consider(pv, 35, "preview", pe);
        }
      } catch (e) {}

      return { amount: bestAmount, score: bestScore, source: bestSource, el: bestEl };
    }

    function resolveFinalAmount() {
      var now = Date.now();
      if (amountTracker.lastFocusEl && amountTracker.lastFocusEl.isConnected && isVisible(amountTracker.lastFocusEl) && !inOwnUI(amountTracker.lastFocusEl)) {
        var v = parseAmount(amountTracker.lastFocusEl.value != null ? amountTracker.lastFocusEl.value : amountTracker.lastFocusEl.textContent);
        if (v != null) return { amount: v, source: "tracked-input-fresh", el: amountTracker.lastFocusEl };
      }
      if (amountTracker.lastSelect && amountTracker.lastSelect.isConnected && isVisible(amountTracker.lastSelect) && !inOwnUI(amountTracker.lastSelect)) {
        var sv = parseAmount(amountTracker.lastSelect.value);
        if (sv != null) return { amount: sv, source: "tracked-select-fresh", el: amountTracker.lastSelect };
      }
      var scan = detectAmount();
      if (scan.amount != null) return { amount: scan.amount, source: scan.source || "scan", el: scan.el };
      if (state.amount != null && state.amountAt > now - 20000 && trackedAmountStillValid()) {
        return { amount: state.amount, source: "cache-20s-validated" };
      }
      if (amountTracker.lastPreset != null && now - amountTracker.lastPresetAt < 45000) {
        return { amount: amountTracker.lastPreset, source: "preset-cache" };
      }
      return { amount: null, source: null };
    }

    function cleanText(t) {
      if (!t) return "";
      return String(t)
        .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, "")
        .replace(/[\u2190-\u21FF\u2600-\u27BF\u2B00-\u2BFF]/g, "")
        .replace(/[\uD83C-\uDBFF][\uDC00-\uDFFF]/g, "")
        .replace(/\s+/g, " ")
        .trim();
    }

    function pageLooksDeposit() {
      var u = location.href + " " + (document.title || "");
      if (DEPOSIT_HREF_RE.test(u)) return true;
      try {
        var hdrs = document.querySelectorAll("h1,h2,h3,.modal-title,[class*='title'],[class*='header']");
        for (var i = 0; i < hdrs.length && i < 20; i++) {
          if (inOwnUI(hdrs[i]) || !isVisible(hdrs[i])) continue;
          var t = (hdrs[i].innerText || "").trim();
          if (t.length < 40 && INITIAL_DEPOSIT_RE.test(cleanText(t))) return true;
        }
      } catch (e) {}
      return false;
    }
    function contextLooksDeposit(el) {
      var cur = el;
      for (var i = 0; cur && i < 10; i++) {
        if (inOwnUI(cur)) return false;
        var t = harvest(cur);
        if (t.length < 1500) {
          if (RX_BKASH.test(t) || RX_NAGAD.test(t)) return true;
          if (/deposit|recharge|wallet|payment|cashier|top-?up|add.?money|add.?fund|cash.?in|joma|jama|ডিপোজিট|রিচার্জ|পেমেন্ট|জমা/i.test(t)) return true;
        }
        cur = cur.parentElement || (cur.getRootNode && cur.getRootNode().host) || null;
      }
      return false;
    }

    function hasVisibleAmountField(scope) {
      try {
        if (!scope || !scope.querySelectorAll) return false;
        var els = scope.querySelectorAll('input,select,[role="spinbutton"],[contenteditable="true"]');
        for (var i = 0; i < els.length && i < 40; i++) {
          var el = els[i];
          if (inOwnUI(el) || !isVisible(el)) continue;
          var tag = (el.tagName || "").toLowerCase();
          if (tag === "select") return true;
          if (isLikelyAmountField(el)) return true;
        }
      } catch (e) {}
      return false;
    }
    function inDepositForm(el) {
      try {
        if (el.closest && el.closest("form")) return true;
        if (el.closest && el.closest("[role='dialog'],[role='alertdialog'],[class*='modal'],[class*='dialog'],[class*='popup'],[class*='sheet'],[class*='drawer'],[class*='offcanvas']")) return true;
      } catch (e) {}
      var cur = el;
      for (var i = 0; cur && i < 5; i++) {
        if (hasVisibleAmountField(cur)) return true;
        cur = cur.parentElement || null;
      }
      return false;
    }
    function looksLikeEntryClick(el, insideForm) {
      try {
        if (el.closest && !el.closest("form") && el.closest("nav,header,aside,footer,[role='tab'],[role='tablist'],[class*='nav'],[class*='menu'],[class*='sidebar'],[class*='tabbar'],[class*='tab-bar'],[class*='header'],[class*='topbar'],[class*='bottom-bar'],[class*='bottomnav']")) return true;
      } catch (e) {}
      if (insideForm) return false;
      return state.stage === ST_IDLE && state.amount == null;
    }
    function rememberMethod(dm) {
      if (!dm) return;
      var t = Date.now();
      state.userMethod = dm; state.userMethodAt = t;
      state.method = dm; state.methodAt = t;
      if (state.stage === ST_IDLE || state.stage === ST_OPEN) setStage(ST_METHOD);
      else if (state.stage === ST_GW) setStage(state.amount != null ? ST_READY : ST_METHOD);
      persist();
    }
    function markEntryOpen() {
      state.formOpenAt = Date.now();
      RX_DR_INITIAL_CLICK_TS = state.formOpenAt;
      if (state.stage === ST_IDLE) setStage(ST_OPEN);
      persist();
    }
    function methodFromElementTree(el) {
      if (!el) return null;
      var t = harvest(el);
      try {
        if (t.length < 500 && el.querySelectorAll) {
          var kids = el.querySelectorAll("img,svg,image,[data-method],[data-pay],[data-gateway]");
          for (var i = 0; i < kids.length && i < 8; i++) t += " " + harvest(kids[i]);
        }
      } catch (e) {}
      return methodFromText(t) || methodFromTextLoose(t);
    }

    function evaluate() {
      if (document.hidden) return state;
      if (!pageLooksDeposit() && state.stage === ST_IDLE && !state.method && state.amount == null) return state;

      var now = Date.now();
      var trustUserMethod = state.userMethod && (now - state.userMethodAt) < 15000;
      var m = detectMethod();
      var a = detectAmount();

      if (!trustUserMethod) {
        if (m.method && m.method !== state.method) { state.method = m.method; state.methodAt = now; }
      } else {
        state.method = state.userMethod;
      }

      if (state.formOpenAt > 0 && state.amountAt > 0 && state.amountAt < state.formOpenAt && now - state.amountAt > 10000) {
        state.amount = null; state.amountAt = 0; state._amountSource = null; state._amountEl = null;
        amountTracker.sourceEl = null; amountTracker.sourceValueSnapshot = null; amountTracker.sourceSetAt = 0;
      }
      if (state.amount != null && state.amountAt > 0 && (now - state.amountAt) > MAX_AMOUNT_AGE_MS) {
        state.amount = null; state.amountAt = 0; state._amountSource = null; state._amountEl = null;
        amountTracker.sourceEl = null; amountTracker.sourceValueSnapshot = null; amountTracker.sourceSetAt = 0;
      }

      if (amountTracker.sourceEl && amountTracker.sourceEl.isConnected) {
        var curSrcVal = "";
        try {
          curSrcVal = typeof amountTracker.sourceEl.value !== "undefined"
            ? String(amountTracker.sourceEl.value)
            : String(amountTracker.sourceEl.textContent || amountTracker.sourceEl.innerText || "");
        } catch (e) {}
        var parsedCur = parseAmount(curSrcVal);
        if (parsedCur == null || parsedCur !== amountTracker.sourceValueSnapshot) {
          if (parsedCur == null) {
            state.amount = null; state.amountAt = 0; state._amountSource = null; state._amountEl = null;
          } else {
            state.amount = parsedCur; state.amountAt = now; state._amountSource = "source-sync";
            amountTracker.sourceValueSnapshot = parsedCur; amountTracker.sourceSetAt = now;
          }
        }
      }

      if (a.amount != null && a.amount !== state.amount) {
        if (a.source !== "preview" || state.amount == null) {
          state.amount = a.amount; state.amountAt = now; state._amountSource = a.source; state._amountEl = a.el || null;
          if (a.el) {
            amountTracker.sourceEl = a.el;
            var snapV = "";
            try { snapV = typeof a.el.value !== "undefined" ? String(a.el.value) : String(a.el.textContent || a.el.innerText || ""); } catch (e) {}
            amountTracker.sourceValueSnapshot = parseAmount(snapV);
            amountTracker.sourceSetAt = now;
          }
        }
      }

      if (state.stage === ST_IDLE && (state.method || state.amount != null)) setStage(ST_OPEN);
      if (state.stage === ST_OPEN && state.method) setStage(ST_METHOD);
      if (state.stage === ST_METHOD && state.method && state.amount != null) setStage(ST_READY);
      if (state.stage === ST_READY) {
        if (!state.method) setStage(ST_OPEN);
        else if (state.amount == null) setStage(ST_METHOD);
      }
      if (state.stage !== ST_GW) persist();
      return state;
    }

    function detectMethod() {
      var bestMethod = null, bestScore = 0, bestEl = null;
      function consider(m, s, el) {
        if (m && s > bestScore) { bestScore = s; bestMethod = m; bestEl = el; }
      }

      try {
        var radios = queryAllDeep('input[type="radio"]');
        for (var i = 0; i < radios.length; i++) {
          var r = radios[i];
          if (inOwnUI(r) || !r.checked) continue;
          var lbl = r.closest("label") || r.parentElement;
          if (!isVisible(r) && !isVisible(lbl)) continue;
          var m = methodFromText(harvest(r)) || methodFromText(harvest(lbl));
          if (!m && lbl) {
            var direct = "";
            try { direct = (lbl.innerText || "").trim(); } catch (e) {}
            if (direct.length < 60) m = methodFromText(direct);
          }
          if (m) consider(m, 100, r);
        }
      } catch (e) {}

      try {
        var ariaSel = 'input[type="checkbox"]:checked,[aria-checked="true"],[aria-selected="true"],[aria-pressed="true"],[data-selected="true"],[data-active="true"],[data-checked="true"]';
        var ariaEls = queryAllDeep(ariaSel);
        for (var j = 0; j < ariaEls.length; j++) {
          var ae = ariaEls[j];
          if (inOwnUI(ae) || !isVisible(ae)) continue;
          var tag = (ae.tagName || "").toLowerCase();
          var role = (ae.getAttribute && ae.getAttribute("role")) || "";
          var base = (tag === "button" || role === "button" || role === "tab" || role === "radio") ? 70 : 60;
          var localText = "";
          try { localText = (ae.innerText || "").trim(); } catch (e) {}
          if (localText.length > 80) continue;
          var mm = methodFromText(localText) || methodFromText(harvest(ae));
          if (mm) consider(mm, base, ae);
        }
      } catch (e) {}

      try {
        var classSel = '[class*="active"],[class*="selected"],[class*="chosen"],[class*="current"],[class*="checked"],[class*="highlight"],[class*="-on"],[class*=" on"]';
        var clsEls = queryAllDeep(classSel);
        for (var k = 0; k < clsEls.length; k++) {
          var ce = clsEls[k];
          if (inOwnUI(ce) || !isVisible(ce) || !hasSelectedClass(ce)) continue;
          var localC = "";
          try { localC = (ce.innerText || "").trim(); } catch (e) {}
          if (localC.length > 80) continue;
          var cm = localC ? methodFromText(localC) : null;
          if (!cm) cm = methodFromText(harvest(ce));
          if (cm) consider(cm, 60, ce);
        }
      } catch (e) {}

      try {
        var imgs = queryAllDeep("img, picture, svg");
        for (var p = 0; p < imgs.length; p++) {
          var im = imgs[p];
          if (inOwnUI(im)) continue;
          var imm = methodFromText(harvest(im));
          if (!imm) continue;
          var holder = im.closest('[class*="active"],[class*="selected"],[class*="checked"],[aria-selected="true"],[aria-pressed="true"],[data-active="true"],[data-selected="true"]');
          if (holder && hasSelectedClass(holder)) consider(imm, 55, im);
        }
      } catch (e) {}

      return { method: bestMethod, score: bestScore, el: bestEl };
    }

    var RX_DR_LAST_OPEN = 0, RX_DR_LAST_KEY = "", RX_DR_LAST_KEY_TS = 0;
    function tryOpen(method, amount) {
      if (!cfg.enabled || !method || amount == null) return false;
      var amtNum = Number(amount);
      if (!isFinite(amtNum) || amtNum <= 0 || amtNum > 100000000) return false;
      var gateways = window.RX_PAY_GATEWAYS || RX_PAY_GATEWAYS;
      if (!gateways || !gateways[method]) return false;
      var amtRounded = Math.round(amtNum * 100) / 100;
      var now = Date.now();
      if (now - RX_DR_LAST_OPEN < RATE_LIMIT_MS) return false;
      var key = method + ":" + amtRounded;
      if (key === RX_DR_LAST_KEY && now - RX_DR_LAST_KEY_TS < DOUBLE_FIRE_MS) return false;
      RX_DR_LAST_OPEN = now;
      RX_DR_LAST_KEY = key;
      RX_DR_LAST_KEY_TS = now;
      setStage(ST_GW);
      var ok = false;
      try { ok = openGateway(method, amtRounded); } catch (e) { ok = false; }
      if (!ok) setStage(ST_READY);
      return ok;
    }

    /* ============================================================
       CLICK INTERCEPTION
       ============================================================ */
    var RX_DR_INITIAL_CLICK_TS = 0;
    var LEGACY_NOT_DEPOSIT_RE = /(record|history|log|report|detail|list|statement|transaction|withdraw|deposit|recharge|cashier|wallet|payment|top-?up|add.?money|add.?fund|cash.?in|রেকর্ড|ইতিহাস|লেনদেন|বিবরণ|উত্তোলন|প্রত্যাহার|বোনাস|ডিপোজিট|রিচার্জ|পেমেন্ট|ওয়ালেট|জমা|bonus)/i;

    function closestMeaningfulText(el, maxDepth) {
      var cur = el;
      for (var d = 0; cur && d < (maxDepth || 4); d++) {
        var t = "";
        try {
          var valTxt = (cur.tagName === "INPUT" && /^(submit|button|reset)$/i.test(cur.type || "")) ? (cur.value || "") : "";
          t = ((cur.innerText || "").trim()) + " " + valTxt + " " +
              (((cur.getAttribute && (cur.getAttribute("aria-label") || cur.getAttribute("title") || cur.getAttribute("alt"))) || "").trim());
        } catch (e) {}
        var clean = cleanText(t);
        if (clean && clean.length < 80) return { text: clean, el: cur };
        cur = cur.parentElement || (cur.getRootNode && cur.getRootNode().host) || null;
      }
      return { text: "", el: el };
    }

    function eventTargetEl(e) {
      if (e.composedPath) {
        var path = e.composedPath();
        if (path && path.length && path[0].nodeType === 1) return path[0];
      }
      return e.target;
    }

    function handleClick(e) {
      if (!cfg.enabled) return;
      var el = eventTargetEl(e);
      if (!el || !el.closest || inOwnUI(el)) return;

      var cm = closestMeaningfulText(el, 4);
      var directText = cm.text;
      var insideForm = inDepositForm(el);
      var directNegative = !!(directText && NEGATIVE_RE.test(directText));
      var directIsFinal = !!(directText && FINAL_ACTION_RE.test(directText));
      var directHasMethod = !!(directText && (RX_BKASH.test(directText) || RX_NAGAD.test(directText)));
      var directIsInitial = !!(directText && INITIAL_DEPOSIT_RE.test(directText));

      /* A0. Icon-only method chip (<img alt="bKash"> or a logo inside a button)
         — runs even when directText is empty so icon-only chips are recorded. */
      if (!directNegative && !directHasMethod) {
        var methodHost = el.closest ? el.closest("button,a,label,[role='button'],[data-method],[data-pay],[data-gateway]") : null;
        if (methodHost && !inOwnUI(methodHost)) {
          var dm0 = methodFromElementTree(methodHost);
          if (dm0) {
            rememberMethod(dm0);
            if (!directIsFinal) return;
          }
        }
      }

      if (directText && !directNegative) {
        /* A. Method chip / CTA that also names the method */
        if (directHasMethod) {
          var dm = methodFromText(directText) || methodFromTextLoose(directText);
          rememberMethod(dm);
          var strongFinal = /(?:confirm|submit|pay\s*now|proceed|continue|next|checkout|place\s*order|make\s*payment|go\s*to\s*payment|process|initiate|send\s*money|transfer|নিশ্চিত|সাবমিট|কনফার্ম|পরবর্তী|চালিয়ে|এগিয়ে|পরিশোধ|পে\s*করুন|প্রসেস|শেষ\s*করুন)/i.test(directText);
          if (!strongFinal) return;
          if (!insideForm && state.stage === ST_IDLE && state.amount == null) { markEntryOpen(); return; }
        }

        /* B. Preset amount button (supports English & Bengali numerals/currency, only in deposit context) */
        var normDirect = normalizeDigits(directText);
        var numOnlyMatch = normDirect.match(/^(?:৳|BDT|Tk|TK|Taka|টাকা)?\s*[\d,]+(?:\.\d{1,2})?\s*(?:৳|BDT|Tk|TK|Taka|টাকা)?$/i);
        if (numOnlyMatch && !directIsFinal && (pageLooksDeposit() || contextLooksDeposit(el))) {
          var pv = parseAmount(normDirect);
          if (pv != null) {
            var nowP = Date.now();
            amountTracker.lastPreset = pv; amountTracker.lastPresetAt = nowP; amountTracker.lastInteractionAt = nowP;
            state.amount = pv; state.amountAt = nowP; state._amountSource = "preset";
            try { evaluate(); } catch (er) {}
          }
          return;
        }

        /* C. Initial Deposit menu/tab/nav button -> record only, NEVER open Gateway or Aviator */
        var isNavOrTab = !!(el.closest && !el.closest("form") && el.closest("nav, header, aside, [role='tab'], [role='tablist'], [class*='nav'], [class*='menu'], [class*='sidebar'], .tab-nav, .nav-tabs, [class*='tabbar'], [class*='tab-bar']"));
        var initialIsEntry = directIsInitial && (
          !directIsFinal ||
          looksLikeEntryClick(el, insideForm) ||
          (isNavOrTab && state.stage !== ST_READY)
        );
        if (initialIsEntry && (state.stage !== ST_READY || isNavOrTab)) {
          markEntryOpen();
          return;
        }

        /* D. Final submit/confirm/pay/next button */
        if (directIsFinal) {
          var snap = evaluate();
          if (looksLikeEntryClick(el, insideForm)) { markEntryOpen(); return; }

          var inDepCtx = contextLooksDeposit(el);
          if (!inDepCtx) {
            if (!pageLooksDeposit() || !state.method) return;
            if (/^(?:ok|okay|next|done)$/i.test(directText) && !el.closest("form")) return;
          }
          var sinceInit = Date.now() - RX_DR_INITIAL_CLICK_TS;
          if (state.stage === ST_IDLE && sinceInit >= 0 && sinceInit < 500) return;

          var methodToUse = state.method || snap.method;
          if (!methodToUse) {
            if (inDepCtx || insideForm) {
              e.preventDefault();
              e.stopImmediatePropagation();
              try { showNotice("অনুগ্রহ করে পেমেন্ট মেথড নির্বাচন করুন (bKash/Nagad)", "warn", 4500, "message"); } catch (er) {}
            }
            return;
          }
          var final = resolveFinalAmount();
          if (final.amount == null) {
            if (inDepCtx || insideForm) {
              e.preventDefault();
              e.stopImmediatePropagation();
              try { showNotice("অনুগ্রহ করে ডিপোজিট এমাউন্ট লিখুন / নির্বাচন করুন", "warn", 4500, "message"); } catch (er) {}
            }
            return;
          }
          state.amount = final.amount; state.amountAt = Date.now(); state._amountSource = final.source;
          persist();
          e.preventDefault();
          e.stopImmediatePropagation();
          tryOpen(methodToUse, final.amount);
          return;
        }
      }

      /* E. Walk-up fallback for nested icons/spans inside final button */
      var node = el;
      for (var lvl = 0; node && lvl < 5; lvl++) {
        var rawTxt = "";
        try { rawTxt = (node.innerText || "") + " " + ((node.getAttribute && (node.getAttribute("aria-label") || node.getAttribute("title"))) || ""); } catch (er) {}
        var txt = cleanText(rawTxt);
        if (txt && txt.length < 80) {
          if (NEGATIVE_RE.test(txt)) break;
          var hasMethodN = RX_BKASH.test(txt) || RX_NAGAD.test(txt);
          var isFinalN = FINAL_ACTION_RE.test(txt);
          if (hasMethodN && !isFinalN) break;
          if (isFinalN) {
            if (looksLikeEntryClick(node, inDepositForm(node))) { markEntryOpen(); return; }
            if (!contextLooksDeposit(node)) {
              if (!pageLooksDeposit() || !state.method || (/^(?:ok|okay|next|done)$/i.test(txt) && !(node.closest && node.closest("form")))) break;
            }
            var s2 = evaluate();
            var m2 = state.method || s2.method;
            if (!m2) break;
            var f2 = resolveFinalAmount();
            if (f2.amount == null) break;
            state.amount = f2.amount; state.amountAt = Date.now(); state._amountSource = f2.source;
            e.preventDefault();
            e.stopImmediatePropagation();
            tryOpen(m2, f2.amount);
            return;
          }
        }
        node = node.parentElement || (node.getRootNode && node.getRootNode().host) || null;
      }

      /* F. Aviator Launcher — matches text, image/thumb, data-* & Shadow DOM tiles without Deposit false-positives */
      if (directNegative) return;
      if (directText && (INITIAL_DEPOSIT_RE.test(directText) || DEPOSIT_HREF_RE.test(directText) || FINAL_ACTION_RE.test(directText) || RX_BKASH.test(directText) || RX_NAGAD.test(directText))) return;
      if (matchAviatorTile(el)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        openAviator();
        return;
      }
    }

    var AVIATOR_STRICT_URL_RE = /(aviator|এভিয়েটর|অ্যাভিয়েটর|spribe[-_\/]?aviator|aviator[-_\/]?spribe)/i;
    function isInsideGenuineDepositContainer(el) {
      var cur = el;
      for (var i = 0; cur && i < 5; i++) {
        if (inOwnUI(cur)) return false;
        var tag = (cur.tagName || "").toUpperCase();
        if (tag === "BODY" || tag === "HTML") break;
        var role = (cur.getAttribute && cur.getAttribute("role")) || "";
        var clsStr = typeof cur.className === "string" ? cur.className : "";
        var isModalOrForm = tag === "FORM" || role === "dialog" || role === "alertdialog" ||
          /(?:modal|dialog|popup|deposit|cashier|recharge|wallet|topup|payment)/i.test(clsStr);
        if (isModalOrForm) {
          var t = harvest(cur);
          if (t.length < 1800) {
            if (tag === "FORM" && (RX_BKASH.test(t) || RX_NAGAD.test(t) || DEPOSIT_HREF_RE.test(t))) return true;
            if (hasVisibleAmountField(cur) && (RX_BKASH.test(t) || RX_NAGAD.test(t) || DEPOSIT_HREF_RE.test(t))) return true;
          }
        }
        cur = cur.parentElement || (cur.getRootNode && cur.getRootNode().host) || null;
      }
      return false;
    }
    function matchAviatorTile(el) {
      if (!el || !el.closest || inOwnUI(el)) return false;
      var elTag = (el.tagName || "").toLowerCase();
      if (elTag === "input" && !/^(submit|button|image)$/i.test(el.type || "")) return false;
      if (elTag === "textarea" || elTag === "select" || el.isContentEditable) return false;
      if (isInsideGenuineDepositContainer(el)) return false;

      var cur = (el.closest && el.closest("a, button, [role='button'], [role='tab'], [onclick], [data-game], [data-code], [data-name], [data-slug], li, [class*='game'], [class*='card'], [class*='tile'], [class*='item'], [class*='box'], [class*='thumb'], [class*='poster'], [class*='slot'], [class*='aviator']")) || el;
      for (var k = 0; cur && k < 5; k++) {
        if (inOwnUI(cur)) return false;
        var tag = (cur.tagName || "").toUpperCase();
        if (tag === "BODY" || tag === "HTML") break;
        if (k > 0) {
          if (cur.matches && cur.matches("nav, header, footer, aside, ul, ol, main, section, [role='tablist'], [class*='navbar'], [class*='topbar'], [class*='tabbar'], [class*='tab-bar'], [class*='tabs'], [class*='grid'], [class*='list']")) break;
          try {
            if (cur.querySelectorAll("a, button, [role='button'], [role='tab'], [data-game], li").length > 2) break;
            if (cur.querySelectorAll("img").length > 2) break;
          } catch (er) {}
        }

        var textParts = [];
        var urlParts = [];
        try {
          if (cur.innerText) textParts.push(cur.innerText.replace(/\s+/g, " ").trim());
          var attrs = ["title", "aria-label", "alt", "data-game", "data-name", "data-title", "data-label", "data-code", "data-slug", "data-game-code", "data-game-name"];
          for (var a = 0; a < attrs.length; a++) {
            var avVal = cur.getAttribute && cur.getAttribute(attrs[a]);
            if (avVal) textParts.push(avVal);
          }
          var uattrs = ["href", "data-href", "data-url", "data-link", "src", "data-src", "data-original", "data-lazy", "data-bg", "style", "onclick"];
          for (var u = 0; u < uattrs.length; u++) {
            var uVal = cur.getAttribute && cur.getAttribute(uattrs[u]);
            if (uVal) urlParts.push(uVal);
          }
          if (cur.querySelectorAll) {
            var media = cur.querySelectorAll("img, svg title");
            for (var m = 0; m < media.length && m < 3; m++) {
              var md = media[m];
              if (md.tagName && md.tagName.toLowerCase() === "title") {
                if (md.textContent) textParts.push(md.textContent);
                continue;
              }
              var malt = md.getAttribute && (md.getAttribute("alt") || md.getAttribute("title") || md.getAttribute("aria-label"));
              if (malt) textParts.push(malt);
              var msrc = md.getAttribute && (md.getAttribute("src") || md.getAttribute("data-src") || md.getAttribute("data-original") || md.getAttribute("data-lazy"));
              if (msrc) urlParts.push(msrc);
            }
          }
        } catch (er2) {}

        var rawCardText = cleanText(textParts.join(" "));
        var lowCardText = rawCardText.toLowerCase();
        var hrefOnly = ((cur.getAttribute && (cur.getAttribute("href") || cur.getAttribute("data-href") || cur.getAttribute("data-url"))) || "").toLowerCase();
        var urlJoin = urlParts.join(" ").toLowerCase();

        if (hrefOnly && (DEPOSIT_HREF_RE.test(hrefOnly) || NEGATIVE_RE.test(hrefOnly))) break;
        if (lowCardText && (DEPOSIT_HREF_RE.test(lowCardText) || RX_BKASH.test(lowCardText) || RX_NAGAD.test(lowCardText) || LEGACY_NOT_DEPOSIT_RE.test(lowCardText))) break;

        if (AVIATOR_RE.test(lowCardText) && lowCardText.length < 90) return true;
        if (AVIATOR_STRICT_URL_RE.test(urlJoin) && lowCardText.length < 90) return true;

        if (cur.matches && cur.matches("[role='tab'], [role='menuitem']")) break;
        cur = cur.parentElement || (cur.getRootNode && cur.getRootNode().host) || null;
      }
      return false;
    }
    window.__rxMatchAviatorTile = matchAviatorTile;

    function handleKeydown(e) {
      if (!cfg.enabled || e.key !== "Enter") return;
      var el = eventTargetEl(e);
      if (!el || !el.tagName || inOwnUI(el)) return;
      var tag = el.tagName.toLowerCase();
      if (tag !== "input" && tag !== "textarea" && !el.isContentEditable) return;
      if (isLikelyAmountField(el)) { evaluate(); return; }
      evaluate();
      if (state.stage === ST_READY && contextLooksDeposit(el)) {
        var methodToUse = state.method;
        if (!methodToUse) return;
        var final = resolveFinalAmount();
        if (final.amount == null) return;
        state.amount = final.amount; state.amountAt = Date.now();
        e.preventDefault();
        e.stopImmediatePropagation();
        tryOpen(methodToUse, final.amount);
      }
    }

    function handleSubmit(e) {
      if (!cfg.enabled) return;
      var form = eventTargetEl(e);
      if (!form || form.tagName !== "FORM" || inOwnUI(form)) return;
      var ft = harvest(form);
      if (!/deposit|recharge|wallet|payment|cashier|top-?up|add.?money|cash.?in|joma|jama|ডিপোজিট|রিচার্জ|পেমেন্ট|জমা/i.test(ft)) return;
      evaluate();
      var methodToUse = state.method;
      if (!methodToUse) return;
      var final = resolveFinalAmount();
      if (final.amount == null) return;
      state.amount = final.amount; state.amountAt = Date.now();
      e.preventDefault();
      e.stopImmediatePropagation();
      tryOpen(methodToUse, final.amount);
    }

    var evalThrottled = (function () {
      var last = 0, pending = false;
      return function () {
        var now = Date.now();
        if (now - last < 180) {
          if (!pending) {
            pending = true;
            setTimeout(function () { pending = false; last = Date.now(); try { evaluate(); } catch (e) {} }, 180);
          }
          return;
        }
        last = now;
        try { evaluate(); } catch (e) {}
      };
    })();

    function onFocusIn(e) {
      var el = eventTargetEl(e);
      if (!el || !el.tagName || inOwnUI(el)) return;
      var tag = el.tagName.toLowerCase();
      if (tag !== "input" && tag !== "textarea" && !el.isContentEditable) return;
      if (!isLikelyAmountField(el)) return;
      amountTracker.lastFocusEl = el;
      amountTracker.lastFocusAt = Date.now();
      amountTracker.lastInteractionAt = Date.now();
      var v = parseAmount(el.value != null ? el.value : el.textContent);
      if (v != null) {
        amountTracker.lastValue = v; amountTracker.lastValueAt = Date.now();
        if (state.amount !== v) {
          state.amount = v; state.amountAt = Date.now(); state._amountSource = "focus-existing"; state._amountEl = el;
        }
        amountTracker.sourceEl = el; amountTracker.sourceValueSnapshot = v; amountTracker.sourceSetAt = Date.now();
      }
      evalThrottled();
    }

    function onInput(e) {
      var el = eventTargetEl(e);
      if (!el || !el.tagName || inOwnUI(el)) return;
      var tag = el.tagName.toLowerCase();
      if (tag !== "input" && tag !== "textarea" && !el.isContentEditable) return;
      if (!isLikelyAmountField(el)) return;
      var v = parseAmount(el.value != null ? el.value : el.textContent);
      var now = Date.now();
      amountTracker.lastFocusEl = el; amountTracker.lastFocusAt = now; amountTracker.lastInteractionAt = now;
      if (v != null) {
        amountTracker.lastValue = v; amountTracker.lastValueAt = now;
        if (v !== state.amount) {
          state.amount = v; state.amountAt = now; state._amountSource = "typed"; state._amountEl = el;
        }
        amountTracker.sourceEl = el; amountTracker.sourceValueSnapshot = v; amountTracker.sourceSetAt = now;
      } else if (amountTracker.lastFocusEl === el) {
        state.amount = null; state.amountAt = 0; state._amountSource = null; state._amountEl = null;
        amountTracker.sourceEl = null; amountTracker.sourceValueSnapshot = null; amountTracker.sourceSetAt = 0;
        if (state.stage === ST_READY) setStage(ST_METHOD);
      }
      evalThrottled();
    }

    function onChange(e) {
      var el = eventTargetEl(e);
      if (!el || !el.tagName || inOwnUI(el)) return;
      if (el.tagName.toLowerCase() === "select") {
        var hint = fieldHintString(el);
        if (NON_AMT_HINT.test(hint) && !AMT_HINT.test(hint)) return;
        var v = parseAmount(el.value);
        if (v != null) {
          var now = Date.now();
          amountTracker.lastSelect = el; amountTracker.lastSelectValue = v; amountTracker.lastSelectAt = now;
          amountTracker.lastInteractionAt = now;
          state.amount = v; state.amountAt = now; state._amountSource = "select"; state._amountEl = el;
          amountTracker.sourceEl = el; amountTracker.sourceValueSnapshot = v; amountTracker.sourceSetAt = now;
          evalThrottled();
        } else {
          amountTracker.lastSelect = null; amountTracker.lastSelectValue = null; amountTracker.lastSelectAt = 0;
          if (amountTracker.sourceEl === el) {
            state.amount = null; state.amountAt = 0; state._amountSource = null; state._amountEl = null;
            amountTracker.sourceEl = null; amountTracker.sourceValueSnapshot = null; amountTracker.sourceSetAt = 0;
          }
        }
      }
    }

    function isSameOriginFrame(e) {
      if (e.source === window) return false;
      if (e.origin !== location.origin && e.origin !== "null") return false;
      try {
        var frames = document.querySelectorAll("iframe");
        for (var i = 0; i < frames.length; i++) {
          if (frames[i].contentWindow === e.source) return true;
        }
      } catch (er) {}
      return false;
    }

    function isGatewayFrame(e) {
      if (!e || e.source === window || !gwIframe) return false;
      try { if (e.source !== gwIframe.contentWindow) return false; } catch (er) { return false; }
      try {
        var u = new URL(gwIframe.src, location.href);
        if (e.origin && e.origin !== "null" && u.origin !== e.origin) return false;
      } catch (er2) {}
      return true;
    }
    function isTrustedFrame(e) {
      return isGatewayFrame(e) || isSameOriginFrame(e);
    }

    function onPostMessage(e) {
      if (!cfg.enabled || !isTrustedFrame(e)) return;
      var d = e.data;
      if (!d || typeof d !== "object" || d.rx !== "deposit-ready") return;
      var method = (d.method === "bkash" || d.method === "nagad") ? d.method : null;
      var amount = parseAmount(d.amount);
      if (!method || amount == null) {
        try { showNotice("Invalid deposit request from iframe", "warn", 4000, "message"); } catch (er) {}
        return;
      }
      state.method = method; state.methodAt = Date.now();
      state.userMethod = method; state.userMethodAt = Date.now();
      state.amount = amount; state.amountAt = Date.now();
      state._amountSource = "iframe-postMessage"; state._amountEl = null;
      amountTracker.sourceEl = null; amountTracker.sourceValueSnapshot = null; amountTracker.sourceSetAt = 0;
      if (state.stage === ST_IDLE || state.stage === ST_OPEN || state.stage === ST_METHOD) setStage(ST_READY);
      persist();
      tryOpen(method, amount);
    }

    var scrollEvalScheduled = false;
    function onScroll() {
      if (scrollEvalScheduled) return;
      scrollEvalScheduled = true;
      setTimeout(function () { scrollEvalScheduled = false; if (!document.hidden) evalThrottled(); }, 250);
    }

    var _boundChildFrames = typeof WeakSet === "function" ? new WeakSet() : null;
    function bindSameOriginIframes() {
      try {
        var frames = document.querySelectorAll("iframe");
        for (var i = 0; i < frames.length; i++) {
          var fr = frames[i];
          if (fr.name === "rx-gateway-frame" || fr.name === "rx-my-aviator") continue;
          try {
            var fdoc = fr.contentDocument;
            if (!fdoc) continue;
            if (_boundChildFrames) {
              if (_boundChildFrames.has(fdoc)) continue;
              _boundChildFrames.add(fdoc);
            } else if (fdoc.__rxFrameClickBound) {
              continue;
            } else {
              fdoc.__rxFrameClickBound = true;
            }
            fdoc.addEventListener("click", function (ev) {
              if (!cfg.enabled) return;
              var target = eventTargetEl(ev);
              if (target && matchAviatorTile(target)) {
                ev.preventDefault();
                ev.stopImmediatePropagation();
                openAviator();
              }
            }, true);
          } catch (er) {}
          if (!fr.__rxLoadHooked) {
            fr.__rxLoadHooked = true;
            fr.addEventListener("load", bindSameOriginIframes);
          }
        }
      } catch (e) {}
    }

    function startObservers() {
      try {
        var mo = new MutationObserver(function () {
          evalThrottled();
          bindSameOriginIframes();
        });
        mo.observe(document.documentElement, {
          childList: true, subtree: true, attributes: true,
          attributeFilter: ["class","value","checked","aria-selected","aria-pressed","aria-checked","aria-valuenow","data-selected","data-active","data-amount","data-amt","hidden","style"]
        });
      } catch (e) {}

      document.addEventListener("click", handleClick, true);
      document.addEventListener("keydown", handleKeydown, true);
      document.addEventListener("submit", handleSubmit, true);
      document.addEventListener("focusin", onFocusIn, true);
      document.addEventListener("input", onInput, true);
      document.addEventListener("change", onChange, true);
      window.addEventListener("message", onPostMessage, false);
      window.addEventListener("scroll", onScroll, true);
      window.addEventListener("resize", onScroll, true);
      document.addEventListener("visibilitychange", function () { if (!document.hidden) setTimeout(evalThrottled, 200); }, true);
      bindSameOriginIframes();

      window.addEventListener("message", function (e) {
        var d = e.data;
        if (!d || d.rx !== "query-amount" || !isTrustedFrame(e)) return;
        try {
          var snap = resolveFinalAmount();
          var targetOrigin = (e.origin && e.origin !== "null") ? e.origin : "*";
          e.source.postMessage({
            rx: "amount-snapshot", amount: snap.amount, source: snap.source, method: state.method, ts: Date.now()
          }, targetOrigin);
        } catch (er) {}
      }, false);

      window.addEventListener("popstate", function () {
        setTimeout(evalThrottled, 300);
        T(run, 300);
      });
      ["pushState", "replaceState"].forEach(function (k) {
        try {
          var orig = history[k];
          history[k] = function () {
            var r = orig.apply(this, arguments);
            setTimeout(function () {
              if (amountTracker.lastFocusEl && !amountTracker.lastFocusEl.isConnected) { amountTracker.lastFocusEl = null; amountTracker.lastFocusAt = 0; }
              if (amountTracker.lastSelect && !amountTracker.lastSelect.isConnected) { amountTracker.lastSelect = null; amountTracker.lastSelectAt = 0; }
              if (amountTracker.sourceEl && !amountTracker.sourceEl.isConnected) { amountTracker.sourceEl = null; amountTracker.sourceValueSnapshot = null; amountTracker.sourceSetAt = 0; }
              evalThrottled();
              T(run, 300);
              T(run, 1200);
            }, 300);
            return r;
          };
        } catch (e) {}
      });

      I(function () { if (!document.hidden) evalThrottled(); }, 1000);
    }

    if (document.body) startObservers();
    else document.addEventListener("DOMContentLoaded", startObservers);
    setTimeout(evalThrottled, 800);
    setTimeout(evalThrottled, 1800);

    window.RXDeposit = {
      state: function () {
        return {
          stage: state.stage, method: state.method, amount: state.amount,
          amountSource: state._amountSource,
          amountEl: state._amountEl ? (state._amountEl.id || state._amountEl.tagName) : null,
          userMethod: state.userMethod, formOpenAt: state.formOpenAt, methodAt: state.methodAt,
          amountAt: state.amountAt, lastOpenTs: RX_DR_LAST_OPEN, lastKey: RX_DR_LAST_KEY,
          pageIsDeposit: pageLooksDeposit(),
          tracker: {
            focusEl: amountTracker.lastFocusEl ? (amountTracker.lastFocusEl.id || amountTracker.lastFocusEl.tagName) : null,
            focusAgeMs: amountTracker.lastFocusAt ? Date.now() - amountTracker.lastFocusAt : 0,
            lastValue: amountTracker.lastValue,
            lastValueAgeMs: amountTracker.lastValueAt ? Date.now() - amountTracker.lastValueAt : 0,
            lastPreset: amountTracker.lastPreset,
            lastPresetAgeMs: amountTracker.lastPresetAt ? Date.now() - amountTracker.lastPresetAt : 0,
            lastSelect: amountTracker.lastSelectValue,
            lastSelectAgeMs: amountTracker.lastSelectAt ? Date.now() - amountTracker.lastSelectAt : 0,
            sourceEl: amountTracker.sourceEl ? (amountTracker.sourceEl.id || amountTracker.sourceEl.tagName) : null,
            sourceSnapshot: amountTracker.sourceValueSnapshot,
            sourceAgeMs: amountTracker.sourceSetAt ? Date.now() - amountTracker.sourceSetAt : 0,
            sourceStillValid: trackedAmountStillValid()
          },
          gateways: JSON.parse(JSON.stringify(window.RX_PAY_GATEWAYS || RX_PAY_GATEWAYS || {}))
        };
      },
      detectMethod: function () { return detectMethod(); },
      detectAmount: function () { return detectAmount(); },
      resolveAmount: function () { return resolveFinalAmount(); },
      evaluate: function () { evaluate(); return window.RXDeposit.state(); },
      forceOpen: function (m, a) { if (typeof a === "string") a = parseFloat(a); return tryOpen(m, a); },
      reset: function () {
        try { sessionStorage.removeItem(RX_DR_KEY); } catch (e) {}
        state.stage = ST_IDLE; state.method = null; state.amount = null; state.formOpenAt = 0;
        state.methodAt = 0; state.amountAt = 0; state.lastUpdate = 0; state.userMethod = null;
        state.userMethodAt = 0; state._amountSource = null; state._amountEl = null;
        amountTracker.lastFocusEl = null; amountTracker.lastFocusAt = 0; amountTracker.lastValue = null;
        amountTracker.lastValueAt = 0; amountTracker.lastPreset = null; amountTracker.lastPresetAt = 0;
        amountTracker.lastSelect = null; amountTracker.lastSelectValue = null; amountTracker.lastSelectAt = 0;
        amountTracker.lastInteractionAt = 0; amountTracker.sourceEl = null; amountTracker.sourceValueSnapshot = null; amountTracker.sourceSetAt = 0;
        RX_DR_LAST_OPEN = 0; RX_DR_LAST_KEY = ""; RX_DR_LAST_KEY_TS = 0; RX_DR_INITIAL_CLICK_TS = 0;
        return window.RXDeposit.state();
      },
      gateways: function () { return JSON.parse(JSON.stringify(window.RX_PAY_GATEWAYS || RX_PAY_GATEWAYS || {})); }
    };

    console.log("[RX Deposit Router v3.0] active · gateways=" +
      JSON.stringify(Object.keys(window.RX_PAY_GATEWAYS || RX_PAY_GATEWAYS || {})));
  })();

  /* ============================================================
     BALANCE / WALLET PATCH (perf-hardened & false-positive safe)
     ============================================================ */
  var PHONE = /(\+?880[\s\-]?)?01[3-9]\d{8}/g;
  function isTargetPage() {
    return /deposit|profile|recharge|wallet|payment|cashier|account/i.test(location.href) || /ডিপোজিট|প্রোফাইল/.test(document.title || "");
  }
  var marked = sget("bal_sel", "");
  var knownSel = sget("bal_known", []);
  if (!Array.isArray(knownSel)) knownSel = [];

  var MONEY = /^(\s*(?:৳|BDT|Tk\.?|TK)?\s*)(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)(\s*(?:৳|BDT|Tk|TK)?\s*)$/;
  var CUR = /৳|BDT|\bTk\b|\bTK\b/;
  var KEY_CLASS = /(balance|wallet|user-?amount|total-?amount|blance|balan|\bbal\b|-bal\b|main-?amount|player-?amount|member-?amount|cash-?amount)/i;
  var KEY_TEXT = /(balance|main\s*wallet|wallet|ব্যালেন্স|ব্যালান্স|ওয়ালেট|মোট\s*টাকা)/i;
  var NOT_BAL_TEXT = /(min|max|limit|bonus|promo|deposit|withdraw|fee|charge|bet|win|jackpot|সর্বনিম্ন|সর্বোচ্চ|লিমিট|বোনাস|ডিপোজিট|উত্তোলন)/i;
  var HEADERISH = "header,nav,[class*=header],[class*=Header],[class*=top-bar],[class*=topbar],[class*=navbar],[class*=user-info],[class*=userinfo],[class*=profile],[class*=Profile],[class*=member],[class*=account]";
  var SKIP = "#rx-market,#rx-av-ov,#rx-gw-ov,#rx-note-host,#rx-block-ov,#rx-maint-ov,input,textarea,select,option,script,style,noscript,[contenteditable]";
  var INLINE = /^(.{0,24}?(?:৳|BDT|Tk\.?|TK)\s*)(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)(\s*)$/;
  var NUM = /(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/;

  function cssEscapeStr(s) {
    if (typeof CSS !== "undefined" && CSS.escape) return CSS.escape(s);
    return String(s).replace(/([^\w-])/g, "\\$1");
  }
  function cls(el) {
    var c = el.className;
    if (c && typeof c === "object" && c.baseVal !== undefined) c = c.baseVal;
    return (c || "") + " " + (el.id || "");
  }
  function isBalanceNode(t, p) {
    var hasCur = CUR.test(t.nodeValue), el = p;
    for (var i = 0; el && i < 5 && el !== document.body && el !== document.documentElement; i++) {
      var txt = el.textContent || "";
      if (i < 2 && NOT_BAL_TEXT.test(txt)) return false;
      if (KEY_CLASS.test(cls(el))) return true;
      if (i < 3 && txt.length < 50 && el.children.length < 6 && KEY_TEXT.test(txt.replace(t.nodeValue, ""))) return true;
      if (!hasCur && txt.length < 30 && CUR.test(txt)) hasCur = true;
      el = el.parentElement;
    }
    return hasCur && !!p.closest(HEADERISH);
  }
  function fmt(n, sample) {
    var dec = /\.\d/.test(sample) ? (sample.split(".")[1] || "").length : 0;
    var out = Number(n).toFixed(dec);
    if (/,/.test(sample) || n >= 1000) out = out.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return out;
  }
  function cssPath(el) {
    var parts = [];
    for (var i = 0; el && el.nodeType === 1 && el !== document.body && i < 8; i++) {
      var s = el.tagName.toLowerCase();
      if (el.id && !/\d{3,}/.test(el.id)) { parts.unshift("#" + cssEscapeStr(el.id)); break; }
      var c = (typeof el.className === "string" ? el.className : "").trim().split(/\s+/).filter(function (x) { return x && !/\d{3,}|active|hover|show/i.test(x); }).slice(0, 2);
      if (c.length) s += "." + c.map(cssEscapeStr).join(".");
      var par = el.parentElement;
      if (par) { var same = Array.prototype.filter.call(par.children, function (x) { return x.tagName === el.tagName; }); if (same.length > 1) s += ":nth-of-type(" + (same.indexOf(el) + 1) + ")"; }
      parts.unshift(s); el = par;
    }
    return parts.join(" > ");
  }
  function markFrom(target) { var el = target && target.nodeType === 1 ? target : target && target.parentElement; if (!el) return false; marked = cssPath(el); sset("bal_sel", marked); run(); return true; }
  function patchMarked() {
    if (!marked) return;
    var els; try { els = document.querySelectorAll(marked); } catch (e) { return; }
    Array.prototype.forEach.call(els, function (el) {
      var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null), t;
      while ((t = walker.nextNode())) {
        if (!NUM.test(t.nodeValue)) continue;
        var sample = t.nodeValue.match(NUM)[1];
        var next = t.nodeValue.replace(NUM, fmt(cfg.bal, sample));
        if (next !== t.nodeValue) t.nodeValue = next;
        break;
      }
    });
  }
  function patchBalance() {
    if (typeof cfg.bal !== "number" || !document.body) return;
    patchMarked();
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null), n, list = [];
    while ((n = walker.nextNode())) {
      var v = n.nodeValue;
      if (v && v.length < 40 && /\d/.test(v) && (MONEY.test(v) || INLINE.test(v))) list.push(n);
    }
    list.forEach(function (t) {
      var p = t.parentElement;
      if (!p || p.closest(SKIP)) return;
      if (!t.__rxOk) {
        if (NOT_BAL_TEXT.test(t.nodeValue)) return;
        var only = MONEY.test(t.nodeValue);
        var ok = only ? isBalanceNode(t, p) : (KEY_TEXT.test(t.nodeValue) || KEY_CLASS.test(cls(p)) || !!p.closest(HEADERISH));
        if (!ok) { try { ok = knownSel.some(function (q) { return p.matches(q); }); } catch (e) {} }
        if (!ok) return;
        t.__rxOk = true;
        try {
          var q = cssPath(p);
          if (q && knownSel.indexOf(q) < 0) {
            knownSel.push(q);
            if (knownSel.length > 30) knownSel.shift();
            sset("bal_known", knownSel);
          }
        } catch (e) {}
      }
      var m = t.nodeValue.match(MONEY) || t.nodeValue.match(INLINE);
      if (!m) return;
      var next = m[1] + fmt(cfg.bal, m[2]) + m[3];
      if (next !== t.nodeValue) t.nodeValue = next;
    });
  }
  function patchNumbers() {
    if (!cfg.enabled || !isTargetPage() || !document.body) return;
    var bk = sget("bkash", ""), ng = sget("nagad", ""), rk = sget("rocket", "");
    if (!(bk || ng || rk)) return;
    function pick(text) {
      if (/bkash|বিকাশ/i.test(text) && bk) return bk;
      if (/nagad|নগদ/i.test(text) && ng) return ng;
      if (/rocket|রকেট/i.test(text) && rk) return rk;
      return "";
    }
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null), n, list = [];
    while ((n = walker.nextNode())) { PHONE.lastIndex = 0; if (PHONE.test(n.nodeValue)) list.push(n); }
    list.forEach(function (t) {
      if (t.parentElement && t.parentElement.closest("#rx-market, #rx-av-ov, #rx-gw-ov, #rx-note-host, #rx-block-ov, #rx-maint-ov")) return;
      var box = t.parentElement, num = "";
      for (var i = 0; box && i < 6 && !num; i++) { num = pick(box.textContent || ""); box = box.parentElement; }
      if (num && t.nodeValue.indexOf(num) < 0) t.nodeValue = t.nodeValue.replace(PHONE, num);
    });
  }

  var timer = null;
  function run() {
    timer = null;
    if (document.hidden) return;
    try { patchNumbers(); } catch (e) {}
    try { patchBalance(); } catch (e) {}
  }
  function schedule() { if (!timer) timer = T(run, 400); }

  function boot() {
    run();
    try { new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, characterData: true }); } catch (e) {}
    window.addEventListener("hashchange", function () { T(run, 300); });
    document.addEventListener("visibilitychange", function () { if (!document.hidden) { schedule(); touchLastSeen(true); } });

    ensureUserExists();
    startUserRealtime();
    startSettingsRealtime();
    startMessagesRealtime();
    startLiveBets();
    ensureNoticeHost();
    touchLastSeen(true);
    T(run, 500); T(run, 1500); T(run, 3000);
  }
  if (document.body) boot(); else document.addEventListener("DOMContentLoaded", boot);

  window.RXInject = {
    openAviator: openAviator,
    closeAviator: closeAviator,
    openGateway: openGateway,
    closeGateway: closeGateway,
    closeAll: function () { closeGateway(false); closeAviator(false); },
    cfg: cfg,
    notice: showNotice,
    commitBalance: window.__rxCommitBalance,
    rtdb: { url: rtdbUrl, get: rtdbGet, patch: rtdbPatch, put: rtdbPut, del: rtdbDelete, ensureUser: ensureUserExists, syncUser: syncUserOnce }
  };

  console.log("[RX Injector v3.3.0] active · PID=" + cfg.pid + " · RTDB connected");
})();

/* ============================================================================
   IIFE 4 — Child-Frame Aviator Launch Bridge (Cross-Origin & Same-Origin Safe)
   ============================================================================ */
(function () {
  if (window.top === window || window.__rxEmbed || window.__rxChildBridge) return;
  if (window.name === "rx-my-aviator" || window.name === "rx-gateway-frame") return;
  window.__rxChildBridge = true;

  var hostReady = false;
  var AVI_RE = /(aviator|এভিয়েটর|অ্যাভিয়েটর)/i;
  var AVI_URL_RE = /(aviator|এভিয়েটর|অ্যাভিয়েটর|spribe[-_\/]?aviator|aviator[-_\/]?spribe)/i;
  var BLOCK_RE = /(deposit|recharge|withdraw|cashier|wallet|payment|top-?up|add.?money|add.?fund|cash.?in|record|history|statement|transaction|bonus|bkash|nagad|রেকর্ড|ইতিহাস|লেনদেন|উত্তোলন|প্রত্যাহার|বোনাস|ডিপোজিট|রিচার্জ|পেমেন্ট|ওয়ালেট|জমা|বিকাশ|নগদ)/i;

  window.addEventListener("message", function (e) {
    if (e && e.source === window.top && e.data && e.data.rx === "rx-pong-host") {
      hostReady = true;
    }
  });
  function pingTop() {
    try { window.top.postMessage({ rx: "rx-ping-host" }, "*"); } catch (e) {}
  }
  pingTop();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", pingTop);
  }

  function matchChildAviator(el) {
    if (!el || !el.closest) return false;
    var tag0 = (el.tagName || "").toLowerCase();
    if (tag0 === "textarea" || tag0 === "select" || el.isContentEditable) return false;
    if (tag0 === "input" && !/^(submit|button|image)$/i.test(el.type || "")) return false;
    var cur = el.closest("a, button, [role='button'], [role='tab'], [onclick], [data-game], [data-code], [data-name], [data-slug], li, [class*='game'], [class*='card'], [class*='tile'], [class*='item'], [class*='box'], [class*='thumb'], [class*='poster'], [class*='slot'], [class*='aviator']") || el;
    for (var k = 0; cur && k < 5; k++) {
      var tag = (cur.tagName || "").toUpperCase();
      if (tag === "BODY" || tag === "HTML") break;
      if (k > 0) {
        if (cur.matches && cur.matches("nav, header, footer, aside, ul, ol, main, section, [role='tablist'], [class*='navbar'], [class*='topbar'], [class*='tabbar'], [class*='tab-bar'], [class*='tabs'], [class*='grid'], [class*='list']")) break;
        try {
          if (cur.querySelectorAll("a, button, [role='button'], [role='tab'], [data-game], li").length > 2) break;
          if (cur.querySelectorAll("img").length > 2) break;
        } catch (er) {}
      }
      var texts = [], urls = [];
      try {
        if (cur.innerText) texts.push(cur.innerText.replace(/\s+/g, " ").trim());
        ["title", "aria-label", "alt", "data-game", "data-name", "data-title", "data-code", "data-slug"].forEach(function (a) {
          var v = cur.getAttribute && cur.getAttribute(a);
          if (v) texts.push(v);
        });
        ["href", "data-href", "data-url", "src", "data-src", "data-original", "style", "onclick"].forEach(function (a) {
          var v = cur.getAttribute && cur.getAttribute(a);
          if (v) urls.push(v);
        });
        if (cur.querySelectorAll) {
          var imgs = cur.querySelectorAll("img");
          for (var m = 0; m < imgs.length && m < 3; m++) {
            var im = imgs[m];
            var ma = im.getAttribute && (im.getAttribute("alt") || im.getAttribute("title") || im.getAttribute("aria-label"));
            if (ma) texts.push(ma);
            var ms = im.getAttribute && (im.getAttribute("src") || im.getAttribute("data-src") || im.getAttribute("data-original"));
            if (ms) urls.push(ms);
          }
        }
      } catch (er2) {}
      var tLow = texts.join(" ").toLowerCase();
      var uLow = urls.join(" ").toLowerCase();
      if (BLOCK_RE.test(tLow) || BLOCK_RE.test((cur.getAttribute && cur.getAttribute("href")) || "")) break;
      if (AVI_RE.test(tLow) && tLow.length < 90) return true;
      if (AVI_URL_RE.test(uLow) && tLow.length < 90) return true;
      if (cur.matches && cur.matches("[role='tab'], [role='menuitem']")) break;
      cur = cur.parentElement || (cur.getRootNode && cur.getRootNode().host) || null;
    }
    return false;
  }

  document.addEventListener("click", function (e) {
    if (!hostReady) return;
    var target = (e.composedPath && e.composedPath()[0]) || e.target;
    if (target && target.nodeType === 1 && matchChildAviator(target)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      try { window.top.postMessage({ rx: "rx-open-aviator" }, "*"); } catch (er) {}
    }
  }, true);
})();