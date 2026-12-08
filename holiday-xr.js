import * as T from 'three';

// iPhone and iPad have no WebXR AR. They use Apple AR Quick Look instead, which can
// open the same celebration from assets/holiday-sky.usdz with rel="ar".
const isApple=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const quickLook=(()=>{const a=document.createElement('a');return !!(a.relList&&a.relList.supports&&a.relList.supports('ar'));})();

function setupQuickLook(){
 const $=id=>document.getElementById(id);
 const note=text=>{$('xrnote').textContent=text;};
 const arBtn=$('ar'),vrBtn=$('vr');
 vrBtn.hidden=true;
 // Safari only opens AR Quick Look from a real link that wraps an <img>.
 // holiday-sky.usdz is this same celebration (jet, crew, runway, trees, banner), exported ahead of time.
 const link=document.createElement('a');
 link.id='ios-ar';link.rel='ar';link.className='primary';link.href='./assets/holiday-sky.usdz';
 link.style.cssText='display:inline-flex;align-items:center;gap:8px';
 const img=document.createElement('img');img.src='./assets/jet-preview.png';img.alt='';img.width=1;img.height=1;img.style.cssText='width:1px;height:1px;opacity:0';
 const label=document.createElement('span');label.textContent='Start AR';
 link.append(img,label);
 arBtn.replaceWith(link);
 note(quickLook?'Tap Start AR, then move your device slowly over a well-lit floor or table. Pinch to resize, drag to move.'
  :'For AR on iPhone or iPad, open this page in Safari. The 3D experience works here.');
 return {active:()=>false,frame(){}};
}

export function setupXR({renderer,scene,camera,controls,world,isLoaded,resetView}) {
 if(isApple||(quickLook&&!navigator.xr))return setupQuickLook();
 const $=id=>document.getElementById(id);
 let session=null,hitSource=null,placed=false,arMode=false,starting=false,manual=false,scanStart=0;
 const ring=new T.Mesh(new T.RingGeometry(.09,.12,32).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0xe4c186,side:T.DoubleSide}));
 ring.matrixAutoUpdate=false;ring.visible=false;scene.add(ring);
 const note=text=>{$('xrnote').textContent=text;};
 const support={};
 function browserHelp(){ $('browser-help').hidden=false; note('AR could not start here. On Android, open this page in Chrome, sign in, then tap Start AR. Camera access and an AR-capable device are required.'); }
 async function detect(){if(!navigator.xr){browserHelp();return;}for(const mode of ['immersive-ar','immersive-vr']){try{support[mode]=await navigator.xr.isSessionSupported(mode);}catch{support[mode]=false;}}if(!support['immersive-ar'])browserHelp();else note('AR available. Tap Start AR, allow access, then scan a well-lit floor or table.');}
 detect();navigator.xr?.addEventListener('devicechange',detect);
 function place(){if(!session||!arMode||placed)return;if(ring.visible){world.position.setFromMatrixPosition(ring.matrix);}else if(manual){const direction=new T.Vector3(0,0,-1).applyQuaternion(renderer.xr.getCamera().quaternion);direction.y=0;direction.normalize();world.position.copy(renderer.xr.getCamera().position).addScaledVector(direction,1.5);world.position.y-=.65;}else{return;}world.visible=true;placed=true;ring.visible=false;$('arhint').textContent=manual?'Placed approximately in front of you. This is manual placement, not a detected surface.':'Placed! Walk around to explore.';$('place-ar').disabled=true;}
 function cleanup(){hitSource?.cancel();hitSource=null;session=null;starting=false;arMode=false;manual=false;placed=false;world.visible=true;world.scale.setScalar(1);world.position.set(0,0,0);world.rotation.set(0,0,0);scene.background=new T.Color('#102b47');scene.fog=new T.FogExp2('#102b47',.013);renderer.setClearAlpha(1);ring.visible=false;$('arui').hidden=true;controls.enabled=true;$('ar').disabled=false;$('vr').disabled=false;resetView();}
 async function start(mode){
  if(starting||session)return;
  if(!isLoaded()){note('The jet is still loading. Please try again in a moment.');return;}
  if(!navigator.xr||support[mode]===false){browserHelp();return;}
  starting=true;arMode=mode==='immersive-ar';$('ar').disabled=true;$('vr').disabled=true;
  try{
   // Request immediately in the click handler, before any awaited capability checks.
   const request=navigator.xr.requestSession(mode,arMode?{optionalFeatures:['hit-test','dom-overlay'],domOverlay:{root:$('arui')}}:{optionalFeatures:['local-floor']});
   session=await request;session.addEventListener('end',cleanup,{once:true});
   controls.enabled=false;camera.position.set(0,0,0);camera.quaternion.identity();camera.updateMatrixWorld(true);
   renderer.xr.setReferenceSpaceType('local');
   if(arMode){scene.background=null;scene.fog=null;renderer.setClearAlpha(0);world.visible=false;world.scale.setScalar(.045);$('arui').hidden=false;$('arhint').textContent='Move your phone slowly over a well-lit floor or table. Tap the gold ring to place.';$('place-ar').disabled=true;}
   else{world.position.set(0,-1.5,-8);world.scale.setScalar(.6);}
   await renderer.xr.setSession(session);
   if(arMode){scanStart=performance.now();try{const viewer=await session.requestReferenceSpace('viewer');hitSource=await session.requestHitTestSource({space:viewer});}catch{manual=true;$('arhint').textContent='Surface detection is unavailable. Tap Place in front for approximate placement.';$('place-ar').disabled=false;}
    session.addEventListener('select',place);
   }
   starting=false;
  }catch(e){const s=session;if(s){try{await s.end();}catch{}}cleanup();note(e.name==='NotAllowedError'?'AR permission was declined or this embedded browser blocks it. Open in Chrome and allow access.':e.name==='NotSupportedError'?'This browser or device cannot start this XR mode. Try Chrome on an AR-capable Android phone.':e.name==='SecurityError'?'Open the site directly in Chrome to enable AR permissions.':'Could not start AR/VR: '+e.message);$('browser-help').hidden=false;}
 }
 $('ar').onclick=()=>start('immersive-ar');$('vr').onclick=()=>start('immersive-vr');$('exitxr').onclick=()=>session?.end();$('place-ar').onclick=place;
 $('manual-ar').onclick=()=>{manual=true;ring.visible=false;$('place-ar').disabled=false;$('arhint').textContent='Tap Place in front to position the scene approximately 1.5 meters ahead.';};
 $('replace').onclick=()=>{placed=false;world.visible=false;scanStart=performance.now();$('place-ar').disabled=!manual;$('arhint').textContent=manual?'Tap Place in front to place again.':'Scan a floor or table, then tap the gold ring.';};
 $('ar-scale').oninput=e=>world.scale.setScalar(Number(e.target.value));
 $('arui').addEventListener('beforexrselect',e=>{if(e.target.closest('button,input,label'))e.preventDefault();});
 return {active:()=>!!session,frame(frame){if(!frame||!arMode||placed)return;if(hitSource&&!manual){const results=frame.getHitTestResults(hitSource),space=renderer.xr.getReferenceSpace(),pose=results[0]?.getPose(space);ring.visible=!!pose;$('place-ar').disabled=!pose;if(pose){ring.matrix.fromArray(pose.transform.matrix);$('arhint').textContent='Surface found. Tap the gold ring or Place in front.';}else if(performance.now()-scanStart>10000){$('arhint').textContent='No surface yet. Move slowly in good light, or select Manual placement.';}}}};
}
