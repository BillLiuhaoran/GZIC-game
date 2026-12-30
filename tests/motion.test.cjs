'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const GroundMotion = require('../wushan/motion.js');
const open = () => true, flat = () => 1.84;
const walk = { forward: 1 }, run = { ...walk, sprint: true };
function advance(actor, frames, buttons = {}, yaw = 0, hz = 60) {
  for (let i = 0; i < frames; ++i) actor.tick(1 / hz, buttons, yaw);
  return actor;
}
function near(got, want, tolerance = 1e-6) {
  assert.ok(Math.abs(got - want) < tolerance, got + ' is not near ' + want);
}

test('browser and Node share the same constructor and the upstream yaw convention', () => {
  assert.equal(globalThis.GroundMotion, GroundMotion);
  const a = new GroundMotion(open, flat);
  const b = new GroundMotion(open, flat);
  const c = new GroundMotion(open, flat);
  advance(a, 60, walk);
  advance(b, 60, { forward: 1, right: 1 });
  advance(c, 60, walk, Math.PI / 2);
  near(a.x, 0);
  near(c.x, a.y);
  near(c.y, 0);
  near(Math.hypot(b.x, b.y), a.y);
  near(a.speed, 8.4);
  assert.ok(!a.running && !a.sliding);
  assert.equal(a.stamina, 100);
});

test('running accelerates, exhausts stamina, slows and recovers', () => {
  const a = new GroundMotion(open, flat);
  a.tick(1 / 60, run);
  assert.ok(a.speed > 0 && a.speed < 4.2);
  advance(a, 60, run);
  assert.ok(a.running && a.stamina < 100);
  near(a.speed, 12.7);
  advance(a, 570, run);
  assert.equal(a.stamina, 0);
  assert.equal(a.running, false);
  near(a.speed, 8.4);
  advance(a, 420);
  assert.equal(a.speed, 0);
  assert.equal(a.bob, 0);
  assert.equal(a.stamina, 100);
  assert.ok(advance(a, 30, run).running);
});

test('sprint reaches 12.7 m/s without diagonal bonuses and stops promptly', () => {
  for (const hz of [20, 60, 144]) {
    for (const input of [run, { ...run, right: 1 }]) {
      const a = advance(new GroundMotion(open, flat), Math.ceil(.3 * hz), input, 0, hz);
      near(a.speed, 12.7);
      const { x, y } = a;
      advance(a, hz, input, 0, hz);
      near(Math.hypot(a.x - x, a.y - y), 12.7);
      advance(a, Math.ceil(.22 * hz), {}, 0, hz);
      near(a.speed, 0);
    }
  }
});

const slide = { ...run, crouch: true };

test('pressing Ctrl boosts sprint momentum once, then slows and smoothly lowers the view', () => {
  for (const hz of [20, 60, 144]) {
    const a = advance(new GroundMotion(open, flat), hz, run, 0, hz);
    const { y, speed, stamina } = a;
    a.tick(1 / hz, slide);
    assert.ok(a.sliding && !a.running && a.crouched);
    const peak = speed * 1.25;
    near(a.speed, peak - (peak - 2) / (1.25 * hz));
    assert.ok(a.eyeZ > 1.6);
    for (let i = 1; i < Math.ceil(1.25 * hz); i++) {
      const prev = a.speed;
      assert.ok(a.sliding);
      a.tick(1 / hz, slide);
      assert.ok(a.speed < prev);
    }
    assert.ok(!a.sliding && a.crouched);
    near(a.speed, 2);
    near(a.eyeZ, 1.18, .01);
    near(a.stamina, stamina);
    near(a.y - y, 11.15, .05);
    for (let i = 0; i < hz; i++) {
      a.tick(1 / hz, slide);
      assert.ok(!a.sliding && !a.running);
      near(a.speed, 2);
    }
    advance(a, hz, run, 0, hz);
    assert.ok(a.tick(1 / hz, slide).sliding);
  }
});

test('a brief backwards push decays smoothly along the release direction and then stops', () => {
  for (const hz of [20, 60, 144]) {
    const a = new GroundMotion(open, flat);
    a.pushBack(Math.PI / 2);
    let step = Infinity;
    for (let i = 0; i < Math.ceil(.16 * hz); i++) {
      const { x } = a;
      a.tick(1 / hz, {}, Math.PI);
      assert.ok(x - a.x > 0 && x - a.x < step);
      step = x - a.x;
    }
    near(a.x, -.35);
    advance(a, hz, {}, 0, hz);
    near(a.x, -.35);
    near(a.y, 0);
    near(a.speed, 0);
  }
});

