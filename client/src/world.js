import * as THREE from 'three';

const mats = new Map();
function mat(color, extra = {}) {
  const key = String(color) + JSON.stringify(extra);
  if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.88, ...extra }));
  return mats.get(key);
}
function cube(parent, x, y, z, sx, sy, sz, color, extra = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat(color, extra));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
function light(scene, x, y, z, color = 0xffb05b, power = 1.4) {
  const lamp = new THREE.PointLight(color, power, 14);
  lamp.position.set(x, y, z);
  scene.add(lamp);
  cube(scene, x, y + .24, z, .6, .16, .6, 0xffd18a, { emissive: 0xff9d42, emissiveIntensity: .6 });
}

export function createScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x080e13);
  scene.fog = new THREE.FogExp2(0x080e13, .009);
  const camera = new THREE.PerspectiveCamera(76, innerWidth / innerHeight, .1, 180);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.7));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  document.querySelector('#game-canvas').appendChild(renderer.domElement);
  scene.add(new THREE.HemisphereLight(0xa6c0c6, 0x221b18, 1.3));
  const sun = new THREE.DirectionalLight(0xffd4a0, 1.25);
  sun.position.set(-18, 28, 12);
  sun.castShadow = true;
  scene.add(sun);
  buildLab(scene);
  return { scene, camera, renderer };
}

function buildLab(scene) {
  const wall = 0x303b40;
  const edge = 0x59666a;
  cube(scene, 0, -.55, 0, 62, 1, 42, 0x252e34);
  for (let x = -28; x <= 28; x += 4) {
    for (let z = -18; z <= 18; z += 4) cube(scene, x, .01, z, 3.92, .04, 3.92, ((x + z) / 4) % 2 ? 0x303c42 : 0x354148);
  }
  cube(scene, -30, 4, 0, 1, 8, 40, wall);
  cube(scene, 30, 4, 0, 1, 8, 40, wall);
  cube(scene, 0, 4, -20, 60, 8, 1, wall);
  cube(scene, -23, 4, 20, 14, 8, 1, wall);
  cube(scene, 23, 4, 20, 14, 8, 1, wall);
  cube(scene, -12, 3.5, -13, .7, 7, 13, edge);
  cube(scene, -12, 3.5, 6, .7, 7, 10, edge);
  cube(scene, 12, 3.5, 12, .7, 7, 16, edge);
  cube(scene, 21, 3.5, -4, 17, 7, .7, edge);
  cube(scene, 0, 7.8, -8, 22, .55, 22, 0x3e4a50);
  cube(scene, 19, 7.8, 7, 22, .55, 24, 0x3e4a50);
  cube(scene, 0, 7.8, -18, 16, .55, 4, 0x3e4a50);
  cube(scene, 0, 7.8, -2, 16, .55, 4, 0x3e4a50);
  // Walkable stairs and a maintenance ramp connect both floors.
  for (let i = 0; i < 16; i++) cube(scene, -25 + i, .28 + i * .5, 2, 1.1, .55 + i * .04, 5, i % 2 ? 0x536067 : 0x46535a);
  const ramp = cube(scene, 14, 4.3, -4, 8, .45, 12, 0x67747a);
  ramp.rotation.z = -.36;
  cube(scene, 20, 9.8, -8, 7, .6, 5, 0x56646b);
  cube(scene, 16, 10.5, -12, 3, .5, 3, 0xe9a52d);
  cube(scene, 23, 11.2, -15, 3, .5, 3, 0x56646b);
  const water = mat(0x286d76, { transparent: true, opacity: .48, roughness: .25 });
  const poolA = new THREE.Mesh(new THREE.BoxGeometry(10, .1, 8), water);
  poolA.position.set(-21, .12, -12); scene.add(poolA);
  const poolB = new THREE.Mesh(new THREE.BoxGeometry(8, .1, 10), water);
  poolB.position.set(23, .12, 12); scene.add(poolB);
  for (const [x,y,z,sx,sy,sz,c] of [
    [-7,1.4,-8,3,2.8,3,0x58646a],[-2,1,-12,4,2,2,0x4b595f],[7,1.2,8,3,2.4,3,0x5d686c],
    [24,1.2,-13,3,2.4,3,0x4c5a60],[-25,1.2,7,4,2.4,2,0x536168],[5,1.1,-2,3,2.2,2,0x536168],
    [-18,9,-4,3,2.2,3,0x5b666c],[23,9,2,3,2.2,3,0x536168]
  ]) cube(scene,x,y,z,sx,sy,sz,c);
  // Mission stations are bright, recognisable voxel landmarks.
  const generator = new THREE.Group(); generator.position.set(-18,0,12);
  cube(generator,0,1,0,1.8,2,1.5,0x4f5c62);
  cube(generator,0,2.15,-.05,1.2,.2,1,0xe4aa35,{emissive:0xb36a12,emissiveIntensity:.4});
  cube(generator,.97,1.2,0,.18,.9,.18,0x51c4a0,{emissive:0x2da77e,emissiveIntensity:.55});
  scene.add(generator);
  const terminal = new THREE.Group(); terminal.position.set(16,8.35,8);
  cube(terminal,0,.8,0,1.25,1.6,.65,0x202d34);
  cube(terminal,0,1.05,-.36,.9,.62,.08,0x38c7b1,{emissive:0x168e8a,emissiveIntensity:1});
  cube(terminal,0,.18,0,1.6,.2,1,0x59666c); scene.add(terminal);
  cube(scene,20,3.5,-13,.7,7,5,0x56636a);
  for(let y=.5;y<7;y+=.85) cube(scene,19.55,y,-13,.16,.14,4.8,0xe4ac36);
  cube(scene,21,1.2,-13,1.8,2.4,1,0x24343a);
  cube(scene,21,2.3,-13.1,1.05,.45,.2,0x42c7aa,{emissive:0x1c8972,emissiveIntensity:.9});
  for(let i=0;i<8;i++) cube(scene,-28+i*1.6,.04,18.9,.9,.04,.24,0xe9a52d);
  for(const x of [-24,-8,8,24]) { cube(scene,x,7.1,-17,.25,.3,5,0x9aa3a0); light(scene,x,6.7,-16); light(scene,x,6.7,14,0xffb05b,.9); }
  // Fire stairs handrails and two-floor lobby staging platform.
  for(const x of [-28,-22,22,28]) cube(scene,x,9.1,0,.18,1.2,34,0x879497);
  cube(scene,0,-.12,30,19,.3,13,0x26373e);
  cube(scene,0,.55,23.8,17,1.1,.35,0x536168);
  cube(scene,0,3.3,23.6,8.5,1.1,.28,0x17252b);
  cube(scene,-3.1,3.28,23.42,1.1,.28,.1,0xff603a,{emissive:0xa82f16,emissiveIntensity:.45});
  light(scene,-8,4,28,0x45bba7,1.5); light(scene,8,4,28,0x45bba7,1.5);
}

