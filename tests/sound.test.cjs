'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const code = fs.readFileSync(require.resolve('../wushan/sound.js'), 'utf8');

function engine(AudioContext, clock = Date) {
  const sandbox = {AudioContext, Date: clock};
  vm.runInNewContext(code, sandbox);
  return sandbox.createGameAudio();
}

function playAll(audio) {
  audio.shot();
  for (const surface of ['solid', 'water', 'foliage']) audio.hit(surface, 4);
  audio.remove();
  audio.insert();
  audio.latch();
  audio.empty();
}

test('missing, denied or suspended audio leaves the game playable', () => {
  for (const Context of [undefined, class { constructor() { throw Error('denied'); } },
    class { state = 'suspended'; resume() { return Promise.reject(Error('blocked')); } }]) {
    const audio = engine(Context);
    playAll(audio);
    audio.unlock();
    playAll(audio);
    audio.shot('range');
    audio.stop();
  }
});

class TestContext {
  state = 'running';
  destination = {};
  voices = [];
  createGain() { return {gain: {}, connect(out) { this.out = out; }}; }
  createBuffer(channels, frames, rate) {
    assert.equal(channels, 1);
    const data = new Float32Array(frames);
    return {duration: frames / rate, getChannelData: () => data};
  }
  createBufferSource() {
    const voices = this.voices;
    return {
      playbackRate: {}, connect(out) { this.out = out; },
      start(when = 0, offset = 0) { assert.equal(when, 0); this.offset = offset; voices.push(this); },
      stop() { this.stopped = true; }
    };
  }
}

test('eight bounded event clips, cached playback, distance falloff and stopping on pause', () => {
  const ctx = new TestContext(), {voices} = ctx;
  let contexts = 0;
  const audio = engine(class { constructor() { contexts++; return ctx; } });
  assert.equal(contexts, 0);
  audio.unlock();
  audio.unlock();
  assert.equal(contexts, 1);
  playAll(audio);
  assert.equal(new Set(voices.map(v => v.buffer)).size, 8);
  assert.equal(voices.length, 8);
  assert.ok(voices[5].buffer.duration < .35); // Insert finishes before latch.
  assert.ok(voices[6].buffer.duration < .5);
  for (const {buffer} of voices) {
    const pcm = buffer.getChannelData(0);
    const peak = pcm.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    assert.ok(peak > .1 && peak < .39);
    assert.ok(buffer.duration > .08 && buffer.duration < .55);
    assert.ok(Math.abs(pcm[0]) < .001 && Math.abs(pcm.at(-1)) < .001);
  }
  audio.listen([2, 3, 4], [0, 1, 0]);
  audio.hit('water', 100, [5, 30, 0]);
  assert.equal(voices.at(-1).out.out, ctx.destination);
  assert.equal(voices.at(-1).buffer, voices[2].buffer);
  assert.ok(voices.at(-1).out.gain.value < voices[2].out.gain.value);
  voices[0].onended();
  audio.stop();
  assert.equal(voices[0].stopped, undefined);
  assert.ok(voices.slice(1).every(v => v.stopped));
  audio.shot();
  assert.equal(voices.length, 10);
  assert.equal(voices.at(-1).buffer, voices[0].buffer);
});

