import * as THREE from 'three';
import { io } from 'socket.io-client';
import { createScene, createSurvivor, createPyrospinozino, animateCharacter, createMustardBurst, tickParticles, animateEnvironment } from './world.js';
import './style.css';

const socket = io({ transports: ['websocket', 'polling'] });
const { scene, camera, renderer } = createScene();
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const state = {
  status:'menu', room:null, selfId:null, role:'survivor', alive:true, canMove:false, health:2, maxHealth:2, damageShakeUntil:0, damageShakeStrength:0, killerSwipeStart:0, moveMagnitude:0,
  position:new THREE.Vector3(0,0,29), velocity:new THREE.Vector3(), yaw:0, pitch:0,
  keys:new Set(), joy:{x:0,y:0,active:false,id:null}, jumpQueued:false, jumpCount:0, onGround:true,
  crouching:false, slideUntil:0, stamina:100, battery:100, flashlightOn:false, ammo:6,
  remote:new Map(), particles:[], activeObjectives:[], lastSend:0, lastStep:0, lastHud:0, lastLook:0,
  sensitivity:1, volume:.65, audio:null, localAvatar:null, toastTimer:null, chatOpen:false
};
const defaultAvatar={suitColor:'#e34b20',trimColor:'#f2c94c',helmet:'visor',outfit:'standard',accessory:'backpack'};
const load=(key,fallback)=>{try{return {...fallback,...JSON.parse(localStorage.getItem(key)||'{}')}}catch{return {...fallback}}};
state.localAvatar=load('pyro-avatar',defaultAvatar);
const settings=load('pyro-settings',{sensitivity:1,volume:65,quality:'high'});
state.sensitivity=Number(settings.sensitivity)||1; state.volume=(Number(settings.volume??65))/100;
$('#sensitivity').value=state.sensitivity; $('#sensitivity-value').textContent=state.sensitivity.toFixed(1)+'×';
$('#volume').value=settings.volume??65; $('#volume-value').textContent=(settings.volume??65)+'%';
$('#graphics-quality').value=settings.quality||'high';

const flashlight=new THREE.SpotLight(0xffe6b7,0,30,Math.PI/7,.4,1.3);
flashlight.position.set(0,0,0); flashlight.target.position.set(0,0,-1);
camera.add(flashlight,flashlight.target); scene.add(camera);
function makeViewCube(group,x,y,z,w,h,d,color){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color,roughness:.8}));m.position.set(x,y,z);group.add(m);return m}
const gun=new THREE.Group();
makeViewCube(gun,.36,-.3,-.67,.14,.15,.4,0x354148);
makeViewCube(gun,.36,-.39,-.52,.13,.26,.16,0x59483c);
makeViewCube(gun,.36,-.27,-.94,.09,.09,.3,0x20292d);
camera.add(gun); gun.visible=false;
const claws=new THREE.Group();
for(const side of [-1,1]) {
  makeViewCube(claws,side*.4,-.32,-.65,.32,.25,.35,0x9d302a);
  for(let i=0;i<3;i++) makeViewCube(claws,side*.4+(i-1)*.12,-.15,-.98,.08,.08,.48,0xe8d6a1);
}
camera.add(claws); claws.visible=false;

