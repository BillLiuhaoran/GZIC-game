'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const PulseState = require('../wushan/pulse.js');

test('early reload transfers only missing rounds and cannot be restarted or fired through', () => {
  const p = new PulseState();
  assert.equal(p.reload(), false);
  assert.ok(p.fire());
  assert.equal(p.fire(), false);
  assert.ok(p.reload());
  assert.equal(p.fill, 35/36);
  assert.equal(p.tick(1.2), false);
  assert.equal(p.fill, 35/36);
  assert.equal(p.reload(), false);
  assert.equal(p.fire(), false);
  assert.deepEqual([p.rounds,p.stock], [35,144]);
  assert.equal(p.tick(1.19), false);
  assert.deepEqual([p.rounds,p.stock], [35,144]);
  assert.ok(p.tick(.01));
  assert.equal(p.fill, 1);
  assert.deepEqual([p.rounds,p.stock], [36,143]);
  assert.equal(p.tick(1), false);
  assert.ok(p.fire());
});

test('partial reserves and an empty counter cannot create extra rounds', () => {
  const p = new PulseState();
  p.stock = 3;
  for (let i=0; i<36; i++) {
    assert.ok(p.fire());
    p.tick(.15);
  }
  assert.equal(p.fire(), false);
  assert.ok(p.reload());
  for (let i=0; i<144; i++) p.tick(1/60);
  assert.deepEqual([p.rounds,p.stock], [3,0]);
  assert.equal(p.reload(), false);
  p.reset();
  assert.deepEqual([p.rounds,p.stock,p.reloading], [36,144,false]);
});

test('removal, insertion and latch each occur once before the 2.4 second commit', () => {
  for (const hz of [20, 60, 144]) {
    const p = new PulseState(), cues = [];
    p.fire();
    p.reload();
    for(let i=1; i<=Math.ceil(2.4*hz); i++) {
      const done = p.tick(1/hz, name=>cues.push([name,i/hz]));
      assert.equal(done, i===Math.ceil(2.4*hz));
      if(!done) {
        assert.equal(p.fire(),false);
        assert.equal(p.reload(),false);
        assert.deepEqual([p.rounds,p.stock],[35,144]);
      }
    }
    assert.deepEqual(cues.map(c=>c[0]),['remove','insert','latch']);
    cues.forEach(([name,t])=>assert.ok(Math.abs(t - PulseState.timeline[name]) <= 1/hz));
    assert.deepEqual([p.rounds,p.stock],[36,143]);
  }
});