test('only impact audio stays at a world point while the listener turns and moves', () => {
  function vector(prefix) {
    return Object.fromEntries(['X','Y','Z'].map(axis => [prefix + axis, {}]));
  }
  const read = (node, prefix) => ['X','Y','Z'].map(axis => node[prefix + axis].value);
  const ctx = new TestContext(), panners = [];
  ctx.listener = {...vector('position'), ...vector('forward'), ...vector('up')};
  ctx.createPanner = () => {
    const pan = {
      ...vector('position'),
      connect(out) { this.out = out; },
      disconnect() { this.out = null; }
    };
    panners.push(pan);
    return pan;
  };
  const audio = engine(class { constructor() { return ctx; } });
  audio.listen([5, 4, 3], [0, 1, 0]);
  audio.unlock();
  audio.shot();
  audio.remove();
  audio.insert();
  audio.latch();
  audio.empty();
  assert.equal(panners.length, 0);
  assert.equal(ctx.listener.positionX.value, undefined);
  audio.hit('solid', 3, [8, 4, 3]);
  const first = ctx.voices.at(-1);
  assert.equal(first.out.out, panners[0]);
  assert.equal(panners[0].out, ctx.destination);
  assert.equal(panners[0].panningModel, 'HRTF');
  assert.equal(panners[0].rolloffFactor, 0);
  assert.deepEqual(read(ctx.listener, 'position'), [5, 4, 3]);
  assert.deepEqual(read(ctx.listener, 'forward'), [0, 1, 0]);
  assert.equal(ctx.listener.upZ.value, 1);
  audio.listen([30, 20, 1], [3, 0, -4]);
  assert.deepEqual(read(panners[0], 'position'), [8, 4, 3]);
  assert.deepEqual(read(ctx.listener, 'position'), [30, 20, 1]);
  assert.deepEqual(read(ctx.listener, 'forward'), [.6, 0, -.8]);
  assert.deepEqual(read(ctx.listener, 'up'), [.8, 0, .6]);
  audio.hit('water', 12, [9, 7, 1], 'range');
  assert.equal(panners.length, 2);
  assert.deepEqual(read(panners[1], 'position'), [9, 7, 1]);
  first.onended();
  assert.equal(panners[0].out, null);
  assert.equal(panners[1].out, ctx.destination);
  audio.stop();
  assert.equal(panners[1].out, null);
  audio.listen([1, 1, 1], [0, 1, 0]);
  assert.deepEqual(read(ctx.listener, 'position'), [30, 20, 1]);
});

test('resume preserves the first gesture but rejects stale or paused cues', async () => {
  for (const mode of ['normal', 'paused', 'stale']) {
    let context, now = 0;
    const audio = engine(class extends TestContext {
      state = 'suspended';
      constructor() { super(); context = this; }
      resume() { return new Promise(resolve => { this.finish = resolve; }); }
    }, {now: () => now});
    audio.unlock();
    audio.shot();
    assert.equal(context.voices.length, 0);
    if (mode === 'paused') audio.stop();
    if (mode === 'stale') now += 500;
    context.state = 'running';
    context.finish();
    await Promise.resolve();
    assert.equal(context.voices.length, mode === 'normal' ? 1 : 0);
    audio.hit('solid', 12);
    assert.equal(context.voices.length, mode === 'normal' ? 2 : 1);
  }
});

test('each pulse family has its own cached action and surface clips', () => {
  const ctx = new TestContext();
  const audio = engine(class { constructor() { return ctx; } });
  audio.unlock();
  const clips = new Set();
  for (const type of ['standard', 'range', 'charge']) {
    for (const action of ['shot', 'remove', 'insert', 'latch', 'holster', 'draw', 'solid', 'water', 'foliage']) {
      const cue = target => {
        if (audio[action]) audio[action](target);
        else audio.hit(action, 8, null, target);
        const voice = ctx.voices.at(-1);
        voice.onended();
        return voice.buffer;
      };
      const buffer = cue(type);
      clips.add(buffer);
      assert.equal(cue(type), buffer);
      if (type === 'standard') assert.equal(cue(undefined), buffer);
      const peak = buffer.getChannelData(0).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      const rangePulse = type === 'range' && action === 'shot';
      assert.ok(peak > .1 && peak < (rangePulse ? .55 : .39) && buffer.duration < .55, type + ' ' + action);
    }
  }
  assert.equal(clips.size, 27);
});