function toast(message,ms=2600){const el=$('#toast');el.textContent=message;el.classList.remove('hidden');clearTimeout(state.toastTimer);state.toastTimer=setTimeout(()=>el.classList.add('hidden'),ms)}
function menuOnly(id){['home-menu','play-menu','avatar-menu','settings-menu'].forEach(x=>$('#'+x).classList.toggle('hidden',x!==id))}
function hideMenus(){['home-menu','play-menu','avatar-menu','settings-menu'].forEach(x=>$('#'+x).classList.add('hidden'))}
function mobile(){return matchMedia('(pointer:coarse)').matches||innerWidth<760}
function audioInit(){
  if(state.audio){if(state.audio.ctx.state==='suspended')state.audio.ctx.resume();return}
  const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
  const ctx=new AC(),master=ctx.createGain();master.gain.value=state.volume;master.connect(ctx.destination);state.audio={ctx,master};
}
function tone(freq,duration=.12,type='sine',gain=.06,end=null){
  audioInit();if(!state.audio||state.volume<=0)return;
  const {ctx,master}=state.audio,osc=ctx.createOscillator(),amp=ctx.createGain();
  osc.type=type;osc.frequency.setValueAtTime(freq,ctx.currentTime);
  if(end)osc.frequency.exponentialRampToValueAtTime(Math.max(20,end),ctx.currentTime+duration);
  amp.gain.setValueAtTime(gain,ctx.currentTime);amp.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+duration);
  osc.connect(amp).connect(master);osc.start();osc.stop(ctx.currentTime+duration+.02);
}
function sound(kind){
  if(kind==='hurt'){tone(105,.22,'sawtooth',.07,42);tone(250,.12,'triangle',.04,90)}
  if(kind==='claw'){tone(115,.16,'sawtooth',.065,48);tone(68,.22,'triangle',.035,34)}
  if(kind==='shot'){tone(170,.1,'square',.08,60);tone(620,.05,'triangle',.025,280)}
  if(kind==='stun'){tone(820,.16,'sawtooth',.06,110);tone(420,.3,'sine',.035,90)}
  if(kind==='objective'){tone(520,.12,'sine',.05,760);tone(780,.2,'sine',.04,1050)}
  if(kind==='rage'||kind==='roar'){tone(kind==='rage'?72:95,.8,'sawtooth',.08,35);tone(58,.85,'triangle',.05,28)}
  if(kind==='step')tone(75+Math.random()*20,.045,'triangle',.018,48);
  if(kind==='jump')tone(160,.13,'sine',.035,340);
  if(kind==='reload'){tone(340,.06,'square',.025,250);setTimeout(()=>tone(480,.1,'square',.025,320),180)}
}
function label(name,color){
  const c=document.createElement('canvas');c.width=256;c.height=64;const x=c.getContext('2d');
  x.fillStyle='rgba(5,12,15,.8)';x.fillRect(4,8,248,48);x.strokeStyle='#65a38e';x.strokeRect(4,8,248,48);
  x.font='bold 22px Manrope';x.textAlign='center';x.fillStyle=color;x.fillText(String(name).slice(0,18),128,39);
  const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthWrite:false}));
  sprite.scale.set(2.1,.52,1);sprite.position.set(0,3.05,0);return sprite;
}
function removeRemote(id){const p=state.remote.get(id);if(p){scene.remove(p.model);state.remote.delete(id)}}
function syncPlayers(players=[]){
  const ids=new Set(players.map(p=>p.id));for(const id of state.remote.keys())if(!ids.has(id))removeRemote(id);
  for(const p of players){
    let entry=state.remote.get(p.id);
    if(!entry||entry.role!==p.role||entry.avatarKey!==JSON.stringify(p.avatar)){
      if(entry)scene.remove(entry.model);
      const model=p.role==='killer'?createPyrospinozino():createSurvivor(p.avatar);
      model.add(label(p.name,p.role==='killer'?'#ff9b67':'#cce0d4'));scene.add(model);
      entry={model,role:p.role,avatarKey:JSON.stringify(p.avatar),target:new THREE.Vector3(),alive:p.alive};state.remote.set(p.id,entry);
    }
    entry.target.set(p.position.x,p.position.y,p.position.z);entry.alive=p.alive;
    entry.model.visible=(p.id!==socket.id||state.status==='lobby')&&(p.alive||state.status==='lobby');
    entry.model.rotation.y=p.rotation||0;
    if(p.id===socket.id){state.role=p.role;state.ammo=p.ammo??state.ammo;state.health=p.health??state.health;state.maxHealth=p.maxHealth??2;updateHealthHud(state.health,state.maxHealth);if(state.status==='lobby')state.position.set(p.position.x,p.position.y,p.position.z)}
  }
}
function roomState(room){
  state.room=room;state.selfId=socket.id;syncPlayers(room.players||[]);
  state.activeObjectives=room.objectives||state.activeObjectives;objectiveUI();
  if(room.status==='lobby')showLobby();
}
function objectiveUI(){
  if(!state.activeObjectives.length)return;
  $('#objective-items').innerHTML=state.activeObjectives.map(o=>'<span class="'+(o.complete?'complete':'')+'">'+o.name.toUpperCase()+'</span>').join('');
}
function showLobby(){
  hideMenus();$('#lobby-panel').classList.remove('hidden');$('#game-hud').classList.add('hidden');
  $('#mobile-controls').classList.add('hidden');$('#result-modal').classList.add('hidden');
  state.status='lobby';state.canMove=true;state.alive=true;
  const local=state.remote.get(socket.id);if(local)local.model.visible=true;
  camera.position.set(state.position.x,state.position.y+1.6,state.position.z);camera.rotation.order='YXZ';camera.rotation.set(state.pitch,state.yaw,0);
  renderLobby();
  document.exitPointerLock?.();
}
function renderLobby(){
  if(!state.room)return;
  $('#lobby-code').textContent=state.room.code;$('#hud-room-code').textContent=state.room.code;
  const players=state.room.players||[];$('#lobby-count').textContent=players.length+'/10';
  $('#lobby-players').innerHTML=players.map(p=>'<div class="lobby-player"><div class="player-swatch" style="border-bottom:3px solid '+(p.avatar?.suitColor||'#e34b20')+'">▣</div><div><strong>'+escapeHtml(p.name)+'</strong><small class="'+(p.id===state.room.hostId?'host-tag':'')+'">'+(p.id===state.room.hostId?'ANFITRIÃO':'OPERADOR')+'</small></div></div>').join('');
  const host=state.room.hostId===socket.id;$('#start-game').classList.toggle('hidden',!host);
  $('#start-hint').textContent=host?'Mínimo de 2 jogadores reais. Sem bots.':'À espera que o anfitrião inicie a partida.';
}
function escapeHtml(value){return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function showGame(){
  hideMenus();$('#lobby-panel').classList.add('hidden');$('#result-modal').classList.add('hidden');
  $('#game-hud').classList.remove('hidden');$('#mobile-controls').classList.toggle('hidden',!mobile());
  state.status='playing';state.canMove=true;state.alive=true;state.health=state.room?.players?.find(p=>p.id===socket.id)?.health??2;state.maxHealth=2;state.jumpCount=0;state.velocity.set(0,0,0);updateHealthHud(state.health,state.maxHealth);
  $('#role-name').textContent=state.role==='killer'?'PREDADOR / PYROSPINOZINO':'SOBREVIVENTE';
  $('#ammo-panel').classList.toggle('hidden',state.role==='killer');$('#killer-hud').classList.toggle('hidden',state.role!=='killer');
  gun.visible=state.role!=='killer';claws.visible=state.role==='killer';
  const self=state.room?.players?.find(p=>p.id===socket.id);
  if(self){state.position.set(self.position.x,self.position.y,self.position.z);state.yaw=self.rotation??state.yaw;}
  camera.position.set(state.position.x,state.position.y+1.62,state.position.z);
  const local=state.remote.get(socket.id);if(local)local.model.visible=false;
  if(!mobile())renderer.domElement.requestPointerLock?.();
  sound('roar');
}
function updateRoomList(rooms=[]){
  $('#room-count').textContent=rooms.length+' DISPONÍVEIS';
  const list=$('#room-list');list.innerHTML='';
  if(!rooms.length){list.innerHTML='<div class="empty-state">Nenhuma sala aberta. Cria a primeira.</div>';return}
  rooms.forEach(r=>{
    const row=document.createElement('div');row.className='room-row';
    const info=document.createElement('div');info.innerHTML='<strong>'+escapeHtml(r.code)+'</strong><small>'+escapeHtml(r.host)+' · '+r.players+'/'+r.maxPlayers+' OPERADORES</small>';
    const join=document.createElement('button');join.textContent='ENTRAR ↗';join.addEventListener('click',()=>joinRoom(r.code));
    row.append(info,join);list.append(row);
  });
}
function playerName(){return $('#player-name').value.trim().slice(0,18)||'Operador'}
function joinRoom(code){
  const name=playerName(),roomCode=String(code||'').trim().toUpperCase();
  if(!roomCode)return toast('Indica o código da sala.');
  socket.emit('room:join',{code:roomCode,name,avatar:state.localAvatar},r=>{
    if(!r?.ok)return toast(r?.error||'Não foi possível entrar.');
    roomState(r.room);toast('Ligação estabelecida. Aguarda pela equipa.');
  });
}
function createRoom(){
  audioInit();socket.emit('room:create',{name:playerName(),avatar:state.localAvatar,isPublic:$('#public-room').checked},r=>{
    if(!r?.ok)return toast(r?.error||'Falha ao criar sala.');
    roomState(r.room);toast('Sala criada: '+r.room.code);
  });
}
function nearestObjective(){
  let best=null,dist=4.5;
  for(const o of state.activeObjectives){if(o.complete)continue;const d=state.position.distanceTo(new THREE.Vector3(o.x,o.y,o.z));if(d<dist){best=o;dist=d}}
  return best;
}
function nearestSurvivor(){
  let best=null,dist=3.25;
  for(const [id,p] of state.remote){if(id===socket.id||p.role==='killer'||!p.alive||!p.model.visible)continue;const d=state.position.distanceTo(p.model.position);if(d<dist){dist=d;best=id}}
  return best;
}
function aimedKiller(){
  const target=[...state.remote.entries()].find(([id,p])=>id!==socket.id&&p.role==='killer'&&p.alive);
  if(!target)return null;
  const dir=new THREE.Vector3();camera.getWorldDirection(dir);
  const to=target[1].model.position.clone().add(new THREE.Vector3(0,1.4,0)).sub(camera.position).normalize();
  return dir.dot(to)>.965?target[0]:null;
}
function interact(){
  if(state.status!=='playing'||!state.alive)return;
  if(state.role==='killer'){const target=nearestSurvivor();if(target)socket.emit('killer:attack',{targetId:target});else toast('Aproxima-te de um sobrevivente.');return}
  const o=nearestObjective();if(o){socket.emit('objective:complete',{id:o.id});return}
  toast('Não há nenhum objetivo suficientemente perto.');
}
function attackOrShoot(){
  if(state.status!=='playing'||!state.alive)return;
  if(state.role==='killer'){interact();return}
  const target=aimedKiller();socket.emit('weapon:fire',{targetId:target});gun.userData.recoilAt=performance.now();sound('shot');
}
function reload(){if(state.role==='survivor'&&state.status==='playing'){socket.emit('weapon:reload');sound('reload')}}
function flashlightToggle(){
  if(state.status!=='playing'||!state.alive)return;
  if(state.battery<=1&&!state.flashlightOn)return toast('Bateria da lanterna esgotada.');
  state.flashlightOn=!state.flashlightOn;flashlight.intensity=state.flashlightOn?4.5:0;
  toast(state.flashlightOn?'Lanterna ligada.':'Lanterna desligada.',1000);
}
function updateHealthHud(health=state.health,maxHealth=2){
  state.health=Math.max(0,Number(health)||0);
  state.maxHealth=maxHealth||2;
  const panel=$('#survivor-health');
  if(!panel)return;
  panel.classList.toggle('hidden',state.role!=='survivor'||state.status!=='playing'||!state.alive);
  $('#health-value').textContent=state.health+' / '+state.maxHealth;
  for(let i=1;i<=2;i++)$('#health-pip-'+i).classList.toggle('spent',i>state.health);
}
function flashDamage(){
  const flash=$('#damage-flash');
  flash.classList.remove('active');
  void flash.offsetWidth;
  flash.classList.add('active');
  state.damageShakeUntil=performance.now()+420;
  state.damageShakeStrength=.13;
}
function updateHudTimer(timer,enraged){
  const m=Math.floor(timer/60),s=timer%60;$('#timer').textContent=String(m).padStart(2,'0')+':'+String(s).padStart(2,'0');
  $('.hud-timer').classList.toggle('rage',!!enraged);
  $('#rage-label').textContent=enraged?'MODO ENRAIVECIDO':'CONTENÇÃO ESTÁVEL';
}
function feed(message){
  const line=document.createElement('div');line.className='feed-line';line.textContent=message;
  $('#feed').prepend(line);setTimeout(()=>line.remove(),5500);
}
function scare(){
  $('#jumpscare').classList.remove('hidden');sound('roar');
  setTimeout(()=>$('#jumpscare').classList.add('hidden'),1300);
}
function endGame(data){
  state.status='finished';state.canMove=false;document.exitPointerLock?.();
  $('#game-hud').classList.add('hidden');$('#mobile-controls').classList.add('hidden');
  $('#result-modal').classList.remove('hidden');
  const won=data.winner==='survivors';
  $('#result-title').innerHTML=won?'EQUIPA<br><em>SOBREVIVEU</em>':'A INSTALAÇÃO<br><em>CAIU.</em>';
  $('#result-copy').textContent=won?'O Pyrospinozino foi contido. A mostarda pode ser removida amanhã.':'O predador venceu. A equipa de limpeza pediu demissão.';
  const rows=(data.players||[]).sort((a,b)=>(b.kills*3+b.missions*2)-(a.kills*3+a.missions*2));
  $('#scoreboard').innerHTML='<div class="score-row header"><span>OPERADOR</span><span>ELIM.</span><span>MISS.</span><span>ESTADO</span></div>'+rows.map(p=>'<div class="score-row"><span>'+escapeHtml(p.name)+'</span><span>'+p.kills+'</span><span>'+p.missions+'</span><span>'+((p.alive)?'OK':'OUT')+'</span></div>').join('');
  $('#result-hint').textContent=state.room?.hostId===socket.id?'O anfitrião pode regressar ao lobby e iniciar outra ronda.':'À espera do anfitrião para regressar ao lobby.';
  $('#back-to-lobby').classList.toggle('hidden',state.room?.hostId!==socket.id);
}
function chatToggle(force){state.chatOpen=force??!state.chatOpen;$('#chat-panel').classList.toggle('hidden',!state.chatOpen);if(state.chatOpen)$('#chat-input').focus()}
function sendChat(event){event.preventDefault();const input=$('#chat-input'),message=input.value.trim();if(message)socket.emit('chat:send',{message});input.value='';input.focus()}
function avatarRead(){
  return {suitColor:$('#suit-color').value,trimColor:$('#trim-color').value,helmet:$('#helmet-type').value,outfit:$('#outfit-type').value,accessory:$('#accessory-type').value};
}
function avatarForm(){
  $('#suit-color').value=state.localAvatar.suitColor;$('#trim-color').value=state.localAvatar.trimColor;
  $('#helmet-type').value=state.localAvatar.helmet;$('#outfit-type').value=state.localAvatar.outfit;$('#accessory-type').value=state.localAvatar.accessory;
}
function settingsSave(){
  state.sensitivity=Number($('#sensitivity').value);state.volume=Number($('#volume').value)/100;
  const val={sensitivity:state.sensitivity,volume:Number($('#volume').value),quality:$('#graphics-quality').value};
  localStorage.setItem('pyro-settings',JSON.stringify(val));
  if(state.audio)state.audio.master.gain.setTargetAtTime(state.volume,state.audio.ctx.currentTime,.05);
  const ratio=val.quality==='low'?1:val.quality==='medium'?1.3:1.7;renderer.setPixelRatio(Math.min(devicePixelRatio||1,ratio));renderer.setSize(innerWidth,innerHeight);
  toast('Configurações guardadas.');
}
function floorHeight(x,z){
  if(x>8&&z>-5&&z<19)return 8;
  if(x<-8&&z<-7&&z<3)return 8;
  if(x>-26&&x<-9&&z>-1&&z<5)return Math.max(0,Math.min(8,(x+25)*.5));
  if(x>10&&x<18&&z>-10&&z<1)return Math.max(0,Math.min(8,(x-10)));
  return 0;
}
function waterAt(x,z){return (x>-9&&x<1&&z<-9&&z>-18)||(x>1&&x<10&&z>8&&z<18)}
function blocked(x,z,y){
  if(Math.abs(x)>28||z<-19||z>38)return true;
  const wall=(cx,cz,w,d)=>Math.abs(x-cx)<w/2&&Math.abs(z-cz)<d/2;
  if(wall(-12,-13,.8,13)||wall(-12,6,.8,10)||wall(12,12,.8,16)||wall(21,-4,17,.8))return true;
  if(wall(0,0,12,.8)&&y<7)return true;
  return false;
}
function movement(dt,now){
  const keys=state.keys;
  const forward=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0)-state.joy.y;
  const side=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0)+state.joy.x;
  const magnitude=Math.hypot(forward,side);state.moveMagnitude=magnitude;
  const sprint=(keys.has('ShiftLeft')||keys.has('ShiftRight')||state.joy.y<-.78)&&forward>0&&state.stamina>0&&!state.crouching;
  const crouch=keys.has('ControlLeft')||keys.has('ControlRight')||keys.has('KeyC');
  if(crouch&&!state.crouching&&sprint&&magnitude>.2)state.slideUntil=now+650;
  state.crouching=crouch;
  if(sprint&&magnitude>.1)state.stamina=Math.max(0,state.stamina-26*dt);else state.stamina=Math.min(100,state.stamina+18*dt);
  const slide=now<state.slideUntil;
  const baseSpeed=slide?12:sprint?8.2:crouch?2.5:5.1;
  const speed=baseSpeed*(state.role==='killer'?1.25:1)*(state.role==='killer'&&waterAt(state.position.x,state.position.z)?1.35:1);
  const fwd=new THREE.Vector3(-Math.sin(state.yaw),0,-Math.cos(state.yaw));
  const right=new THREE.Vector3(Math.cos(state.yaw),0,-Math.sin(state.yaw));
  const wish=new THREE.Vector3().addScaledVector(fwd,forward).addScaledVector(right,side);
  if(wish.lengthSq()>1)wish.normalize();
  const nextX=state.position.x+wish.x*speed*dt, nextZ=state.position.z+wish.z*speed*dt;
  const floorNow=floorHeight(state.position.x,state.position.z);
  if(!blocked(nextX,state.position.z,state.position.y))state.position.x=nextX;
  if(!blocked(state.position.x,nextZ,state.position.y))state.position.z=nextZ;
  const targetFloor=floorHeight(state.position.x,state.position.z);
  if(state.onGround&&targetFloor>state.position.y+.1)state.position.y=Math.min(targetFloor,state.position.y+speed*dt*.9);
  if(state.onGround&&targetFloor<state.position.y-.1&&state.position.y-targetFloor<1.6)state.position.y=targetFloor;
  if(state.onGround&&state.position.y<targetFloor)state.position.y=targetFloor;
  if(state.jumpQueued&&state.jumpCount<2){state.velocity.y=7.6;state.onGround=false;state.jumpCount++;state.jumpQueued=false;sound('jump')}
  state.velocity.y-=19*dt;state.position.y+=state.velocity.y*dt;
  const floor=floorHeight(state.position.x,state.position.z);
  if(state.position.y<=floor){state.position.y=floor;state.velocity.y=0;state.onGround=true;state.jumpCount=0}else state.onGround=false;
  state.position.x=THREE.MathUtils.clamp(state.position.x,-28,28);state.position.z=THREE.MathUtils.clamp(state.position.z,-18,36);
  camera.position.set(state.position.x,state.position.y+(state.crouching?1.05:1.62),state.position.z);
  camera.rotation.order='YXZ';camera.rotation.set(state.pitch,state.yaw,0);
  if(state.flashlightOn){state.battery=Math.max(0,state.battery-6*dt);if(state.battery===0){state.flashlightOn=false;flashlight.intensity=0;toast('Bateria da lanterna esgotada.')}}else state.battery=Math.min(100,state.battery+2.7*dt);
  $('#stamina-meter').style.width=state.stamina+'%';$('#stamina-number').textContent=Math.round(state.stamina)+'%';$('#battery-value').textContent=Math.round(state.battery)+'%';
  if(magnitude>.1&&state.onGround&&now-state.lastStep>(state.crouching?720:430)){state.lastStep=now;if(!state.crouching)sound('step')}
  const obj=state.role==='survivor'?nearestObjective():nearestSurvivor();
  $('#interaction-hint').classList.toggle('hidden',!obj);
  if(obj)$('#interaction-hint').textContent=state.role==='killer'?'[ CLIQUE ] ATACAR':'[ E ] '+obj.name.toUpperCase();
  if(now-state.lastSend>90){state.lastSend=now;socket.emit('player:move',{x:state.position.x,y:state.position.y,z:state.position.z,rotation:state.yaw})}
}
function keyDown(event){
  if(event.target instanceof HTMLInputElement||event.target instanceof HTMLTextAreaElement)return;
  state.keys.add(event.code);
  if(event.code==='Space'){event.preventDefault();state.jumpQueued=true}
  if(event.code==='KeyE')interact();
  if(event.code==='KeyF')flashlightToggle();
  if(event.code==='KeyR')reload();
  if(event.code==='KeyT')chatToggle();
  if(event.code==='Escape'&&state.chatOpen)chatToggle(false);
}
function keyUp(event){state.keys.delete(event.code)}
document.addEventListener('keydown',keyDown);document.addEventListener('keyup',keyUp);
renderer.domElement.addEventListener('click',()=>{if(state.status==='playing'&&!mobile()&&document.pointerLockElement!==renderer.domElement)renderer.domElement.requestPointerLock?.()});
document.addEventListener('mousemove',e=>{if(document.pointerLockElement===renderer.domElement&&state.canMove){state.yaw-=e.movementX*.002*state.sensitivity;state.pitch-=e.movementY*.002*state.sensitivity;state.pitch=THREE.MathUtils.clamp(state.pitch,-1.45,1.45)}});
let touchLook=null;
renderer.domElement.addEventListener('pointerdown',e=>{if(!mobile()||state.status!=='playing'||e.clientX<innerWidth*.32)return;touchLook={x:e.clientX,y:e.clientY,id:e.pointerId};renderer.domElement.setPointerCapture?.(e.pointerId)});
renderer.domElement.addEventListener('pointermove',e=>{if(!touchLook||touchLook.id!==e.pointerId)return;state.yaw-=(e.clientX-touchLook.x)*.006*state.sensitivity;state.pitch-=(e.clientY-touchLook.y)*.006*state.sensitivity;state.pitch=THREE.MathUtils.clamp(state.pitch,-1.4,1.4);touchLook={x:e.clientX,y:e.clientY,id:e.pointerId}});
const joystick=$('#joystick'),knob=$('#joystick-knob');
joystick.addEventListener('pointerdown',e=>{e.preventDefault();state.joy.active=true;state.joy.id=e.pointerId;joystick.setPointerCapture(e.pointerId)});
joystick.addEventListener('pointermove',e=>{if(!state.joy.active||e.pointerId!==state.joy.id)return;const r=joystick.getBoundingClientRect(),dx=(e.clientX-(r.left+r.width/2))/(r.width*.38),dy=(e.clientY-(r.top+r.height/2))/(r.height*.38);state.joy.x=THREE.MathUtils.clamp(dx,-1,1);state.joy.y=THREE.MathUtils.clamp(dy,-1,1);knob.style.transform='translate('+state.joy.x*28+'px,'+state.joy.y*28+'px)'});
function joyEnd(){state.joy.active=false;state.joy.x=0;state.joy.y=0;knob.style.transform=''}
joystick.addEventListener('pointerup',joyEnd);joystick.addEventListener('pointercancel',joyEnd);
$('#mobile-jump').addEventListener('pointerdown',e=>{e.preventDefault();state.jumpQueued=true});
$('#mobile-crouch').addEventListener('pointerdown',e=>{e.preventDefault();state.keys.add('KeyC')});
$('#mobile-crouch').addEventListener('pointerup',()=>state.keys.delete('KeyC'));
$('#mobile-crouch').addEventListener('pointercancel',()=>state.keys.delete('KeyC'));
$('#mobile-fire').addEventListener('pointerdown',e=>{e.preventDefault();attackOrShoot()});
$('#mobile-interact').addEventListener('pointerdown',e=>{e.preventDefault();interact()});
renderer.domElement.addEventListener('mousedown',e=>{if(e.button===0&&state.status==='playing'&&!mobile())attackOrShoot()});

