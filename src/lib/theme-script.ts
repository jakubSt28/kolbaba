/**
 * Runs in <head> before the first paint, so a dark choice doesn't flash light and a coloured accent
 * doesn't start out grey: it reads the choices the store keeps on this device and follows the system
 * while the theme is "auto". The browser's bars take the picked look too (as applyTheme in theme.ts
 * does later). Kept tiny and ES5.
 */
export const THEME_SCRIPT = `(function(){try{var d=document.documentElement,s;["kolbaba-ui","kolbaba-prototype"].forEach(function(k){var v=!s&&localStorage.getItem(k);if(v)s=JSON.parse(v).state||{}});s=s||{};if(s.theme)d.setAttribute("data-theme-setting",s.theme);if(typeof s.accent==="string"&&/^[a-z]+$/.test(s.accent))d.setAttribute("data-accent",s.accent);var m=matchMedia("(prefers-color-scheme: dark)");var a=function(){var t=d.getAttribute("data-theme-setting")||"auto",r=t==="dark"||(t!=="light"&&m.matches)?"dark":"light";d.setAttribute("data-theme",r);if(t!=="auto")document.querySelectorAll('meta[name="theme-color"]').forEach(function(e){e.content=r==="dark"?"#090b0f":"#e9edf3"})};a();m.addEventListener("change",a);if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",a)}catch(e){}})()`;