test('first range shot is prebuilt, starts on the audio clock and is never replayed on resume', async () => {
  const ctx = new TestContext();
  let wake, now = 0, prepared;
  ctx.state = 'suspended';
  ctx.resume = () => new Promise(resolve => { wake = resolve; });
  ctx.createBuffer = (...args) => prepared = TestContext.prototype.createBuffer(...args);
  const audio = engine(class { constructor() { return ctx; } }, {now: () => now});
  audio.unlock();
  const ready = prepared;
  assert.ok(ready);
  assert.equal(ctx.voices.length, 0);
  audio.shot('range');
  assert.equal(ctx.voices.length, 1);
  assert.equal(ctx.voices[0].buffer, ready);
  assert.equal(ctx.voices[0].offset, 0);
  now = 400;
  ctx.state = 'running';
  wake();
  await Promise.resolve();
  assert.equal(ctx.voices.length, 1);
  const pcm = ready.getChannelData(0);
  const attack = pcm.findIndex(x => Math.abs(x) >= .05);
  const first = pcm.subarray(0, 3200);
  const rms = Math.sqrt(first.reduce((sum, x) => sum + x * x, 0) / first.length);
  assert.ok(attack >= 0 && attack < 32, 'attack inside 1 ms');
  assert.ok(rms > .09, 'audible first 100 ms');
  assert.ok(Math.abs(pcm.reduce((max, x) => Math.max(max, Math.abs(x)), 0) - .54) < .001);
  for (let i = 0; i < 11; ++i) audio.hit('solid', 4, null, 'range');
  audio.shot('range');
  assert.ok(ctx.voices[0].stopped);
  assert.equal(ctx.voices.length, 13);
  assert.equal(ctx.voices.at(-1).buffer, ready);
  assert.notEqual(ctx.voices.at(-2).buffer, ready);
});

test('soft ceiling covers combined range and impact clips with transparent normal levels', () => {
  const ctx = new TestContext();
  ctx.createWaveShaper = () => ({connect(out) { this.out = out; }});
  const audio = engine(class { constructor() { return ctx; } });
  audio.unlock();
  audio.shot('range');
  audio.hit('solid', 0, null, 'range');
  const bus = ctx.voices[0].out;
  assert.equal(ctx.voices[1].out, bus);
  assert.equal(bus.out.out, ctx.destination);
  const curve = bus.out.curve;
  assert.ok(Math.max(...curve) < .96 && Math.min(...curve) > -.96);
  for (let i = 0; i < curve.length; ++i) {
    const level = (2 * i / (curve.length - 1) - 1) / bus.gain.value;
    if (Math.abs(level) <= .8) assert.equal(curve[i], level);
    if (i) assert.ok(curve[i] >= curve[i - 1]);
  }
});

test('windup rises in pitch, chimes on time, reuses buffers and cancels independently', () => {
  const ctx = new TestContext(), {voices} = ctx;
  const audio = engine(class { constructor() { return ctx; } });
  audio.unlock();
  audio.shot('standard');
  audio.chargeStart(1.5);
  const first = voices[1], pcm = first.buffer.getChannelData(0);
  const windowAt = t => pcm.subarray(t * 32000, (t + .1) * 32000);
  const cycles = samples => samples.reduce((n, x, i) => n + (x > 0 && samples[i - 1] <= 0), 0);
  assert.ok(cycles(windowAt(1.3)) > cycles(windowAt(.1)) * 3);
  assert.ok(Math.max(...windowAt(1.5)) > .1);
  assert.ok(first.buffer.duration > 1.5 && first.buffer.duration < 1.75);
  audio.chargeStart(1.5);
  assert.ok(first.stopped);
  assert.equal(voices[2].buffer, first.buffer);
  first.onended(); // Old cleanup must not cancel or orphan the replacement.
  audio.chargeStop();
  assert.ok(voices[2].stopped);
  assert.equal(voices[0].stopped, undefined);
  audio.chargeStart(.7);
  assert.ok(voices[3].buffer.duration > .7 && voices[3].buffer.duration < .95);
  audio.stop();
  assert.ok(voices.every(v => v.stopped));
  for (let i = 0; i < 20; i++) audio.shot('charge');
  assert.equal(voices.length, 4 + 12);
});

test('canceling while waking drops only the old windup, keeping its replacement in sync', async () => {
  const ctx = new TestContext();
  let wake, now = 0;
  ctx.state = 'suspended';
  ctx.resume = () => new Promise(resolve => { wake = resolve; });
  const audio = engine(class { constructor() { return ctx; } }, {now: () => now});
  audio.unlock();
  audio.holster('standard');
  audio.chargeStart(.6);
  audio.chargeStop();
  audio.chargeStart(1.2);
  now = 75;
  ctx.state = 'running';
  wake();
  await Promise.resolve();
  assert.equal(ctx.voices.length, 2);
  assert.equal(ctx.voices[0].offset, 0);
  assert.equal(ctx.voices[1].offset, .075);
  assert.ok(ctx.voices[1].buffer.duration > 1.2);
  audio.chargeStop();
  assert.ok(ctx.voices[1].stopped);
});