$('#open-play').addEventListener('click',()=>{audioInit();menuOnly('play-menu');socket.emit('rooms:list')});
$('#open-avatar').addEventListener('click',()=>{avatarForm();menuOnly('avatar-menu')});
$('#open-settings').addEventListener('click',()=>menuOnly('settings-menu'));
$$('[data-back]').forEach(b=>b.addEventListener('click',()=>menuOnly(b.dataset.back)));
$('#create-room').addEventListener('click',createRoom);
$('#refresh-rooms').addEventListener('click',()=>socket.emit('rooms:list'));
$('#join-code').addEventListener('click',()=>joinRoom($('#room-code').value));
$('#room-code').addEventListener('keydown',e=>{if(e.key==='Enter')joinRoom(e.target.value)});
$('#room-code').addEventListener('input',e=>e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6));
$('#start-game').addEventListener('click',()=>{audioInit();socket.emit('game:start')});
$('#leave-room').addEventListener('click',()=>{socket.emit('room:leave');state.status='menu';state.room=null;state.canMove=false;state.remote.forEach((v)=>scene.remove(v.model));state.remote.clear();$('#lobby-panel').classList.add('hidden');menuOnly('home-menu')});
$('#save-avatar').addEventListener('click',()=>{state.localAvatar=avatarRead();localStorage.setItem('pyro-avatar',JSON.stringify(state.localAvatar));socket.emit('avatar:update',state.localAvatar);toast('Equipamento guardado.');menuOnly('home-menu')});
$('#save-settings').addEventListener('click',settingsSave);
$('#sensitivity').addEventListener('input',e=>$('#sensitivity-value').textContent=Number(e.target.value).toFixed(1)+'×');
$('#volume').addEventListener('input',e=>$('#volume-value').textContent=e.target.value+'%');
$('#open-chat').addEventListener('click',()=>chatToggle());
$('#chat-form').addEventListener('submit',e=>{e.preventDefault();const input=$('#chat-input'),message=input.value.trim();if(message)socket.emit('chat:send',{message});input.value='';input.focus()});
$('#back-to-lobby').addEventListener('click',()=>socket.emit('game:back-lobby'));

