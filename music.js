const tracks=[
 {name:'We Wish You a Merry Christmas · Instrumental',file:'merry-christmas.ogg',credit:'Kevin MacLeod · CC BY 3.0',source:'https://commons.wikimedia.org/wiki/File:We_Wish_you_a_Merry_Christmas_(Kevin_MacLeod_)_(ISRC_USUAN1100369).oga'},
 {name:'Silent Night · Chorus',file:'silent-night.ogg',credit:'U.S. Army Chorus · Public domain in the U.S.',source:'https://commons.wikimedia.org/wiki/File:Silent_Night_(choral).ogg'}
];
const $=id=>document.getElementById(id),audio=$('holiday-audio'),select=$('music-track'),play=$('music-play');
audio.volume=.3;audio.loop=true;
tracks.forEach((t,i)=>{const o=document.createElement('option');o.value=i;o.textContent=t.name;select.append(o);});
function choose(){const t=tracks[Number(select.value)];audio.src='./assets/music/'+t.file;$('music-credit').textContent=t.credit;$('music-credit').href=t.source;}
async function start(){try{await audio.play();$('music-status').textContent='Playing softly in the background';}catch{$('music-status').textContent='Playback could not start. Tap Play to retry.';}}
choose();play.onclick=()=>audio.paused?start():audio.pause();select.onchange=()=>{const resume=!audio.paused;choose();if(resume)start();};
audio.addEventListener('play',()=>{play.textContent='Pause music';play.setAttribute('aria-pressed','true');$('ar-music').textContent='Pause music';});
audio.addEventListener('pause',()=>{play.textContent='Play music';play.setAttribute('aria-pressed','false');$('ar-music').textContent='Play music';$('music-status').textContent='Music paused';});
audio.addEventListener('error',()=>{$('music-status').textContent='This track could not load. Choose another track or retry.';});
$('music-volume').oninput=e=>audio.volume=Number(e.target.value);
$('music-mute').onclick=()=>{audio.muted=!audio.muted;$('music-mute').textContent=audio.muted?'Unmute':'Mute';$('music-mute').setAttribute('aria-pressed',audio.muted);};
$('ar-music').onclick=()=>audio.paused?start():audio.pause();
