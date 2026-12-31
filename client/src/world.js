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
  scene.fog = new THREE.FogExp2(0x080e13, .0075);
  const camera = new THREE.PerspectiveCamera(76, innerWidth / innerHeight, .1, 200);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.7));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  document.querySelector('#game-canvas').appendChild(renderer.domElement);
  scene.add(new THREE.HemisphereLight(0xb4d0d5, 0x171719, 1.1));
  const sun = new THREE.DirectionalLight(0xffd5aa, 1.65);
  sun.position.set(-18, 30, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -38; sun.shadow.camera.right = 38;
  sun.shadow.camera.top = 30; sun.shadow.camera.bottom = -30;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 90;
  sun.shadow.bias = -.00018;
  sun.shadow.normalBias = .025;
  scene.add(sun);
  const alarmA = new THREE.PointLight(0xff392c, 1.2, 22, 2);
  alarmA.position.set(-24, 5.2, -15); scene.add(alarmA);
  const alarmB = new THREE.PointLight(0x31a9a0, .9, 20, 2);
  alarmB.position.set(23, 5.2, 15); scene.add(alarmB);
  const alarmC = new THREE.PointLight(0xff8a35, .7, 18, 2);
  alarmC.position.set(0, 5.8, 0); scene.add(alarmC);
  scene.userData.moodLights = [alarmA, alarmB, alarmC];
  buildLab(scene);
  buildAtmosphere(scene);
  return { scene, camera, renderer };
}

function buildAtmosphere(scene) {
  const count = 150;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - .5) * 54;
    positions[i * 3 + 1] = Math.random() * 13 + .2;
    positions[i * 3 + 2] = (Math.random() - .5) * 38;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const dust = new THREE.Points(geometry, new THREE.PointsMaterial({
    color: 0xc3d7c8, size: .045, transparent: true, opacity: .24, depthWrite: false, sizeAttenuation: true
  }));
  scene.add(dust);
  scene.userData.dust = { dust, base: positions.slice(), count };
}

export function animateEnvironment(scene, time) {
  for (let i = 0; i < (scene.userData.moodLights || []).length; i++) {
    const lamp = scene.userData.moodLights[i];
    const pulse = .82 + Math.sin(time * (2.1 + i * .73) + i * 1.8) * .12;
    const flicker = Math.sin(time * (17 + i * 4) + i * 5) > .985 ? .35 : 1;
    lamp.intensity = (i === 0 ? 1.2 : i === 1 ? .9 : .7) * pulse * flicker;
  }
  const dust = scene.userData.dust;
  if (dust) {
    const values = dust.dust.geometry.attributes.position.array;
    for (let i = 0; i < dust.count; i++) {
      values[i * 3 + 1] = dust.base[i * 3 + 1] + Math.sin(time * .35 + i * .7) * .12;
      values[i * 3] = dust.base[i * 3] + Math.sin(time * .18 + i) * .035;
    }
    dust.dust.geometry.attributes.position.needsUpdate = true;
  }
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
  // Extra industrial detail: overhead conduits, vents, cable trays and warning lights.
  for (const [x, z, length] of [[-25,-8,18],[-8,-17,18],[8,17,18],[25,0,24]]) {
    cube(scene, x, 6.45, z, .36, .36, length, 0x26373d);
    cube(scene, x, 6.7, z, .12, .12, length, 0x829092);
    for (let k = -Math.floor(length / 2) + 1; k < Math.floor(length / 2); k += 3) {
      cube(scene, x, 6.1, z + k, .58, .12, .16, 0x59666b);
    }
  }
  for (const [x, z, width] of [[-26,-18,3.8],[-4,-18,4.8],[18,-18,4.8],[26,18,3.8],[-26,10,3.8]]) {
    cube(scene, x, 2.6, z, width, 1.5, .28, 0x1b282e);
    cube(scene, x, 2.6, z - .17, width - .35, 1.05, .06, 0x32434a);
    for (let k = -2; k <= 2; k++) cube(scene, x + k * .52, 2.6, z - .22, .08, .9, .06, 0x718186);
    cube(scene, x, 3.48, z - .2, width, .08, .08, 0x9aa8a6);
  }
  for (const [x, z] of [[-28,-17],[-28,17],[28,-17],[28,17],[-14,-18],[14,18]]) {
    cube(scene, x, 1.25, z, .22, 2.5, .22, 0x6d7a7c);
    cube(scene, x, 2.55, z, .52, .16, .52, 0xff6a38, { emissive: 0xd83220, emissiveIntensity: .85 });
  }
  // Painted hazard chevrons around the containment gate.
  for (let i = 0; i < 10; i++) {
    const stripe = cube(scene, 18.9 + (i % 2) * .32, .055, -15.5 + Math.floor(i / 2) * .78, .22, .035, .56,
      i % 2 ? 0x202c30 : 0xe7a62e);
    stripe.rotation.y = -.45;
  }
  // Auxiliary consoles make the rooms feel occupied rather than empty boxes.
  for (const [x, z, color] of [[-8,15,0x39b8a5],[8,-14,0xe7a62e],[26,4,0xe35b39],[-25,-2,0x39b8a5]]) {
    const console = new THREE.Group(); console.position.set(x, 0, z);
    cube(console, 0, .85, 0, 1.35, 1.7, .8, 0x26343a);
    cube(console, 0, 1.35, -.43, 1.05, .64, .06, 0x0d1b20);
    cube(console, 0, 1.35, -.48, .82, .42, .035, color, { emissive: color, emissiveIntensity: .55 });
    cube(console, 0, .08, 0, 1.55, .16, 1, 0x46565c);
    for (let n = 0; n < 3; n++) cube(console, -.42 + n * .42, .98, -.49, .12, .08, .04, n === 1 ? 0xffc15d : 0x79c6ae, { emissive: 0x245d50, emissiveIntensity: .45 });
    scene.add(console);
    const glow = new THREE.PointLight(color, .35, 5, 2); glow.position.set(x, 1.8, z - .8); scene.add(glow);
  }
  // Floor reflectors and maintenance lamps add depth to the long corridors.
  for (const x of [-18, -6, 6, 18]) {
    cube(scene, x, .09, -18.7, 1.25, .08, .18, 0x1d292d);
    cube(scene, x, .14, -18.72, .62, .035, .07, 0x4ab7a2, { emissive: 0x1c8972, emissiveIntensity: .7 });
    cube(scene, x, .09, 18.7, 1.25, .08, .18, 0x1d292d);
    cube(scene, x, .14, 18.72, .62, .035, .07, 0xe5a33b, { emissive: 0xa96017, emissiveIntensity: .7 });
  }
}

