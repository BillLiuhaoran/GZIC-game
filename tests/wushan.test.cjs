'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');
const GroundMotion = require('../wushan/motion.js');

function asset(name) {
  return fs.readFileSync(path.join(__dirname, '../wushan/assets', name + '.js'), 'utf8');
}

function loadTerrain() {
  const packed = asset('campus');
  const marker = 'let wushanData="';
  const start = packed.indexOf(marker);
  assert.ok(start > 0, 'missing Wushan data');
  const areas = JSON.parse(packed.slice('const areas='.length, packed.indexOf(';')));
  assert.equal(areas.length, 1);
  const metadata = areas[0];
  const bytes = Buffer.from(packed.slice(start + marker.length, packed.indexOf('"', start + marker.length)), 'base64');
  assert.equal(bytes.length, metadata.total);
  const raster = zlib.gunzipSync(bytes).subarray(metadata.obstacles);
  assert.ok(raster.length >= 3200 * 4881 / 8);
  assert.ok(raster.includes(255) && raster.includes(0));

  // Run only the exported terrain functions, without invoking the WebGL renderer.
  const scene = asset('scene');
  assert.match(scene, /blocked\s*=\s*new Uint8Array\(bytes,\s*meta.obstacles\)/);
  return vm.runInNewContext(scene + '\n' + asset('terrain') + '\n({landmarks, floorZ, free})',
                            { blocked: Uint8Array.from(raster) }, { timeout: 1000 });
}

const { landmarks, floorZ, free } = loadTerrain();
function at(key) {
  const [, , x, y, yaw] = landmarks.find(p => p[0] === key);
  return { player: new GroundMotion(free, floorZ).reset(x, y), yaw };
}

const ahead = { forward: 1 };
const sprint = { ...ahead, sprint: true };

function groundContact(player) {
  assert.ok(free(player.x, player.y), 'entered a blocked map cell');
  assert.ok(player.grounded);
  assert.ok(Math.abs(player.z - floorZ(player.x, player.y)) < 1e-6);
}

test('all 20 Wushan stops spawn on unblocked ground with no aerial preset', () => {
  assert.equal(landmarks.length, 20);
  assert.equal(new Set(landmarks.map(entry => entry[0])).size, 20);
  for (const entry of landmarks) {
    const [key, name, x, y] = entry;
    assert.equal(entry.length, 6, name + ' has an elevated camera override');
    const { player, yaw } = at(key);
    assert.equal(player.x, x);
    assert.equal(player.y, y);
    groundContact(player);
    for (let i = 0; i < 20; i++) player.tick(1 / 60, ahead, yaw);
    assert.ok(player.speed > 0, name + ' cannot leave spawn');
    groundContact(player);
  }
});

test('walking from the south gate covers about 83 m in ten seconds without using stamina', () => {
  for (const hz of [20, 60, 144]) {
    const { player, yaw } = at('gate');
    const { x, y } = player;
    for (let i = 0; i < 10 * hz; i++) {
      player.tick(1 / hz, ahead, yaw);
      groundContact(player);
    }
    const distance = Math.hypot(player.x - x, player.y - y);
    assert.ok(distance > 83 && distance <= 84, `${distance} m at ${hz} Hz`);
    assert.equal(player.speed, 8.4);
    assert.equal(player.stamina, 100);
    assert.equal(player.running, false);
  }
});

test('sprinting from the south gate covers 49 m in four seconds including acceleration', () => {
  for (const hz of [20, 60, 144]) {
    const { player, yaw } = at('gate');
    const { x, y } = player;
    for (let i = 0; i < 4 * hz; i++) {
      player.tick(1 / hz, sprint, yaw);
      groundContact(player);
    }
    const distance = Math.hypot(player.x - x, player.y - y);
    assert.ok(distance > 49 && distance < 49.2, `${distance} m at ${hz} Hz`);
    assert.equal(player.speed, 12.7);
    assert.ok(player.running && player.stamina > 60 && player.stamina < 61);
  }
});

test('Baibu Staircase can be climbed and descended with no lift or clipping', () => {
  const { player, yaw } = at('steps');
  const startZ = player.z;
  for (const direction of [1, -1]) {
    player.stop();
    // Sprint uphill and walk back down, including the recovery interval.
    const frames = (direction === 1 ? 4.5 : 12) * 60;
    for (let frame = 0; frame < frames; frame++) {
      player.tick(1 / 60, direction === 1 ? sprint : ahead, direction === 1 ? yaw : yaw + Math.PI);
      groundContact(player);
    }
    if (direction === 1) {
      assert.ok(player.x < -158);
      assert.ok(Math.abs(player.z - startZ - 16.7) < 1e-5);
    }
  }
  assert.ok(player.x > -117);
  assert.equal(player.z, startZ);
});

test('Golden Island Bridge follows its arch and lands on the island', () => {
  const { player, yaw } = at('arch');
  let crest = 0;
  for (let frame = 0; frame < 120; frame++) {
    player.tick(1 / 60, sprint, yaw);
    crest = Math.max(crest, player.z);
    groundContact(player);
  }
  assert.ok(crest > 4.04 && crest < 4.05);
  assert.ok(player.x > -408);
  assert.ok(Math.abs(player.z - 2.65) < 1e-5);
});

test('running jumps return to the real floor, including a boosted climb on Baibu', () => {
  for (const [key, lead, paceScale=1] of [['avenue', 29], ['steps', 63], ['arch', 44], ['steps', 55, 1.2], ['steps', 55, 1.3]]) {
    const run = {...sprint, paceScale};
    const { player, yaw } = at(key);
    const startZ = player.z;
    for (let i = 0; i < lead; i++) player.tick(1 / 60, run, yaw);
    groundContact(player);
    assert.ok(player.running);
    if (key === 'steps') assert.ok(player.z > startZ + .5 && player.z < startZ + 3.8);
    assert.ok(player.jump());
    let peak = 0, landed = false;
    for (let i = 0; i < 90; i++) {
      player.tick(1 / 60, run, yaw);
      assert.ok(free(player.x, player.y));
      const height = player.z - floorZ(player.x, player.y);
      assert.ok(height >= -1e-6);
      peak = Math.max(peak, height);
      if (player.grounded) {
        landed = true;
        break;
      }
      assert.equal(player.jump(), false);
    }
    assert.ok(peak > .025, key + ' never left the ground');
    assert.ok(landed, key + ' did not land');
    groundContact(player);
  }
});

test('a slide stops at the south gate inscription even with a long frame', () => {
  const { player, yaw } = at('inscribed');
  for (let i = 0; i < 18; i++) player.tick(1 / 60, sprint, yaw);
  const slide = { ...sprint, crouch: true };
  player.tick(1 / 60, slide, yaw);
  assert.ok(player.sliding);
  player.tick(1.5, slide, yaw);
  groundContact(player);
  assert.ok(!player.sliding && player.crouched);
  assert.equal(player.speed, 0);
  assert.equal(free(player.x, player.y - .1), false);
});

test('south gate inscription blocks a sprint and a jumping approach even after a frame stall', () => {
  const { player, yaw } = at('inscribed');
  for (let i = 0; i < 18; i++) player.tick(1 / 60, sprint, yaw);
  assert.ok(player.running);
  assert.ok(player.jump());
  for (let i = 0; i < 15; i++) {
    player.tick(i === 0 ? 1.5 : .1, sprint, yaw);
    assert.ok(free(player.x, player.y));
  }
  groundContact(player);
  assert.ok(player.y < -31 && player.y > -31.75);
  assert.equal(free(player.x, player.y - .1), false);
  assert.equal(player.speed, 0);
});
