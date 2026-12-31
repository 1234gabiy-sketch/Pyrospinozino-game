import test from 'node:test';
import assert from 'node:assert/strict';
import { GameManager } from './game.js';

function fakeIo() {
  const events = [];
  return {
    events,
    emit(event, payload) { events.push({ room: '*', event, payload }); },
    to(room) { return { emit: (event, payload) => events.push({ room, event, payload }) }; }
  };
}
function fakeSocket(id) {
  const events = [];
  return {
    id, events, rooms: new Set(), handlers: {},
    emit(event, payload) { events.push({ event, payload }); },
    join(room) { this.rooms.add(room); },
    leave(room) { this.rooms.delete(room); },
    on(event, handler) { this.handlers[event] = handler; }
  };
}

test('rooms start with two real players and assign one killer', () => {
  const manager = new GameManager(fakeIo());
  try {
    const host = fakeSocket('host');
    const guest = fakeSocket('guest');
    let created;
    manager.createRoom(host, { name: 'Host', isPublic: false }, (result) => { created = result; });
    assert.equal(created.ok, true);
    assert.equal(manager.publicRooms().length, 0);
    manager.startGame(host);
    assert.ok(host.events.some((event) => event.event === 'game:error'));
    manager.joinRoom(guest, { code: created.room.code, name: 'Guest' });
    manager.startGame(host);
    const room = manager.rooms.get(created.room.code);
    assert.equal(room.status, 'playing');
    assert.equal(room.players.size, 2);
    assert.equal([...room.players.values()].filter((p) => p.role === 'killer').length, 1);
    assert.equal([...room.players.values()].filter((p) => p.role === 'survivor').length, 1);
  } finally { clearInterval(manager.tick); }
});

test('each mission terminal can be completed once and removes 30 seconds', () => {
  const manager = new GameManager(fakeIo());
  try {
    const host = fakeSocket('h');
    const guest = fakeSocket('g');
    let created;
    manager.createRoom(host, { name: 'Host' }, (result) => { created = result; });
    manager.joinRoom(guest, { code: created.room.code, name: 'Guest' });
    manager.startGame(host);
    const room = manager.rooms.get(created.room.code);
    const survivor = [...room.players.values()].find((p) => p.role === 'survivor');
    survivor.position = { x: -18, y: 0, z: 12 };
    manager.completeObjective(survivor.id === host.id ? host : guest, { id: 'generator-a' });
    assert.equal(room.timer, 270);
    manager.completeObjective(survivor.id === host.id ? host : guest, { id: 'generator-a' });
    assert.equal(room.timer, 270);
    assert.equal(survivor.missions, 1);
  } finally { clearInterval(manager.tick); }
});

test('rooms are capped at ten players', () => {
  const manager = new GameManager(fakeIo());
  try {
    const sockets = Array.from({ length: 11 }, (_, i) => fakeSocket(`p${i}`));
    let created;
    manager.createRoom(sockets[0], { name: 'P0' }, (result) => { created = result; });
    for (let i = 1; i < 10; i += 1) manager.joinRoom(sockets[i], { code: created.room.code, name: `P${i}` });
    let rejected;
    manager.joinRoom(sockets[10], { code: created.room.code, name: 'P10' }, (result) => { rejected = result; });
    assert.equal(manager.rooms.get(created.room.code).players.size, 10);
    assert.equal(rejected.ok, false);
    assert.match(rejected.error, /máximo 10/);
  } finally { clearInterval(manager.tick); }
});

test('survivors need two normal hits, with a one-second global and three-second per-target cooldown', () => {
  const manager = new GameManager(fakeIo());
  try {
    const sockets = [fakeSocket('a'), fakeSocket('b'), fakeSocket('c')];
    let created;
    manager.createRoom(sockets[0], { name: 'A' }, (result) => { created = result; });
    manager.joinRoom(sockets[1], { code: created.room.code, name: 'B' });
    manager.joinRoom(sockets[2], { code: created.room.code, name: 'C' });
    manager.startGame(sockets[0]);
    const room = manager.rooms.get(created.room.code);
    const killer = [...room.players.values()].find((p) => p.role === 'killer');
    const survivors = [...room.players.values()].filter((p) => p.role === 'survivor');
    const killerSocket = sockets.find((s) => s.id === killer.id);
    const targetA = survivors[0];
    const targetB = survivors[1];
    const targetASocket = sockets.find((s) => s.id === targetA.id);
    const targetBSocket = sockets.find((s) => s.id === targetB.id);
    killer.position = { x: 0, y: 0, z: 0 };
    targetA.position = { x: 0, y: 0, z: 2 };
    targetB.position = { x: 1, y: 0, z: 2 };

    manager.killerAttack(killerSocket, { targetId: targetA.id });
    assert.equal(targetA.health, 1);
    assert.equal(targetA.alive, true);
    assert.ok(manager.io.events.some((event) => event.room === room.code && event.event === 'player:hit'));

    manager.killerAttack(killerSocket, { targetId: targetB.id });
    assert.equal(targetB.health, 2);
    assert.ok(killerSocket.events.some((event) => event.event === 'killer:attack-result' && event.payload.cooldown === 'global'));

    killer.lastAttackAt = Date.now() - 1100;
    manager.killerAttack(killerSocket, { targetId: targetB.id });
    assert.equal(targetB.health, 1);

    killer.lastAttackAt = Date.now() - 1100;
    manager.killerAttack(killerSocket, { targetId: targetA.id });
    assert.equal(targetA.health, 1);
    assert.ok(killerSocket.events.some((event) => event.event === 'killer:attack-result' && event.payload.cooldown === 'target'));

    killer.lastAttackAt = Date.now() - 1100;
    killer.lastAttackByTarget.set(targetA.id, Date.now() - 3100);
    manager.killerAttack(killerSocket, { targetId: targetA.id });
    assert.equal(targetA.health, 0);
    assert.equal(targetA.alive, false);
  } finally { clearInterval(manager.tick); }
});

test('a confirmed .38 hit stuns for ten seconds and enraged kills add ten seconds', () => {
  const manager = new GameManager(fakeIo());
  try {
    const host = fakeSocket('hunter');
    const guest = fakeSocket('target');
    let created;
    manager.createRoom(host, { name: 'Hunter' }, (result) => { created = result; });
    manager.joinRoom(guest, { code: created.room.code, name: 'Target' });
    manager.startGame(host);
    const room = manager.rooms.get(created.room.code);
    const killer = [...room.players.values()].find((p) => p.role === 'killer');
    const survivor = [...room.players.values()].find((p) => p.role === 'survivor');
    const killerSocket = killer.id === host.id ? host : guest;
    const survivorSocket = survivor.id === host.id ? host : guest;
    killer.position = { x: 0, y: 0, z: 0 };
    survivor.position = { x: 0, y: 0, z: 3 };
    manager.fireWeapon(survivorSocket, { targetId: killer.id });
    assert.ok(killer.stunUntil >= Date.now() + 9900);
    assert.equal(survivor.ammo, 5);
    killer.stunUntil = 0;
    room.enraged = true;
    room.timer = 80;
    manager.killerAttack(killerSocket, { targetId: survivor.id });
    assert.equal(survivor.alive, false);
    assert.equal(room.timer, 90);
  } finally { clearInterval(manager.tick); }
});