function limb(parent, x, y, z, color, w = .28, h = .7, d = .28) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  parent.add(group);
  cube(group, 0, -h * .42, 0, w, h, d, color);
  return group;
}

export function createSurvivor(avatar={}) {
  const root = new THREE.Group();
  const suit = avatar.suitColor || '#e34b20';
  const trim = avatar.trimColor || '#f2c94c';
  const dark = 0x202a30;
  const left = limb(root, -.24, .86, 0, suit, .27, .82, .32);
  const right = limb(root, .24, .86, 0, suit, .27, .82, .32);
  cube(root, -.24, .12, -.04, .38, .24, .55, dark);
  cube(root, .24, .12, -.04, .38, .24, .55, dark);
  cube(root, -.24, .045, -.2, .4, .08, .7, 0x11191e);
  cube(root, .24, .045, -.2, .4, .08, .7, 0x11191e);
  cube(root, 0, .87, .04, .88, .18, .58, dark);
  cube(root, 0, 1.28, 0, .98, .86, .58, suit);
  cube(root, 0, 1.63, -.32, .72, .18, .12, trim);
  cube(root, 0, 1.1, -.31, .76, .2, .08, 0x29383e);
  const armL = limb(root, -.66, 1.55, 0, suit, .28, .82, .32);
  const armR = limb(root, .66, 1.55, 0, suit, .28, .82, .32);
  cube(root, -.69, 1.2, -.12, .38, .23, .42, trim);
  cube(root, .69, 1.2, -.12, .38, .23, .42, trim);
  cube(root, -.65, .95, -.12, .22, .2, .22, 0xd6c6a0);
  cube(root, .65, .95, -.12, .22, .2, .22, 0xd6c6a0);
  cube(root, 0, 2, 0, .62, .56, .56, suit);
  cube(root, 0, 2.08, 0, .76, .55, .7, avatar.helmet === 'bucket' ? 0xc3c9c6 : 0x26353b);
  cube(root, 0, 2.08, -.38, .58, .2, .08, 0x55c6d3, { emissive: 0x164c62, emissiveIntensity: .9, metalness: .25 });
  cube(root, 0, 2.38, .08, .72, .12, .78, 0x17252b);
  if (avatar.helmet === 'respirator') {
    cube(root, 0, 1.9, -.42, .42, .24, .18, 0x9aa9a5, { metalness: .45 });
    for (let i = -1; i <= 1; i++) cube(root, i * .11, 1.9, -.53, .035, .12, .025, 0x26343a);
  }
  if (avatar.outfit === 'armoured') {
    cube(root, 0, 1.32, -.34, .94, .55, .16, 0x56646c, { metalness: .5 });
    cube(root, 0, 1.42, -.44, .36, .24, .07, 0x2d3b41);
  }
  if (avatar.outfit === 'hazmat') {
    cube(root, 0, 1.31, -.34, 1.04, .34, .16, 0xe1b844);
    cube(root, 0, 1.51, -.43, .52, .08, .04, 0x2e4140);
  }
  if (avatar.accessory === 'oxygen') {
    cube(root, -.22, 1.3, .42, .2, .72, .22, 0xc3c9c6, { metalness: .55 });
    cube(root, .22, 1.3, .42, .2, .72, .22, 0xc3c9c6, { metalness: .55 });
    cube(root, 0, 1.62, .48, .5, .12, .12, 0x35474d);
  } else if (avatar.accessory === 'lamp') {
    cube(root, .28, 2.42, 0, .22, .14, .22, 0xe9ce70, { emissive: 0xf3dd83, emissiveIntensity: 1.4 });
  } else if (avatar.accessory !== 'none') {
    cube(root, 0, 1.28, .4, .7, .8, .36, 0x303c42);
    cube(root, 0, 1.58, .59, .48, .12, .05, trim);
  }
  root.userData = { kind: 'survivor', limbs: [left, right, armL, armR], hitUntil: 0 };
  return root;
}