socket.on('connect',()=>{state.selfId=socket.id;$('#loading-note').style.opacity=0;socket.emit('rooms:list')});
socket.on('disconnect',()=>toast('Ligação interrompida. A tentar reconectar...'));
socket.on('connect_error',()=>toast('Não foi possível ligar ao servidor.'));
socket.on('rooms:list',updateRoomList);
socket.on('room:state',roomState);
socket.on('game:error',toast);
socket.on('game:started',room=>{roomState(room);showGame();toast(state.role==='killer'?'És o predador. Caça.':'Sobrevive. Completa os objetivos.');});
socket.on('world:snapshot',snap=>{
  updateHudTimer(snap.timer,snap.enraged);
  syncPlayers(snap.players||[]);
  if(state.room){state.room.players=snap.players;state.room.timer=snap.timer;state.room.enraged=snap.enraged}
});
socket.on('game:rage',()=>{updateHudTimer(60,true);sound('rage');feed('MODO ENRAIVECIDO — o predador está mais perigoso!')});
socket.on('objective:completed',data=>{const o=state.activeObjectives.find(x=>x.id===data.id);if(o)o.complete=true;objectiveUI();updateHudTimer(data.timer,data.enraged);sound('objective');feed(data.by+' concluiu '+data.name+' (−'+(data.enraged?10:30)+'s)')});
socket.on('player:hit',data=>{
  const victim=state.remote.get(data.playerId);
  if(victim){victim.model.userData.hitUntil=performance.now()+430;state.particles.push(createMustardBurst(scene,victim.model.position.clone(),18))}
  if(data.playerId===socket.id){updateHealthHud(data.health,data.maxHealth);flashDamage();sound('hurt');feed('Levaste um golpe! Integridade: '+data.health+'/'+data.maxHealth+'.')}
  else feed(data.playerName+' levou um golpe ('+data.health+'/'+data.maxHealth+').');
});
socket.on('killer:swipe',data=>{
  const attacker=state.remote.get(data.killerId);
  if(attacker?.model.userData.kind==='killer'){
    attacker.model.userData.attackStart=performance.now();
    attacker.model.userData.attackUntil=performance.now()+(data.duration||650);
  }
  if(data.killerId===socket.id){state.killerSwipeStart=performance.now();sound('claw')}
});
socket.on('killer:attack-result',data=>{
  if(!data.ok){if(data.reason)toast(data.reason,2200);return}
  toast('Golpe confirmado em '+data.targetName+'.',1200);
});
socket.on('player:down',data=>{
  const p=state.remote.get(data.playerId);if(p){p.alive=false;createMustardBurst(scene,p.model.position.clone(),50);p.model.visible=false}
  updateHudTimer(data.timer,data.enraged);feed(data.playerName+' foi eliminado — +'+data.bonus+'s de mostarda.');
  
});
socket.on('player:eliminated',data=>{state.health=0;updateHealthHud(0,2);state.alive=false;state.canMove=false;scare();createMustardBurst(scene,state.position.clone(),90);feed('Foste apanhado por '+data.killer+'.')});
socket.on('killer:stunned',data=>{sound('stun');feed('PYROSPINOZINO ATORDOADO — 10 SEGUNDOS!');const p=state.remote.get(data.killerId);if(p){p.model.rotation.z=Math.PI*.08;p.model.userData.stunnedUntil=data.until}});
socket.on('weapon:result',data=>{if(data.ammo!==undefined){state.ammo=data.ammo;$('#ammo-value').textContent=state.ammo+' / 6'}if(data.hit)toast('ACERTO! Predador atordoado 10 segundos.');else if(data.reason)toast(data.reason);if(data.reloaded)toast('Revólver recarregado.')});
socket.on('weapon:reloading',()=>feed('A recarregar o revólver...'));
socket.on('combat:feed',feed);
socket.on('chat:message',data=>{const line=document.createElement('div');line.className='chat-message';const b=document.createElement('b');b.textContent=data.name+': ';line.append(b,document.createTextNode(data.message));$('#chat-messages').append(line);$('#chat-messages').scrollTop=$('#chat-messages').scrollHeight});
socket.on('game:ended',endGame);

