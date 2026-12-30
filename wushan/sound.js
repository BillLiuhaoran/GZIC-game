// Original pulse cues. Mix each short clip once, then reuse it across the session.
(() => {
  'use strict';

  // Each warning is a single spatial voice, ending just before the action.
  const warnings = {caller:1.48, leaper:.81, heavy:1.39};

  function synth(ctx, name, type, duration) {
    const rate = 32000, tau = 2 * Math.PI;
    const mix = new Float32Array(Math.ceil(rate * (name === 'windup' ? duration + .24 : duration ?? .55)));
    // A bright glassy range pulse and a lower, beating charge chord.
    const range = type === 'range', charge = type === 'charge';
    const tuning = range ? 1.38 : charge ? .72 : 1;
    let length = 0, peak = .22;

    function layer(start, decay, level, sample, rise = .0015) {
      const offset = Math.round(start * rate);
      const count = Math.min(mix.length - offset, Math.ceil(6 * decay * rate));
      const fade = Math.exp(-1 / (rate * decay));
      for (let i = 0; i < count; ++i) {
        const edge = Math.min(1, i / (rise * rate), (count - i) / 96);
        mix[offset + i] += level * edge * sample(i / rate);
        level *= fade;
      }
      length = Math.max(length, offset + count);
    }

    function tone(at, decay, level, from, to = from) {
      // The pitch settles quickly, leaving a short resonant tail.
      let phase = 0;
      layer(at, decay, level, t => {
        phase += tau * tuning / rate * (to + (from - to) * Math.exp(-3 * t / decay));
        return Math.sin(phase);
      });
    }

    function noise(at, decay, level, low, high, rise) {
      const a = 1 - Math.exp(-tau * tuning * low / rate), b = 1 - Math.exp(-tau * tuning * high / rate);
      let slow = 0, fast = 0;
      layer(at, decay, level, () => {
        const n = Math.random() * 2 - 1;
        slow += (n - slow) * a;
        fast += (n - fast) * b;
        return fast - slow;
      }, rise);
    }

    switch (name) {
      case 'caller':
        // Three increasingly urgent, beating calls from the resonator.
        peak = .29;
        for (const [at,hz] of [[0,340],[.48,430],[.84,540]]) {
          noise(at,.18,.76,280,1450,.028);
          tone(at,.19,.55,hz*.68,hz);
          tone(at,.17,.38,hz*.71,hz+9);
          tone(at,.13,.14,hz*1.45,hz*2);
        }
        break;
      case 'leaper':
        // A quick double intake with an upward whistle on the second breath.
        peak = .32;
        noise(0,.083,1.1,480,3200,.035);
        tone(0,.066,.19,425,235);
        noise(.19,.175,1.6,720,4100,.12);
        layer(.21,.24,.28,t=>Math.sin(tau*(498*t+680*t*t)),.12);
        break;
      case 'heavy':
        // Uneven footfalls and a low growl with midrange harmonics.
        peak = .37;
        noise(0,.55,1,95,960,.14);
        for (const at of [0,.58,.95]) {
          tone(at,.15,.85,192,76);
          tone(at,.11,.38,375,151);
          noise(at,.089,1.2,190,1840);
        }
        break;
      case 'sweep':
        noise(0,.079,.93,180,1880,.045);
        tone(.048,.069,.39,274,62);
        break;
      case 'twin':
        noise(0,.038,1,540,6600);
        tone(0,.045,.73,650,156);
        tone(.022,.036,.36,1370,865);
        break;
      case 'guard':
        noise(0,.06,.8,260,1380);
        tone(.035,.032,.65,240,100);
        break;
      case 'toss':
        noise(0,.071,.89,430,3110,.03);
        break;
      case 'lure':
        noise(0,.03,.9,315,2000);
        tone(.035,.084,.65,420,1260);
        break;
      case 'ping':
        tone(0,.051,.63,1180,1560);
        tone(.064,.026,.43,1740);
        break;
      case 'pop':
        peak=.52;
        tone(0,.124,.93,216,46);
        noise(.005,.133,1,100,2200);
        tone(.06,.081,.36,1360,182);
        break;
      case 'flame':
        peak=.36;
        noise(0,.024,.87,1900,7920);
        for(let j=0;j<6;j++)tone(j*.018,.041,.25,3100-j*231,1200);
        noise(.017,.141,1,190,1670,.022);
        break;
      case 'crackle':
        peak=.11;
        noise(0,.129,.73,520,3790,.03);
        for(const t of [.039,.097,.173])noise(t,.012,.65,900,5600);
        break;
      case 'windup': {
        peak = .145;
        let phase = 0, beat = 0;
        length = Math.round(duration * rate);
        for (let i = 0; i < length; ++i) {
          const u = i / length;
          phase += tau / rate * (110 + 588 * u * u);
          beat += tau / rate * (3 + 15 * u * u);
          const edge = Math.min(1, i / 380, (length - i) / 380);
          const swell = (.12 + .48 * u) * (.77 + .23 * Math.cos(beat));
          mix[i] = edge * swell * (Math.sin(phase) + .24 * Math.sin(phase * 2));
        }
        // The completion chime and rise belong to one cancellable source.
        tone(duration, .035, .84, 1047);
        tone(duration + .04, .032, .6, 1396);
        break;
      }
      case 'shot':
        peak = .37;
        if (range) {
          // Immediate bright attack and a sustained midrange, even on small speakers.
          peak = .54;
          noise(0, .014, .93, 820, 6750, .00045);
          tone(0, .037, .58, 1650, 482);
          tone(0, .064, .55, 350, 145);
          tone(.016, .075, .25, 740, 828);
          tone(.058, .045, .13, 1242);
          noise(.026, .043, .48, 1040, 4390);
          break;
        }
        if (charge) {
          noise(0, .037, 1.35, 310, 6500);
          tone(0, .058, .68, 1600, 233);
          tone(.005, .087, .82, 450, 92);
          tone(.018, .082, .41, 201, 101);
          noise(.069, .074, 1.23, 180, 2400, .018);
          tone(.094, .063, .3, 780, 190);
          break;
        }
        noise(0, .021, 1.45, 480, 8000);
        tone(0, .039, .33, 1240, 350);
        tone(.003, .057, .78, 235, 76);
        noise(.009, .062, 1.1, 90, 1750);
        noise(.064, .052, .48, 160, 2500, .01);
        break;
      case 'water':
        noise(0, .08, 1.45, 270, 4800, .007);
        tone(.008, .035, .38, 135, 270);
        tone(.049, .029, .24, 420, 755);
        tone(.104, .025, .14, 590, 1050);
        break;
      case 'foliage':
        noise(0, .023, .9, 850, 7100);
        noise(.037, .036, .77, 430, 3900, .008);
        noise(.094, .045, .48, 1500, 5800, .014);
        break;
      case 'solid':
        peak = .27;
        noise(0, .025, 1.45, 280, 6100);
        tone(0, .019, .6, 760, 265);
        tone(.009, .037, .17, 2110, 1780);
        noise(.041, .027, .61, 1200, 7700);
        break;
      case 'remove':
        noise(0, .026, 1, 670, 7800);
        tone(.01, .026, .34, 580, 213);
        noise(.046, .072, 1.18, 175, 2450, .036);
        tone(.058, .052, .14, 498, 185);
        break;
      case 'insert':
        peak = .18;
        noise(0, .054, 1.14, 310, 2850, .018);
        tone(.01, .051, .17, 214, 585);
        noise(.118, .032, .84, 680, 4370, .013);
        break;
      case 'latch':
        peak = .24;
        noise(0, .018, 1.12, 490, 6100);
        tone(.004, .031, .43, 286, 142);
        noise(.038, .015, .6, 870, 5450);
        tone(.039, .025, .18, 698);
        tone(.084, .039, .14, 1047);
        break;
      case 'holster':
        peak = .155;
        noise(0, .031, 1.1, 390, 3150, .009);
        tone(.006, .026, .32, 650, 175);
        noise(.066, .012, .8, 820, 5800);
        break;
      case 'draw':
        peak = .19;
        noise(0, .024, 1.13, 280, 3800, .005);
        tone(.007, .028, .39, 208, 550);
        noise(.055, .014, .86, 610, 5000);
        tone(.061, .026, .22, 825);
        break;
      case 'empty':
        peak = .14;
        noise(0, .009, 1, 820, 4900);
        tone(.004, .024, .43, 215, 152);
        break;
    }

    if (name === 'solid' || name === 'foliage' || name === 'water') {
      if (range) tone(.024, .048, .18, 1230, 850);
      if (charge) tone(.015, .078, .45, 355, 96);
    } else if (['remove','insert','latch','draw','holster'].includes(name)) {
      const down = name === 'remove' || name === 'holster';
      if (range) {
        tone(.018, .024, .24, down ? 930 : 620);
        tone(.067, .026, .21, down ? 620 : 930);
      }
      if (charge) {
        tone(0, .038, .55, down ? 340 : 155, down ? 120 : 270);
        noise(.077, .021, .85, 170, 2200);
      }
    }

    let max = .001;
    for (let i = 0; i < length; ++i) max = Math.max(max, Math.abs(mix[i]));
    const clip = ctx.createBuffer(1, length, rate), samples = clip.getChannelData(0);
    for (let i = 0; i < length; ++i) samples[i] = mix[i] * peak / max;
    return clip;
  }

  // Leave ordinary levels unchanged. Bend only loud overlapping cues towards
  // ±0.95, without a compressor's look-ahead delay on the first transient.
  function mixBus(ctx) {
    if (!ctx.createWaveShaper) return ctx.destination;
    const bus = ctx.createGain(), ceiling = ctx.createWaveShaper();
    const curve = new Float32Array(2049);
    bus.gain.value = .25; // map the sum of voices in [-4, 4] to [-1, 1]
    for (let i = 0; i < curve.length; ++i) {
      const x = (i - 1024) / 256;
      curve[i] = Math.abs(x) <= .8 ? x :
        Math.sign(x) * (.8 + .15 * Math.tanh((Math.abs(x) - .8) / .15));
    }
    ceiling.curve = curve;
    bus.connect(ceiling);
    ceiling.connect(ctx.destination);
    return bus;
  }

  function createGameAudio() {
    const clips = new Map(), active = new Set(), spatial = new Set();
    let ctx, bus, waking = null, charging = null, eye, direction;
    function clip(family, name, duration) {
      const key = family + '/' + name;
      // Keep only the most recent windup duration if the profile changes.
      const cached = clips.get(key);
      if (cached && cached.duration === duration) return cached.buffer;
      const buffer = synth(ctx, name, family, duration);
      clips.set(key, {duration, buffer});
      return buffer;
    }
    const validPoint = v => v && Number.isFinite(v[0]) && Number.isFinite(v[1]) && Number.isFinite(v[2]);
    function position(node, point) {
      node.positionX.value = point[0];
      node.positionY.value = point[1];
      node.positionZ.value = point[2];
    }
    function updateListener() {
      const listener = ctx.listener;
      if (!listener?.forwardX || !validPoint(eye) || !validPoint(direction)) return false;
      const [x, y, z] = direction, horizontal = Math.hypot(x, y);
      const length = Math.hypot(horizontal, z);
      if (!length) return false;
      // Keep Wushan's Z-up world coordinates. Up stays orthogonal when looking down.
      position(listener, eye);
      listener.forwardX.value = x / length;
      listener.forwardY.value = y / length;
      listener.forwardZ.value = z / length;
      listener.upX.value = horizontal ? -x / horizontal * z / length : 0;
      listener.upY.value = horizontal ? -y / horizontal * z / length : -Math.sign(z);
      listener.upZ.value = horizontal / length;
      return true;
    }
    function listen(location, forward) {
      eye = location;
      direction = forward;
      if (spatial.size) updateListener();
    }
    function impactPanner(point) {
      if (!validPoint(point) || !ctx.createPanner) return null;
      try {
        if (!updateListener()) return null;
        const pan = ctx.createPanner();
        pan.panningModel = 'HRTF';
        pan.rolloffFactor = 0; // hit() already applies the distance gain.
        position(pan, point);
        pan.connect(bus);
        spatial.add(pan);
        return pan;
      } catch { return null; } // Partial Web Audio implementations can still mix mono.
    }
    function unlock() {
      try {
        if (!ctx || ctx.state === 'closed') {
          const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
          if (!Audio) return;
          ctx = new Audio({latencyHint: 'interactive'});
          bus = mixBus(ctx);
          active.clear();
          spatial.clear();
          waking = charging = null;
          // Prepare on the first user gesture, before the first range shot.
          if (ctx.createBuffer) clip('range', 'shot');
        }
        if (ctx.state === 'running' || waking) return;
        const pending = waking = [];
        ctx.resume().then(() => {
          if (waking !== pending) return;
          waking = null;
          // Keep the first gesture's cues, but don't replay stale audio after a prompt.
          for (const cue of pending) {
            const age = Math.max(0, Date.now() - cue.at);
            if (age < 250) play(cue.name, cue.options, cue.options.duration ? age / 1000 : 0);
          }
        }, () => { if (waking === pending) waking = null; });
      } catch { waking = null; }
    }
    function play(name, options = {}, offset = 0) {
      if (!ctx?.createBufferSource || !ctx.createBuffer) return;
      const {type, gain = 1, variation = 0, point, duration} = options;
      const priority = name === 'shot' && type === 'range';
      const warning = Object.hasOwn(warnings, name);
      // A suspended context holds its own clock. Schedule the pulse now so
      // it can sound on its first audio block, even if resume() resolves late.
      if (ctx.state !== 'running' && !(priority && waking)) {
        if (waking && waking.length < 4) {
          const snapshot = validPoint(point) ? {...options, point: [...point]} : options;
          waking.push({name, options: snapshot, at: Date.now()});
        }
        return;
      }
      if (active.size >= 12) {
        if (!priority && !warning) return;
        // Make room for a warning without cutting off a charged or range cue.
        const oldest = warning ? [...active].find(v=>!v.protectedCue) : active.values().next().value;
        if (!oldest) return;
        oldest.stop();
        active.delete(oldest);
      }
      const family = type === 'range' || type === 'charge' ? type : 'standard';
      const voice = ctx.createBufferSource();
      voice.protectedCue = priority || warning || name === 'windup';
      voice.buffer = clip(family, name, duration);
      voice.playbackRate.value = 1 + variation * (Math.random() * 2 - 1);
      const pan = impactPanner(point), output = pan || bus;
      if (gain === 1) voice.connect(output);
      else {
        const volume = ctx.createGain();
        volume.gain.value = gain;
        voice.connect(volume);
        volume.connect(output);
      }
      voice.onended = () => {
        active.delete(voice);
        if (charging === voice) charging = null;
        if (pan && spatial.delete(pan)) pan.disconnect();
      };
      voice.start(0, offset);
      active.add(voice);
      if (name === 'windup') charging = voice;
    }
    function hit(kind, distance = 0, point, type) {
      const name = kind === 'water' || kind === 'foliage' ? kind : 'solid';
      const meters = Number.isFinite(distance) ? Math.max(0, distance) : 0;
      play(name, {type, gain: .22 + .78 / (1 + meters / 32), variation: .08, point});
    }
    function warning(kind, point) {
      if (!Object.hasOwn(warnings, kind)) return;
      const meters = validPoint(point) && validPoint(eye) ?
        Math.hypot(point[0]-eye[0], point[1]-eye[1], point[2]-eye[2]) : 0;
      play(kind, {point, duration:warnings[kind], gain:.45+.55/(1+meters/18)});
    }
    function chargeStop() {
      if (waking) {
        const queued = waking.findIndex(cue => cue.name === 'windup');
        if (queued >= 0) waking.splice(queued, 1);
      }
      if (charging) {
        charging.stop();
        active.delete(charging);
        charging = null;
      }
    }
    function chargeStart(duration) {
      chargeStop();
      const seconds = Number.isFinite(duration) ? Math.max(.05, Math.min(10, duration)) : 1.2;
      play('windup', {duration: seconds});
    }
    function stop() {
      for (const voice of active) voice.stop();
      for (const pan of spatial) pan.disconnect();
      active.clear();
      spatial.clear();
      waking = charging = null;
    }
    const cue = (name, variation = 0) => type => play(name, {type, variation});
    return {unlock, stop, listen, hit, warning, chargeStart, chargeStop, action:(name,point)=>play(name,{point,variation:.04}),
      shot:type=>play(type==='axe'?'sweep':type==='dual'?'twin':'shot',{type,variation:.035}),
      remove: cue('remove'), insert: cue('insert'), latch: cue('latch'),
      holster: cue('holster'), draw: cue('draw'), empty: () => play('empty')};
  }

  globalThis.createGameAudio = createGameAudio;
  if (typeof module !== 'undefined' && module.exports) module.exports = createGameAudio;
})();
