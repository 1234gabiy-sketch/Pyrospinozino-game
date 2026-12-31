import { randomBytes } from 'node:crypto';

const MIN_PLAYERS = 2;
const MAX_PLAYERS = 10;
const ROUND_SECONDS = 300;
const SURVIVOR_HEALTH = 2;
const KILLER_ATTACK_COOLDOWN_MS = 1000;
const KILLER_TARGET_COOLDOWN_MS = 3000;
const OBJECTIVES = [
  { id: 'generator-a', name: 'Gerador A', x: -18, y: 1.2, z: 12 },
  { id: 'terminal-b', name: 'Terminal B', x: 16, y: 8.8, z: 8 },
  { id: 'containment-c', name: 'Portão C', x: 20, y: 1.2, z: -13 }
];
const SPAWNS = [
  { x: -6, y: 0, z: 12 }, { x: -2, y: 0, z: 14 },
  { x: 2, y: 0, z: 12 }, { x: 6, y: 0, z: 14 },
  { x: -6, y: 0, z: -14 }, { x: -2, y: 0, z: -12 },
  { x: 2, y: 0, z: -14 }, { x: 6, y: 0, z: -12 },
  { x: 0, y: 0, z: 7 }
];
const LOBBY_SPAWNS = [
  { x: -5, y: 0, z: 28 }, { x: -3, y: 0, z: 28 }, { x: -1, y: 0, z: 28 },
  { x: 1, y: 0, z: 28 }, { x: 3, y: 0, z: 28 }, { x: 5, y: 0, z: 28 },
  { x: -4, y: 0, z: 31 }, { x: -2, y: 0, z: 31 }, { x: 2, y: 0, z: 31 }, { x: 4, y: 0, z: 31 }
];

const cleanName = (value) => String(value ?? 'Visitante').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 18) || 'Visitante';
const distance = (a, b) => Math.hypot(a.x - b.x, (a.y ?? 0) - (b.y ?? 0), a.z - b.z);
const randomCode = () => randomBytes(3).toString('hex').toUpperCase();
const clamp = (n, min, max) => Math.max(min, Math.min(max, Number(n) || 0));