function animate(now){
  requestAnimationFrame(animate);
  animateEnvironment(scene,now/1000);
  const dt=Math.min(.05,Math.max(.001,(now-(state.lastFrame||now))/1000));state.lastFrame=now;
  if(state.canMove&&state.status==='playing'&&state.alive)movement(dt,now);
  else if(state.canMove&&state.status==='lobby') {
    // The staging room is freely explorable before the host starts the round.
    state.position.x=THREE.MathUtils.clamp(state.position.x,-9,9);
    state.position.z=THREE.MathUtils.clamp(state.position.z,24,36);
    const f=new THREE.Vector3(-Math.sin(state.yaw),0,-Math.cos(state.yaw)),r=new THREE.Vector3(Math.cos(state.yaw),0,-Math.sin(state.yaw));
    const dx=(state.keys.has('KeyD')?1:0)-(state.keys.has('KeyA')?1:0)+state.joy.x;
    const dz=(state.keys.has('KeyW')?1:0)-(state.keys.has('KeyS')?1:0)-state.joy.y;
    state.position.addScaledVector(f,dz*4.5*dt);state.position.addScaledVector(r,dx*4.5*dt);
    camera.position.set(state.position.x,1.62,state.position.z);camera.rotation.order='YXZ';camera.rotation.set(state.pitch,state.yaw,0);
    if(now-state.lastSend>100){state.lastSend=now;socket.emit('player:move',{x:state.position.x,y:0,z:state.position.z,rotation:state.yaw})}
  }
  for(const [id,p] of state.remote){
    if(id===socket.id&&state.status==='playing')continue;
    p.model.position.lerp(p.target,Math.min(1,dt*12));
    const moving=p.model.position.distanceTo(p.target)>.06;
    animateCharacter(p.model,now/1000,moving);
    if(p.model.userData.stunnedUntil>Date.now()){p.model.rotation.z=Math.sin(now*.04)*.18;p.model.rotation.x=Math.sin(now*.03)*.12}
    else if(p.role==='killer')p.model.rotation.z=0;
  }
  if(state.role==='killer'&&state.status==='playing'&&state.alive){
    const t=(now-state.killerSwipeStart)/650;
    if(state.killerSwipeStart&&t>=0&&t<1){
      claws.rotation.x=t<.28?-0.72*(t/.28):t<.62?-0.72+1.9*((t-.28)/.34):1.18*(1-(t-.62)/.38);
      claws.position.z=-.12*Math.sin(Math.PI*t);
    }else{claws.rotation.x=0;claws.position.z=0}
  }
  if(state.role==='survivor'){
    const recoil=gun.userData.recoilAt?Math.max(0,1-(now-gun.userData.recoilAt)/170):0;
    gun.position.z=-.18*recoil;
    gun.rotation.x=.22*recoil;
  }
  if(state.status==='playing'&&state.canMove){
    const bob=state.moveMagnitude>.08?Math.sin(now*.012)*(state.role==='killer'?.075:.035):Math.sin(now*.002)*.008;
    camera.position.y=state.position.y+(state.crouching?1.05:1.62)+bob;
    if(now<state.damageShakeUntil){
      const shake=(state.damageShakeUntil-now)/420;
      camera.rotation.z=Math.sin(now*.075)*state.damageShakeStrength*shake;
      camera.rotation.x=state.pitch+Math.sin(now*.09)*.04*shake;
    }else{camera.rotation.z=0;camera.rotation.x=state.pitch}
  }
  tickParticles(state.particles,dt);
  renderer.render(scene,camera);
}
function addMustard(position,count=36){state.particles.push(createMustardBurst(scene,position,count))}
const oldCreate=createMustardBurst;
socket.on('player:down',d=>{});
requestAnimationFrame(animate);

window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
$('#mobile-controls').classList.toggle('hidden',!mobile());
toast('Instalação pronta. Entra numa sala com pelo menos 2 jogadores.',4200);