function limb(parent,x,y,z,color,w=.28,h=.7,d=.28) {
  const group = new THREE.Group(); group.position.set(x,y,z); parent.add(group);
  cube(group,0,-h*.42,0,w,h,d,color); return group;
}
export function createSurvivor(avatar={}) {
  const root = new THREE.Group();
  const suit = avatar.suitColor || '#e34b20';
  const trim = avatar.trimColor || '#f2c94c';
  const left = limb(root,-.23,.83,0,suit,.25,.78,.3);
  const right = limb(root,.23,.83,0,suit,.25,.78,.3);
  cube(root,-.23,.11,.03,.34,.22,.48,0x20292d); cube(root,.23,.11,.03,.34,.22,.48,0x20292d);
  cube(root,0,1.25,0,.9,.85,.5,suit); cube(root,0,1.62,-.02,.72,.13,.54,trim);
  const armL=limb(root,-.62,1.55,0,suit,.24,.78,.28), armR=limb(root,.62,1.55,0,suit,.24,.78,.28);
  cube(root,0,2,0,.58,.52,.52,suit);
  cube(root,0,2.07,0,.7,.52,.68,avatar.helmet==='bucket'?0xc3c9c6:0x26353b);
  if(avatar.helmet==='respirator') cube(root,0,1.92,-.38,.36,.22,.16,0x9aa9a5);
  else cube(root,0,2.07,-.35,.52,.2,.08,0x5cc5d4,{emissive:0x164c62,emissiveIntensity:.5});
  if(avatar.outfit==='armoured') cube(root,0,1.28,-.29,.86,.52,.12,0x56646c);
  if(avatar.outfit==='hazmat') cube(root,0,1.3,-.29,1,.28,.12,0xe1b844);
  if(avatar.accessory==='oxygen') { cube(root,-.17,1.31,.56,.16,.68,.16,0xc3c9c6); cube(root,.17,1.31,.56,.16,.68,.16,0xc3c9c6); }
  else if(avatar.accessory==='lamp') cube(root,.25,2.42,0,.2,.12,.22,0xe9ce70,{emissive:0xf3dd83,emissiveIntensity:1});
  else if(avatar.accessory!=='none') cube(root,0,1.28,.36,.68,.78,.32,0x303c42);
  root.userData={kind:'survivor',limbs:[left,right,armL,armR]};
  return root;
}
export function createPyrospinozino() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const red=0x9d302a, orange=0xe65a27, gold=0xffa43a, dark=0x422923;
  cube(body,0,1.72,0,1.65,1.28,2.5,red); cube(body,0,1.85,-.35,1.82,.72,1.5,orange);
  for(const side of [-1,1]) for(let i=0;i<7;i++) cube(body,side*(.78+(i%2)*.08),1.5+(i%3)*.22,-.95+i*.34,.25,.42,.32,i%2?orange:gold);
  cube(body,0,2.18,-1.18,.9,.95,1.15,orange); cube(body,0,2.2,-1.95,.78,.55,1.05,0x9b4431);
  cube(body,0,1.92,-2.02,.72,.22,.98,dark); cube(body,0,2.34,-2.63,.72,.26,.48,gold);
  for(const side of [-1,1]) { cube(body,side*.39,2.4,-1.76,.16,.17,.2,0xffdf5c,{emissive:0xffa11b,emissiveIntensity:1.4}); cube(body,side*.43,2.15,-2.28,.12,.1,.16,0x201c1a); }
  for(let i=0;i<9;i++) { const z=.8-i*.31, h=.9+Math.sin(i/8*Math.PI)*1.35; cube(body,0,2.38+h*.48,z,.22,h,.25,i%2?0x9e2d29:0xd64b2d); }
  for(let i=0;i<6;i++) { cube(body,0,1.65-i*.11,1.25+i*.48,.9-i*.12,.65-i*.08,.8,i%2?red:orange); }
  const arms=[],legs=[];
  for(const side of [-1,1]) {
    const arm=new THREE.Group(); arm.position.set(side*.88,1.98,-.5); body.add(arm); arms.push(arm);
    cube(arm,side*.16,-.38,-.12,.42,.92,.42,red); cube(arm,side*.24,-.82,-.25,.5,.2,.52,dark);
    for(let i=0;i<3;i++) cube(arm,side*(.06+i*.18),-1.22,-.53,.13,.65,.14,0xe8d6a1);
    const leg=new THREE.Group(); leg.position.set(side*.53,1.2,.55); body.add(leg); legs.push(leg);
    cube(leg,0,-.5,0,.62,1.15,.7,red); cube(leg,side*.1,-1,-.26,.75,.28,.9,dark);
    for(let i=0;i<3;i++) cube(leg,(i-1)*.22+side*.1,-1.12,-.62,.12,.13,.32,gold);
  }
  root.scale.setScalar(1.05);
  root.userData={kind:'killer',body,arms,legs,attackUntil:0};
  return root;
}
export function animateCharacter(model,time,moving=false) {
  const d=model?.userData; if(!d)return;
  const wave=Math.sin(time*(moving?9:2.2)), amount=moving?1:.12;
  if(d.kind==='survivor') { const [l,r,a,b]=d.limbs; l.rotation.x=wave*.48*amount; r.rotation.x=-wave*.48*amount; a.rotation.x=-wave*.34*amount; b.rotation.x=wave*.34*amount; }
  if(d.kind==='killer') {
    d.body.position.y=Math.abs(wave)*.08;
    d.arms[0].rotation.x=wave*.12*amount; d.arms[1].rotation.x=-wave*.12*amount;
    d.legs[0].rotation.x=wave*.38*amount; d.legs[1].rotation.x=-wave*.38*amount;
    if(d.attackUntil && performance.now()<d.attackUntil) d.arms.forEach(a=>a.rotation.x=-1.05);
    else d.attackUntil=0;
  }
}
export function createMustardBurst(scene,position,count=34) {
  const group=new THREE.Group(); group.position.copy(position);
  const yellow=mat(0xe4c52f,{roughness:.58,emissive:0x75600a,emissiveIntensity:.14});
  for(let i=0;i<count;i++) {
    const size=.08+Math.random()*.18, p=new THREE.Mesh(new THREE.BoxGeometry(size,size,size),yellow);
    p.position.set((Math.random()-.5)*1.8,Math.random()*1.8,(Math.random()-.5)*1.8);
    p.userData.velocity=new THREE.Vector3((Math.random()-.5)*4,2+Math.random()*4,(Math.random()-.5)*4);
    group.add(p);
  }
  group.userData.createdAt=performance.now(); scene.add(group); return group;
}
export function tickParticles(particles,delta) {
  const now=performance.now();
  for(let i=particles.length-1;i>=0;i--) {
    const g=particles[i],age=(now-g.userData.createdAt)/1000;
    if(age>1.8) { g.parent?.remove(g); particles.splice(i,1); continue; }
    g.children.forEach(p=>{p.position.addScaledVector(p.userData.velocity,delta);p.userData.velocity.y-=8*delta;p.rotation.x+=delta*4;p.rotation.z+=delta*3;});
  }
}