export class GameManager {
  constructor(io) {
    this.io = io;
    this.rooms = new Map();
    this.socketRoom = new Map();
    this.tick = setInterval(() => this.update(), 100);
    this.tick.unref?.();
  }
  publicRooms() {
    return [...this.rooms.values()].filter((room) => room.isPublic && room.status === 'lobby' && room.players.size < MAX_PLAYERS)
      .map((room) => ({ code: room.code, host: room.players.get(room.hostId)?.name ?? 'Anfitrião', players: room.players.size, maxPlayers: MAX_PLAYERS }));
  }
  broadcastRoomList() { this.io.emit('rooms:list', this.publicRooms()); }
  createRoom(socket, payload = {}, ack) {
    this.leaveRoom(socket, false);
    let code = randomCode();
    while (this.rooms.has(code)) code = randomCode();
    const room = { code, hostId: socket.id, isPublic: payload.isPublic !== false, status: 'lobby', players: new Map(), timer: ROUND_SECONDS, enraged: false, completedObjectives: new Set(), lastClockAt: Date.now(), lastSnapshotAt: 0, winner: null };
    this.rooms.set(code, room);
    this.addPlayer(room, socket, payload);
    ack?.({ ok: true, room: this.serializeRoom(room, socket.id) });
    this.broadcastRoomList();
  }
  joinRoom(socket, payload = {}, ack) {
    const code = String(payload.code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    const room = this.rooms.get(code);
    if (!room) return ack?.({ ok: false, error: 'Sala não encontrada.' });
    if (room.status !== 'lobby') return ack?.({ ok: false, error: 'A partida já começou.' });
    if (room.players.size >= MAX_PLAYERS) return ack?.({ ok: false, error: 'Sala cheia (máximo 10 jogadores).' });
    this.leaveRoom(socket, false);
    this.addPlayer(room, socket, payload);
    ack?.({ ok: true, room: this.serializeRoom(room, socket.id) });
    this.emitRoom(room, 'room:state', this.serializeRoom(room));
    this.broadcastRoomList();
  }
  addPlayer(room, socket, payload) {
    const index = room.players.size;
    const player = { id: socket.id, name: cleanName(payload.name), avatar: this.cleanAvatar(payload.avatar), role: 'survivor', alive: true,
      position: { ...(LOBBY_SPAWNS[index] ?? LOBBY_SPAWNS[0]) }, rotation: 0, kills: 0, missions: 0, deaths: 0, ammo: 6,
      lastFireAt: 0, lastReloadAt: 0, lastAttackAt: 0, lastAttackByTarget: new Map(), lastMoveAt: Date.now(), stunUntil: 0, health: SURVIVOR_HEALTH };
    room.players.set(socket.id, player);
    this.socketRoom.set(socket.id, room.code);
    socket.join(room.code);
    this.emitRoom(room, 'room:state', this.serializeRoom(room));
  }
  cleanAvatar(avatar = {}) {
    const safeColor = (value, fallback) => /^#[0-9a-f]{6}$/i.test(String(value)) ? String(value) : fallback;
    const helmets = ['visor', 'bucket', 'respirator'];
    const outfits = ['standard', 'armoured', 'hazmat'];
    return { suitColor: safeColor(avatar.suitColor, '#e34b20'), trimColor: safeColor(avatar.trimColor, '#f2c94c'),
      helmet: helmets.includes(avatar.helmet) ? avatar.helmet : 'visor', outfit: outfits.includes(avatar.outfit) ? avatar.outfit : 'standard',
      accessory: ['backpack', 'oxygen', 'lamp', 'none'].includes(avatar.accessory) ? avatar.accessory : 'backpack' };
  }
  serializeRoom(room, selfId = null) {
    return { code: room.code, hostId: room.hostId, isPublic: room.isPublic, status: room.status, timer: Math.ceil(room.timer), enraged: room.enraged, winner: room.winner, selfId,
      players: [...room.players.values()].map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, role: p.role, alive: p.alive, position: p.position, rotation: p.rotation,
        kills: p.kills, missions: p.missions, deaths: p.deaths, ammo: p.ammo, health: p.health, maxHealth: SURVIVOR_HEALTH, stunned: p.stunUntil > Date.now() })),
      objectives: OBJECTIVES.map((objective) => ({ ...objective, complete: room.completedObjectives.has(objective.id) })) };
  }
  emitRoom(room, event, payload) { this.io.to(room.code).emit(event, payload); }
  startGame(socket) {
    const room = this.getRoom(socket);
    if (!room) return socket.emit('game:error', 'Entra numa sala primeiro.');
    if (room.hostId !== socket.id) return socket.emit('game:error', 'Só o anfitrião pode iniciar.');
    if (room.players.size < MIN_PLAYERS) return socket.emit('game:error', 'São necessários pelo menos 2 jogadores reais.');
    if (room.status !== 'lobby') return;
    const players = [...room.players.values()];
    const killer = players[Math.floor(Math.random() * players.length)];
    let survivorIndex = 0;
    players.forEach((player) => {
      player.role = player.id === killer.id ? 'killer' : 'survivor';
      player.alive = true; player.health = SURVIVOR_HEALTH; player.kills = 0; player.missions = 0; player.deaths = 0; player.ammo = 6; player.stunUntil = 0; player.lastFireAt = 0; player.lastAttackAt = 0; player.lastAttackByTarget = new Map();
      const spawn = player.role === 'killer' ? { x: 0, y: 0, z: -15 } : SPAWNS[survivorIndex++ % SPAWNS.length];
      player.position = { ...spawn }; player.rotation = player.role === 'killer' ? Math.PI : 0;
    });
    room.status = 'playing'; room.timer = ROUND_SECONDS; room.enraged = false; room.completedObjectives.clear(); room.lastClockAt = Date.now();
    this.emitRoom(room, 'game:started', this.serializeRoom(room));
    this.broadcastRoomList();
  }
  updatePosition(socket, payload = {}) {
    const room = this.getRoom(socket); const player = room?.players.get(socket.id);
    if (!room || !player || (room.status === 'playing' && !player.alive)) return;
    const now = Date.now();
    const next = { x: clamp(payload.x, -38, 38), y: clamp(payload.y, -2, 20), z: clamp(payload.z, -38, 40) };
    const elapsed = Math.max(0.06, Math.min(0.6, (now - player.lastMoveAt) / 1000));
    const maxDistance = room.status === 'playing' ? 18 * elapsed + 1.7 : 12 * elapsed + 1.4;
    if (distance(player.position, next) > maxDistance) return;
    player.position = next; player.rotation = clamp(payload.rotation, -Math.PI * 8, Math.PI * 8); player.lastMoveAt = now;
    if (room.status === 'lobby' && now - room.lastSnapshotAt >= 100) { room.lastSnapshotAt = now; this.emitRoom(room, 'room:state', this.serializeRoom(room)); }
  }
  completeObjective(socket, payload = {}) {
    const room = this.getRoom(socket); const player = room?.players.get(socket.id);
    if (!room || room.status !== 'playing' || !player || player.role !== 'survivor' || !player.alive) return;
    const objective = OBJECTIVES.find((item) => item.id === payload.id);
    if (!objective || room.completedObjectives.has(objective.id) || distance(player.position, objective) > 4.5) return;
    room.completedObjectives.add(objective.id); player.missions += 1; room.timer = Math.max(0, room.timer - (room.enraged ? 10 : 30));
    this.emitRoom(room, 'objective:completed', { id: objective.id, name: objective.name, by: player.name, timer: Math.ceil(room.timer), completed: room.completedObjectives.size, total: OBJECTIVES.length, enraged: room.enraged });
    this.emitRoom(room, 'room:state', this.serializeRoom(room));
    if (room.timer <= 0) this.endGame(room, 'survivors');
  }
  fireWeapon(socket, payload = {}) {
    const room = this.getRoom(socket); const shooter = room?.players.get(socket.id);
    if (!room || room.status !== 'playing' || !shooter || shooter.role !== 'survivor' || !shooter.alive) return;
    const now = Date.now(); const killer = [...room.players.values()].find((p) => p.role === 'killer' && p.alive);
    if (!killer) return;
    if (shooter.ammo <= 0) return socket.emit('weapon:result', { ok: false, reason: 'Sem munições. Recarrega com R.', ammo: 0 });
    if (now - shooter.lastFireAt < 1750) return socket.emit('weapon:result', { ok: false, reason: 'A arma ainda está a arrefecer.', ammo: shooter.ammo });
    shooter.lastFireAt = now; shooter.ammo -= 1;
    const confirmedHit = String(payload.targetId ?? '') === killer.id && distance(shooter.position, killer.position) <= 38;
    if (!confirmedHit) return socket.emit('weapon:result', { ok: true, ammo: shooter.ammo, hit: false, reason: 'Disparo falhado.' });
    killer.stunUntil = Math.max(killer.stunUntil, now + 10000);
    this.emitRoom(room, 'killer:stunned', { killerId: killer.id, until: killer.stunUntil, by: shooter.name, duration: 10 });
    socket.emit('weapon:result', { ok: true, ammo: shooter.ammo, hit: true, stunned: true });
    this.emitRoom(room, 'combat:feed', `${shooter.name} acertou no Pyrospinozino! Atordoado durante 10 segundos.`);
  }
  reloadWeapon(socket) {
    const room = this.getRoom(socket); const player = room?.players.get(socket.id);
    if (!room || room.status !== 'playing' || !player || player.role !== 'survivor' || !player.alive) return;
    const now = Date.now(); if (player.ammo === 6 || now - player.lastReloadAt < 5000) return;
    player.lastReloadAt = now; socket.emit('weapon:reloading', { duration: 4000 });
    setTimeout(() => {
      const current = this.rooms.get(room.code)?.players.get(socket.id);
      if (!current || current.role !== 'survivor' || !current.alive) return;
      current.ammo = 6; socket.emit('weapon:result', { ok: true, ammo: current.ammo, reloaded: true });
    }, 4000).unref?.();
  }
  killerAttack(socket, payload = {}) {
    const room = this.getRoom(socket); const killer = room?.players.get(socket.id);
    if (!room || room.status !== 'playing' || !killer || killer.role !== 'killer' || !killer.alive) return;
    const now = Date.now();
    const reject = (reason, cooldown = null, retryIn = 0) => socket.emit('killer:attack-result', { ok: false, reason, cooldown, retryIn });
    if (killer.stunUntil > now) return reject('O Pyrospinozino está atordoado.');
    const target = room.players.get(String(payload.targetId ?? ''));
    if (!target || target.role !== 'survivor' || !target.alive) return reject('Esse sobrevivente já não está disponível.');
    if (distance(killer.position, target.position) > 3.25) return reject('Aproxima-te mais do sobrevivente.');
    const globalRemaining = KILLER_ATTACK_COOLDOWN_MS - (now - killer.lastAttackAt);
    if (globalRemaining > 0) return reject('As garras precisam de 1 segundo para recuperar.', 'global', globalRemaining);
    const lastTargetAttackAt = killer.lastAttackByTarget.get(target.id) ?? 0;
    const targetRemaining = KILLER_TARGET_COOLDOWN_MS - (now - lastTargetAttackAt);
    if (targetRemaining > 0) return reject('Tens de esperar 3 segundos antes de voltares a atacar esta pessoa.', 'target', targetRemaining);

    killer.lastAttackAt = now;
    killer.lastAttackByTarget.set(target.id, now);
    this.emitRoom(room, 'killer:swipe', { killerId: killer.id, targetId: target.id, duration: 650 });

    const damage = room.enraged ? SURVIVOR_HEALTH : 1;
    target.health = Math.max(0, (target.health ?? SURVIVOR_HEALTH) - damage);
    socket.emit('killer:attack-result', { ok: true, targetId: target.id, targetName: target.name, health: target.health, maxHealth: SURVIVOR_HEALTH, damage, enraged: room.enraged });

    if (target.health > 0) {
      this.emitRoom(room, 'player:hit', { playerId: target.id, playerName: target.name, killerId: killer.id, killerName: killer.name,
        health: target.health, maxHealth: SURVIVOR_HEALTH, damage, enraged: room.enraged });
      this.emitRoom(room, 'room:state', this.serializeRoom(room));
      return;
    }

    target.alive = false; target.deaths += 1; killer.kills += 1; room.timer += room.enraged ? 10 : 30;
    target.position = { ...target.position };
    this.io.to(target.id).emit('player:eliminated', { killer: killer.name, mustard: true });
    this.emitRoom(room, 'player:down', { playerId: target.id, playerName: target.name, killerId: killer.id, killerName: killer.name,
      timer: Math.ceil(room.timer), bonus: room.enraged ? 10 : 30, enraged: room.enraged, mustard: true });
    const survivorsAlive = [...room.players.values()].filter((p) => p.role === 'survivor' && p.alive).length;
    if (survivorsAlive === 0) this.endGame(room, 'killer'); else this.emitRoom(room, 'room:state', this.serializeRoom(room));
  }
  sendChat(socket, payload = {}) {
    const room = this.getRoom(socket); const player = room?.players.get(socket.id);
    const message = String(payload.message ?? '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 180);
    if (!room || !player || !message) return;
    this.emitRoom(room, 'chat:message', { id: socket.id, name: player.name, message, at: Date.now() });
  }
  updateAvatar(socket, avatar) {
    const room = this.getRoom(socket); const player = room?.players.get(socket.id);
    if (!room || !player || room.status !== 'lobby') return;
    player.avatar = this.cleanAvatar(avatar); this.emitRoom(room, 'room:state', this.serializeRoom(room));
  }
  returnToLobby(socket) {
    const room = this.getRoom(socket);
    if (!room || room.hostId !== socket.id || room.status !== 'finished') return;
    room.status = 'lobby'; room.timer = ROUND_SECONDS; room.enraged = false; room.winner = null; room.completedObjectives.clear();
    [...room.players.values()].forEach((player, index) => {
      player.role = 'survivor'; player.alive = true; player.health = SURVIVOR_HEALTH; player.ammo = 6; player.lastAttackAt = 0; player.lastAttackByTarget = new Map(); player.position = { ...(LOBBY_SPAWNS[index] ?? LOBBY_SPAWNS[0]) }; player.rotation = 0;
    });
    this.emitRoom(room, 'room:state', this.serializeRoom(room)); this.broadcastRoomList();
  }
  endGame(room, winner) {
    if (room.status !== 'playing') return;
    room.status = 'finished'; room.winner = winner;
    this.emitRoom(room, 'game:ended', { winner, timer: Math.ceil(room.timer), players: [...room.players.values()].map((p) => ({ id: p.id, name: p.name, role: p.role, kills: p.kills, missions: p.missions, deaths: p.deaths, alive: p.alive, health: p.health })) });
    this.emitRoom(room, 'room:state', this.serializeRoom(room)); this.broadcastRoomList();
  }
  update() {
    const now = Date.now();
    for (const room of this.rooms.values()) {
      if (room.status !== 'playing') continue;
      const elapsed = Math.min(0.5, (now - room.lastClockAt) / 1000); room.lastClockAt = now; room.timer = Math.max(0, room.timer - elapsed);
      if (!room.enraged && room.timer <= 60) { room.enraged = true; this.emitRoom(room, 'game:rage', { timer: Math.ceil(room.timer) }); }
      if (now - room.lastSnapshotAt >= 100) {
        room.lastSnapshotAt = now;
        this.emitRoom(room, 'world:snapshot', { timer: Math.ceil(room.timer), enraged: room.enraged,
          players: [...room.players.values()].map((p) => ({ id: p.id, name: p.name, role: p.role, alive: p.alive, position: p.position, rotation: p.rotation,
            avatar: p.avatar, kills: p.kills, missions: p.missions, ammo: p.ammo, health: p.health, maxHealth: SURVIVOR_HEALTH, stunned: p.stunUntil > now })) });
      }
      if (room.timer <= 0) this.endGame(room, 'survivors');
    }
  }
  getRoom(socket) { const code = this.socketRoom.get(socket.id); return code ? this.rooms.get(code) : null; }
  leaveRoom(socket, announce = true) {
    const room = this.getRoom(socket); if (!room) return;
    room.players.delete(socket.id); this.socketRoom.delete(socket.id); socket.leave(room.code);
    if (room.players.size === 0) this.rooms.delete(room.code);
    else {
      if (room.hostId === socket.id) room.hostId = room.players.keys().next().value;
      if (room.status === 'playing') {
        const remainingKiller = [...room.players.values()].some((p) => p.role === 'killer' && p.alive);
        if (!remainingKiller) this.endGame(room, 'survivors');
        else if (![...room.players.values()].some((p) => p.role === 'survivor' && p.alive)) this.endGame(room, 'killer');
      }
      if (announce) this.emitRoom(room, 'room:state', this.serializeRoom(room));
    }
    this.broadcastRoomList();
  }
  disconnect(socket) { this.leaveRoom(socket); }
  bind(socket) {
    socket.on('rooms:list', () => socket.emit('rooms:list', this.publicRooms()));
    socket.on('room:create', (payload, ack) => this.createRoom(socket, payload, ack));
    socket.on('room:join', (payload, ack) => this.joinRoom(socket, payload, ack));
    socket.on('room:leave', () => this.leaveRoom(socket));
    socket.on('avatar:update', (avatar) => this.updateAvatar(socket, avatar));
    socket.on('game:start', () => this.startGame(socket));
    socket.on('game:back-lobby', () => this.returnToLobby(socket));
    socket.on('player:move', (payload) => this.updatePosition(socket, payload));
    socket.on('objective:complete', (payload) => this.completeObjective(socket, payload));
    socket.on('weapon:fire', (payload) => this.fireWeapon(socket, payload));
    socket.on('weapon:reload', () => this.reloadWeapon(socket));
    socket.on('killer:attack', (payload) => this.killerAttack(socket, payload));
    socket.on('chat:send', (payload) => this.sendChat(socket, payload));
    socket.on('disconnect', () => this.disconnect(socket));
  }
}

export const gameRules = { MIN_PLAYERS, MAX_PLAYERS, ROUND_SECONDS, OBJECTIVES };
