import * as T from 'three';

// iPhone and iPad have no WebXR AR. They use Apple AR Quick Look instead, which can
// open the same celebration from assets/holiday-sky-v2.usdz with rel="ar".
const isApple=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const quickLook=(()=>{const a=document.createElement('a');return !!(a.relList&&a.relList.supports&&a.relList.supports('ar'));})();

export function setupXR({renderer,scene,camera,controls,world,isLoaded,resetView}) {
 // iPhone/iPad: browser-help.js has already put the AR Quick Look button in place.
 if(isApple||(quickLook&&!navigator.xr))return {active:()=>false,frame(){}};
 const $=id=>document.getElementById(id);
 let session=null,hitSource=null,placed=false,arMode=false,starting=false,manual=false,scanStart=0;
 const ring=new T.Mesh(new T.RingGeometry(.09,.12,32).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0xe4c186,side:T.DoubleSide}));
 ring.matrixAutoUpdate=false;ring.visible=false;scene.add(ring);
 const note=text=>{$('xrnote').textContent=text;};
 const support={};
 function browserHelp(){ $('browser-help').hidden=false; note('AR could not start here. On Android, open this page in Chrome, sign in, then tap Start AR. Camera access and an AR-capable device are required.'); }
 async function detect(){if(!navigator.xr){browserHelp();return;}for(const mode of ['immersive-ar','immersive-vr']){try{support[mode]=await navigator.xr.isSessionSupported(mode);}catch{support[mode]=false;}}if(!support['immersive-ar'])browserHelp();else note('AR available. Tap Start AR, allow access, then scan a well-lit floor or table.');}
 detect();navigator.xr?.addEventListener('devicechange',detect);
 function place(){if(!session||!arMode||placed)return;if(ring.visible){world.position.setFromMatrixPosition(ring.matrix);}else if(manual){const direction=new T.Vector3(0,0,-1).applyQuaternion(renderer.xr.getCamera().quaternion);direction.y=0;direction.normalize();world.position.copy(renderer.xr.getCamera().position).addScaledVector(direction,1.5);world.position.y-=.65;}else{return;}world.visible=true;placed=true;ring.visible=false;$('arhint').textContent=(manual?'Placed approximately in front of you.':'Placed!')+' Drag to move · pinch to resize · twist to rotate.';$('place-ar').disabled=true;$('arui').style.pointerEvents='auto';}
 function cleanup(){hitSource?.cancel();hitSource=null;session=null;starting=false;arMode=false;manual=false;placed=false;world.visible=true;world.scale.setScalar(1);world.position.set(0,0,0);world.rotation.set(0,0,0);scene.background=new T.Color('#102b47');scene.fog=new T.FogExp2('#102b47',.013);renderer.setClearAlpha(1);ring.visible=false;$('arui').hidden=true;$('arui').style.pointerEvents='';controls.enabled=true;$('ar').disabled=false;$('vr').disabled=false;resetView();}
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
 $('replace').onclick=()=>{$('arui').style.pointerEvents='';placed=false;world.visible=false;scanStart=performance.now();$('place-ar').disabled=!manual;$('arhint').textContent=manual?'Tap Place in front to place again.':'Scan a floor or table, then tap the gold ring.';};
 $('ar-scale').oninput=e=>world.scale.setScalar(Number(e.target.value));
 // Move and maneuver the placed scene, like AR Quick Look on iPhone: one finger drags it across the floor,
 // two fingers pinch to resize and twist to rotate.
 const touches=new Map();let pinch=null;
 const isControl=e=>e.target.closest&&e.target.closest('button,input,label,select,a');
 const ui=$('arui');
 ui.addEventListener('touchstart',e=>{if(!placed||isControl(e))return;for(const t of e.changedTouches)touches.set(t.identifier,{x:t.clientX,y:t.clientY});if(touches.size===2){const [a,b]=[...touches.values()];pinch={d:Math.hypot(b.x-a.x,b.y-a.y),ang:Math.atan2(b.y-a.y,b.x-a.x),scale:world.scale.x,rot:world.rotation.y};}},{passive:true});
 ui.addEventListener('touchmove',e=>{if(!placed||!touches.size||isControl(e))return;e.preventDefault();
  if(touches.size===1&&e.touches.length===1){const t=e.touches[0],p=touches.get(t.identifier);if(!p)return;const dx=t.clientX-p.x,dy=t.clientY-p.y;p.x=t.clientX;p.y=t.clientY;
   const cam=renderer.xr.getCamera();const right=new T.Vector3(1,0,0).applyQuaternion(cam.quaternion);right.y=0;right.normalize();const fwd=new T.Vector3(0,0,-1).applyQuaternion(cam.quaternion);fwd.y=0;fwd.normalize();
   const k=Math.max(.3,cam.position.distanceTo(world.position))*.0022;world.position.addScaledVector(right,dx*k).addScaledVector(fwd,-dy*k);}
  else if(e.touches.length>=2&&pinch){const a=e.touches[0],b=e.touches[1];const d=Math.hypot(b.clientX-a.clientX,b.clientY-a.clientY),ang=Math.atan2(b.clientY-a.clientY,b.clientX-a.clientX);
   const s=T.MathUtils.clamp(pinch.scale*d/pinch.d,.01,.2);world.scale.setScalar(s);$('ar-scale').value=s;world.rotation.y=pinch.rot-(ang-pinch.ang);}
 },{passive:false});
 const endTouch=e=>{for(const t of e.changedTouches)touches.delete(t.identifier);if(touches.size<2)pinch=null;if(touches.size===1){const t=[...e.touches][0];if(t)touches.set(t.identifier,{x:t.clientX,y:t.clientY});}};
 ui.addEventListener('touchend',endTouch);ui.addEventListener('touchcancel',endTouch);

 $('arui').addEventListener('beforexrselect',e=>{if(e.target.closest('button,input,label'))e.preventDefault();});
 return {active:()=>!!session,frame(frame){if(!frame||!arMode||placed)return;if(hitSource&&!manual){const results=frame.getHitTestResults(hitSource),space=renderer.xr.getReferenceSpace(),pose=results[0]?.getPose(space);ring.visible=!!pose;$('place-ar').disabled=!pose;if(pose){ring.matrix.fromArray(pose.transform.matrix);$('arhint').textContent='Surface found. Tap the gold ring or Place in front.';}else if(performance.now()-scanStart>10000){$('arhint').textContent='No surface yet. Move slowly in good light, or select Manual placement.';}}}};
}