test('a wall, high step or ledge stops the push and the player can immediately move away', () => {
  for (const boundary of ['wall', 'step', 'ledge']) {
    const free = (_, y) => boundary !== 'wall' || y > -.12 || y < -.18;
    const floor = (_, y) => flat() + (y > -.12 || boundary === 'wall' ? 0 : boundary === 'step' ? 1 : -1);
    const a = new GroundMotion(free, floor);
    a.pushBack(0);
    a.tick(.15);
    assert.ok(a.y > -.12 && a.y < -.1 && a.grounded);
    const { y } = a;
    a.tick(.05);
    near(a.y, y);
    advance(a, 20, walk);
    assert.ok(a.y > 0);
    near(a.speed, 8.4);
    a.pushBack(0);
    a.reset(0, 0);
    a.tick(.1);
    near(a.y, 0);
  }
});

test('a push during a slide offsets position without interrupting movement or increasing momentum', () => {
  const setup = () => advance(new GroundMotion(open, flat), 60, run).tick(1/60, slide);
  const a = setup(), b = setup();
  a.pushBack(0);
  for (let i = 0; i < 12; i++) {
    a.tick(1 / 60, slide);
    b.tick(1 / 60, slide);
    assert.ok(a.sliding);
    near(a.speed, b.speed);
  }
  near(b.y - a.y, .35);
  advance(a, 90, run);
  near(a.speed, 12.7);
});

test('a slide needs a fresh crouch press and a forward sprint on the ground', () => {
  for (const [lead, next] of [
    [{}, slide], [walk, slide], [run, { ...walk, crouch: true }],
    [run, { sprint: true, crouch: true }], [run, { ...slide, forward: -1 }],
    [{ sprint: true, right: 1 }, slide], [{ ...run, forward: -1 }, slide],
  ]) {
    const a = advance(new GroundMotion(open, flat), 60, lead);
    for (let i = 0; i < 60; i++) assert.ok(!a.tick(1 / 60, next).sliding);
    assert.ok(a.crouched && !a.running);
    near(a.speed, next.forward ? 2 : 0);
  }
  const reverse = advance(new GroundMotion(open, flat), 60, { ...run, forward: -1 });
  reverse.tick(1 / 60, run);
  assert.ok(reverse.vy < 0);
  assert.ok(!reverse.tick(1 / 60, slide).sliding);
  for (const lead of [0, 12]) {
    const a = advance(new GroundMotion(open, flat), 60, run);
    assert.ok(a.jump());
    advance(a, lead, run);
    for (let i = 0; i < 75; i++) assert.ok(!a.tick(1 / 60, slide).sliding);
    assert.ok(a.grounded && a.crouched);
  }
});

test('a short Ctrl tap keeps the slide heading and resumes current input at the end', () => {
  for (const [input, limit] of [[{}, 0], [walk, 8.4], [run, 12.7]]) {
    const a = advance(new GroundMotion(open, flat), 60, run);
    a.tick(1 / 60, slide);
    const { y } = a;
    advance(a, 24, input, Math.PI / 2);
    assert.ok(a.sliding && a.y > y + 3);
    near(a.x, 0);
    near(a.eyeZ, 1.18, .01);
    advance(a, 72, input, Math.PI / 2);
    assert.ok(!a.sliding && !a.crouched);
    near(a.speed, limit);
    near(a.vx, limit);
    near(a.eyeZ, flat(), .03);
  }
});

test('jumping, stopping, falling or resetting clears a slide without restarting it', () => {
  for (const action of ['jump', 'stop', 'fall', 'reset']) {
    const ground = (_, y) => action === 'fall' && y > 12 ? 0 : flat();
    const a = advance(new GroundMotion(open, ground), 60, run);
    assert.ok(a.tick(1 / 60, slide).sliding);
    if (action === 'jump') assert.ok(a.jump());
    if (action === 'stop') a.stop();
    if (action === 'reset') a.reset(1, 1);
    advance(a, 6, slide);
    assert.equal(a.sliding, false);
    if (action === 'jump' || action === 'fall') assert.ok(!a.grounded);
    else assert.ok(a.crouched && a.speed <= 2);
  }
});

test('crouching lowers the view smoothly without moving the player through the ground', () => {
  for (const hz of [20, 60, 144]) {
    const a = new GroundMotion(open, flat);
    const down = { crouch: true };
    near(a.eyeZ, flat());
    advance(a, Math.round(hz * .1), down, 0, hz);
    assert.ok(a.eyeZ > 1.18 && a.eyeZ < flat());
    advance(a, Math.ceil(hz * .2), down, 0, hz);
    near(a.eyeZ, 1.18);
    near(a.z, flat());
    assert.ok(a.grounded && a.crouched);
    advance(a, 1, {}, 0, hz);
    assert.ok(a.eyeZ > 1.18 && a.eyeZ < flat());
    advance(a, hz, {}, 0, hz);
    near(a.eyeZ, flat());
    assert.equal(a.crouched, false);
  }
});