export function createPyrospinozino() {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const red = 0x8e2826, orange = 0xe65a27, gold = 0xffa43a, dark = 0x351e1c;
  cube(body, 0, 1.68, 0, 1.9, 1.38, 2.65, red);
  cube(body, 0, 1.84, -.32, 2.02, .72, 1.58, orange);
  cube(body, 0, 1.34, -.22, 1.58, .28, 1.65, dark);
  for (const side of [-1, 1]) {
    cube(body, side * .99, 1.72, -.2, .22, .76, 1.68, dark);
    for (let i = 0; i < 7; i++) {
      cube(body, side * (1.01 + (i % 2) * .06), 1.45 + (i % 3) * .24, -.95 + i * .34, .28, .46, .34, i % 2 ? orange : gold);
    }
  }
  const neck = new THREE.Group(); neck.position.set(0, 2.05, -1.08); body.add(neck);
  cube(neck, 0, .08, -.42, 1.18, 1.08, 1.12, orange);
  cube(neck, 0, .08, -.95, .88, .75, .9, 0xa34130);
  cube(neck, 0, -.31, -1.18, .9, .18, .72, dark);
  const jaw = new THREE.Group(); jaw.position.set(0, -.3, -1.13); neck.add(jaw);
  cube(jaw, 0, -.1, -.32, .83, .2, .73, 0x4a2421);
  for (let i = 0; i < 5; i++) cube(jaw, -.32 + i * .16, .02, -.57, .09, .2, .1, 0xf1dfae);
  cube(neck, 0, .36, -1.4, .72, .16, .42, gold);
  for (const side of [-1, 1]) {
    cube(neck, side * .39, .23, -1.25, .15, .16, .18, 0xffe26b, { emissive: 0xffa11b, emissiveIntensity: 2 });
    cube(neck, side * .42, .02, -1.73, .1, .09, .12, 0x171718);
    cube(neck, side * .28, .65, -1.0, .16, .46, .16, 0xe6d4a0);
  }
  for (let i = 0; i < 9; i++) {
    const z = .8 - i * .31, h = .95 + Math.sin(i / 8 * Math.PI) * 1.25;
    cube(body, 0, 2.34 + h * .48, z, .25, h, .28, i % 2 ? 0x9e2d29 : 0xd64b2d);
  }
  const tail = new THREE.Group(); tail.position.set(0, 1.45, 1.15); body.add(tail);
  let tailParent = tail;
  for (let i = 0; i < 5; i++) {
    const segment = new THREE.Group(); segment.position.z = i === 0 ? .25 : .72; tailParent.add(segment);
    const width = .8 - i * .12, height = .62 - i * .085;
    cube(segment, 0, 0, .32, width, height, .82, i % 2 ? red : orange);
    cube(segment, 0, height * .58, .28, width * .42, .22, .52, i % 2 ? 0xa52d28 : gold);
    tailParent = segment;
  }
  const arms = [], legs = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(side * .98, 1.98, -.55); body.add(arm); arms.push(arm);
    cube(arm, side * .12, -.38, -.08, .46, .92, .48, red);
    cube(arm, side * .18, -.82, -.22, .54, .22, .54, dark);
    for (let i = 0; i < 4; i++) cube(arm, side * (-.1 + i * .18), -1.18, -.55, .13, .62, .14, 0xe8d6a1);
    const leg = new THREE.Group(); leg.position.set(side * .54, 1.12, .55); body.add(leg); legs.push(leg);
    cube(leg, 0, -.48, 0, .68, 1.12, .72, red);
    cube(leg, side * .1, -1.02, -.28, .82, .28, .96, dark);
    for (let i = 0; i < 3; i++) cube(leg, (i - 1) * .23 + side * .1, -1.17, -.66, .13, .15, .35, gold);
  }
  root.scale.setScalar(1.05);
  root.userData = { kind: 'killer', body, neck, jaw, arms, legs, tail, attackStart: 0, attackUntil: 0, hitUntil: 0 };
  return root;
}

