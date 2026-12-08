const $=id=>document.getElementById(id);
const note=text=>{$('xrnote').textContent=text;};
const isApple=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const quickLook=(()=>{const a=document.createElement('a');return !!(a.relList&&a.relList.supports&&a.relList.supports('ar'));})();
 if(/Android/i.test(navigator.userAgent)){$('chrome-link').href='intent://'+location.host+location.pathname+'#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url='+encodeURIComponent(location.href)+';end';}else{$('chrome-link').hidden=true;}
 $('copy-link').onclick=async()=>{try{await navigator.clipboard.writeText(location.href);note('Link copied. Paste it into Chrome on Android or your headset browser.');}catch{$('site-url').hidden=false;}};
 $('site-url').value=location.href;

// iPhone/iPad use Apple AR Quick Look (see holiday-xr.js), so the WebXR browser help does not apply there.
if(!navigator.xr&&!isApple)$('browser-help').hidden=false;

// Set up the AR button here, before the 3D scene loads, so it appears even if 3D is slow or fails.
function setupQuickLook(){
 const arBtn=$('ar'),vrBtn=$('vr');
 vrBtn.hidden=true;
 // Safari opens AR Quick Look only from a link whose ONLY child is one <img>.
 // holiday-sky-v2.usdz is this same celebration (jet, crew, runway, trees, banner), exported ahead of time.
 const usdz='./assets/holiday-sky-v2.usdz';
 const link=document.createElement('a');
 link.id='ios-ar';link.rel='ar';link.href=usdz;
 link.style.cssText='display:inline-block;line-height:0;border-radius:5px';
 const img=document.createElement('img');
 img.src='./assets/ar-button.png';img.alt='Start AR';img.width=220;img.height=56;img.style.cssText='width:220px;height:56px;display:block';
 link.appendChild(img);
 arBtn.replaceWith(link);
 const backup=document.createElement('a');
 backup.href=usdz;backup.textContent='AR not opening? Tap here';
 backup.style.cssText='color:#e4c186;font-size:13px;align-self:center;margin-left:12px';
 link.after(backup);
 note(quickLook?'Tap Start AR, then move your device slowly over a well-lit floor or table. Pinch to resize, drag to move.'
  :'For AR on iPhone or iPad, open this page in Safari (not inside another app). The 3D experience works here.');
 }

if(isApple||(quickLook&&!navigator.xr))setupQuickLook();