test('crouch overrides sprint, preserves stamina and clears on pause or reset', () => {
  const a = new GroundMotion(open, flat);
  const low = { ...run, crouch: true, right: 1 };
  advance(a, 120, low);
  near(a.speed, 2);
  assert.equal(a.running, false);
  assert.equal(a.stamina, 100);
  advance(a, 30, run);
  assert.ok(a.running && !a.crouched);
  const before = a.stamina;
  advance(a, 30, low);
  assert.ok(!a.running && a.crouched);
  near(a.stamina, before);
  a.stop();
  near(a.eyeZ, flat());
  assert.equal(a.crouched, false);
  advance(a, 30, low);
  a.reset(0, 0);
  near(a.eyeZ, flat());
  assert.equal(a.crouched, false);
});

test('jumping from crouch stands up in the air and returns to held crouch on landing', () => {
  const down = { crouch: true };
  const a = advance(new GroundMotion(open, flat), 30, down);
  assert.ok(a.jump());
  advance(a, 18, down);
  assert.ok(!a.grounded && !a.crouched);
  near(a.eyeZ, flat() + .81, .001);
  assert.equal(a.jump(), false);
  advance(a, 50, down);
  assert.ok(a.grounded && a.crouched);
  near(a.eyeZ, 1.18, .001);
});

test('jump uses gravity at different frame rates and never allows mid-air jumps', () => {
  for (const hz of [20, 60, 144]) {
    const a = new GroundMotion(open, flat);
    assert.equal(a.jump(), true);
    assert.equal(a.jump(), false);
    let high = 0;
    for (let i = 0; i < hz * .55; i++) {
      a.tick(1 / hz, walk, 0);
      high = Math.max(a.z, high);
      assert.equal(a.grounded, false);
      assert.equal(a.jump(), false);
    }
    near(high, 1.84 + .81, .001);
    advance(a, hz, {}, 0, hz);
    assert.equal(a.grounded, true);
    near(a.z, flat());
    assert.equal(a.jump(), true);
  }
});

test('stopping cancels queued input without granting a mid-air jump', () => {
  const a = advance(new GroundMotion(open, flat), 30, run);
  a.jump();
  a.stop();
  a.tick(.016, {});
  assert.equal(a.grounded, true);
  assert.equal(a.speed, 0);
  a.jump();
  a.tick(.1, walk);
  a.stop();
  assert.equal(a.jump(), false);
  assert.ok(a.z > flat());
  a.reset(11, 42);
  near(a.z, flat());
  assert.equal(a.grounded, true);
  assert.equal(a.speed, 0);
  assert.equal(a.stamina, 100);
});

test('cannot tunnel through a collision cell, even in mid-jump during a long frame', () => {
  const a = new GroundMotion((x, y) => x < 3 || x > 3.5, flat);
  const diag = { ...run, right: 1 };
  advance(a, 20, diag);
  assert.ok(a.x < 2 && a.running);
  assert.ok(a.jump());
  a.tick(2, diag, 0);
  assert.ok(!a.grounded && a.x > 2.9 && a.x < 3);
  advance(a, 80, diag);
  assert.ok(a.x > 2.9 && a.x < 3);
  assert.ok(a.y > 7);
  near(a.speed, a.vy);
});

test('feet follow a stair ramp and a curved bridge, including an uphill running jump', () => {
  const floor = (x, y) => 1.84 + Math.min(6.5, y) * 3.8 / 6.5
    + 1.326 * Math.max(0, 1 - ((y - 14) / 4.81) ** 2) ** 2;
  const a = new GroundMotion(open, floor);
  for (let i = 0; i < 240; i++) {
    if (i === 16) assert.ok(a.jump());
    a.tick(1 / 60, run);
    if (i === 17) assert.equal(a.grounded, false);
    assert.ok(a.z >= floor(a.x, a.y) - 1e-7);
    if (i > 65) assert.equal(a.grounded, true);
  }
  assert.ok(a.y > 20);
  near(a.z, 5.64);
});

test('a sudden drop produces falling and a safe landing, not flight', () => {
  const a = new GroundMotion(open, (_, y) => y < 1 ? 4 : 1.84);
  advance(a, 32, walk);
  assert.equal(a.grounded, false);
  assert.equal(a.jump(), false);
  advance(a, 90, walk);
  near(a.z, 1.84);
  assert.equal(a.grounded, true);
});
