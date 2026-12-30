// Game state advances on the same clock as movement, including map pauses.
(() => {
  'use strict';
  // Tunable values for the fictional tools. Damage is in game points.
  const profiles = Object.freeze({
    standard: {name:'脉冲器',model:'PX-36',color:'#75f7db',capacity:36,stock:144,interval:.13,damage:18,burstScale:1,automatic:true},
    range: {name:'远视仪',model:'SQ-8',color:'#ffcf62',capacity:8,stock:40,interval:.27,damage:96,burstScale:1.24,zoom:3},
    charge: {name:'聚能器',model:'AR-5',color:'#d6a4ff',capacity:5,stock:25,interval:.4,damage:78,burstScale:1.9,chargeTime:5,reloadTime:5,radius:4.6},
    dual: {name:'双枪',model:'双枪',color:'#83ceff',capacity:1,stock:0,infinite:true,interval:.14,damage:15,burstScale:.8,automatic:true},
    axe: {name:'长斧',model:'长斧',color:'#ffa370',capacity:1,stock:0,infinite:true,interval:.72,damage:110,burstScale:1.2,reach:2.65}
  });
  // The 3D animation and sounds use the same game clock, including on slow frames.
  const timeline = Object.freeze({remove:.4, insert:1.55, latch:1.9, end:2.4});
  class PulseState {
    static timeline = timeline;
    static profiles = profiles;
    constructor(type='standard') {
      this.type=type;
      this.profile=profiles[type];
      this.reset();
    }

    reset() {
      this.rounds = this.profile.capacity;
      this.stock = this.profile.stock;
      this.remaining = this.cooldown = 0;
    }

    get reloading() { return this.remaining > 0; }
    get reloadTime() { return this.profile.reloadTime ?? timeline.end; }
    // Map real seconds onto the shared animation and audio keyframes.
    get elapsed() { return this.reloading ? this.reloadTime - this.remaining : 0; }
    get reloadPose() { return this.elapsed * (timeline.end / this.reloadTime); }
    get fill() { return this.rounds / this.profile.capacity; }

    reload() {
      if (this.reloading || this.rounds === this.profile.capacity || !this.stock) return false;
      this.remaining = this.reloadTime;
      return true;
    }

    fire() {
      if (this.reloading || this.cooldown > 0 || !this.rounds) return false;
      if(!this.profile.infinite)this.rounds--;
      this.cooldown = this.profile.interval;
      return true;
    }

    tick(dt, onCue) {
      this.cooldown = Math.max(0, this.cooldown - dt);
      if (!this.reloading) return false;
      const before = this.reloadPose;
      this.remaining = Math.max(0, this.remaining - dt);
      const after = this.reloading ? this.reloadPose : timeline.end;
      for (const cue of ['remove','insert','latch']) {
        if (before + 1e-8 < timeline[cue] && after + 1e-8 >= timeline[cue]) onCue?.(cue);
      }
      if (this.remaining > 1e-8) return false;
      this.remaining = 0;
      const amount = Math.min(this.profile.capacity - this.rounds, this.stock);
      this.rounds += amount;
      this.stock -= amount;
      return true;
    }
  }
  globalThis.PulseState = PulseState;
  if (typeof module !== 'undefined' && module.exports) module.exports = PulseState;
})();