export function animateCharacter(model, time, moving = false) {
  const d = model?.userData; if (!d) return;
  const now = performance.now();
  const wave = Math.sin(time * (moving ? 9.5 : 2.1));
  if (d.kind === 'survivor') {
    const [leftLeg, rightLeg, leftArm, rightArm] = d.limbs;
    const amount = moving ? 1 : .15;
    leftLeg.rotation.x = wave * .5 * amount;
    rightLeg.rotation.x = -wave * .5 * amount;
    leftArm.rotation.x = -wave * .42 * amount;
    rightArm.rotation.x = wave * .42 * amount;
    model.position.y += Math.sin(time * 2.4) * .0015;
    if (d.hitUntil > now) {
      const t = (d.hitUntil - now) / 420;
      model.rotation.z = Math.sin(now * .075) * .09 * t;
      model.rotation.x = -.16 * t;
    } else {
      model.rotation.x *= .82;
      model.rotation.z *= .82;
    }
    return;
  }
  if (d.kind === 'killer') {
    d.body.position.y = Math.abs(wave) * (moving ? .14 : .055);
    d.body.rotation.z = Math.sin(time * 1.25) * .025;
    d.legs[0].rotation.x = wave * (moving ? .52 : .08);
    d.legs[1].rotation.x = -wave * (moving ? .52 : .08);
    d.tail.rotation.x = Math.sin(time * 1.7) * .11;
    d.tail.rotation.y = Math.sin(time * 1.1) * .16;
    d.neck.rotation.x = Math.sin(time * 1.4) * .025;
    const attackDuration = Math.max(1, d.attackUntil - d.attackStart);
    if (d.attackUntil > now) {
      const t = THREE.MathUtils.clamp((now - d.attackStart) / attackDuration, 0, 1);
      const windup = t < .28 ? t / .28 : 1;
      const slash = t >= .28 && t < .62 ? (t - .28) / .34 : 0;
      const recover = t >= .62 ? (1 - t) / .38 : 0;
      const swing = windup * -.72 + slash * 1.85 + recover * .12;
      d.arms[0].rotation.x = swing;
      d.arms[1].rotation.x = swing * .82;
      d.body.rotation.x = -.12 + slash * .16;
      d.jaw.rotation.x = -.28 - slash * .3;
    } else {
      d.attackUntil = 0;
      d.arms[0].rotation.x = wave * (moving ? .18 : .08);
      d.arms[1].rotation.x = -wave * (moving ? .18 : .08);
      d.body.rotation.x *= .82;
      d.jaw.rotation.x *= .82;
    }
    if (d.hitUntil > now) {
      const hitPulse = Math.sin(now * .05) * .035;
      d.body.position.x = hitPulse;
      d.body.rotation.z = hitPulse;
    } else {
      d.body.position.x *= .8;
    }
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
