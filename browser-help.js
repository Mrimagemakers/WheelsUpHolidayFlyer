const $=id=>document.getElementById(id);
const note=text=>{$('xrnote').textContent=text;};
const isApple=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 if(/Android/i.test(navigator.userAgent)){$('chrome-link').href='intent://'+location.host+location.pathname+'#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url='+encodeURIComponent(location.href)+';end';}else{$('chrome-link').hidden=true;}
 $('copy-link').onclick=async()=>{try{await navigator.clipboard.writeText(location.href);note('Link copied. Paste it into Chrome on Android or your headset browser.');}catch{$('site-url').hidden=false;}};
 $('site-url').value=location.href;

// iPhone/iPad use Apple AR Quick Look (see holiday-xr.js), so the WebXR browser help does not apply there.
if(!navigator.xr&&!isApple)$('browser-help').hidden=false;
