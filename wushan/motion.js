// Horizontal coordinates and absolute eye heights follow the Wushan renderer.
(() => {
  'use strict';

  const WALK = 8.4, RUN = 12.7, CROUCH_SPEED = 2;
  const SPRINT_ONSET = 4.25, SLIDE_TIME = 1.25, SLIDE_BOOST = 1.25;
  const PUSH_TIME = .16, PUSH_DISTANCE = .35;
  const CROUCH_DROP = .66, CROUCH_TIME = .2;
  const GRAVITY = 18, TAKEOFF = 5.4, STEP = 0.36;
  const MAX_DT = 1 / 240;
  const IDLE = { forward: 0, right: 0, sprint: false, crouch: false };

  class GroundMotion {
    constructor(free, floor) {
      this.free = free;
      this.floor = floor;
      this.reset(0, 0);
    }

    reset(x, y) {
      this.x = x;
      this.y = y;
      this.z = this.floor(x, y);
      this.grounded = true;
      this.vz = this.phase = 0;
      this.refillStamina();
      this.stop();
      return this;
    }

    refillStamina() {
      this.stamina = 100;
      this.exhausted = false;
      this.recovery = 0;
    }

    stop() {
      // A pause or loss of focus must not grant another jump in mid-air.
      this.vx = this.vy = this.speed = this.bob = this.landing = 0;
      this.running = this.queued = this.crouched = false;
      this.sliding = this.wasForward = this.heldCrouch = false;
      this.slideBrake = 0;
      this.pushLeft = 0;
      this.paceScale = 1;
      this.crouchProgress = 0;
    }

    get eyeZ() {
      // floorZ already includes standing eye height. Keep the collision reference intact.
      const t = this.crouchProgress;
      return this.z + this.bob - CROUCH_DROP * t * t * (3 - 2 * t);
    }

    jump() {
      if (!this.grounded || this.queued) return false;
      this.queued = true;
      return true;
    }

    pushBack(yaw) {
      // Keep the release direction fixed even if the player turns.
      this.pushX = -Math.sin(yaw) * PUSH_DISTANCE;
      this.pushY = -Math.cos(yaw) * PUSH_DISTANCE;
      this.pushLeft = PUSH_TIME;
    }

    tick(dt, input = IDLE, yaw = 0) {
      if (!(dt > 0) || !Number.isFinite(dt)) return this;
      // Ignore time spent in a suspended tab. Even a boosted slide
      // travels less than 7 cm per collision sample.
      const elapsed = Math.min(dt, 0.15);
      const steps = Math.ceil(elapsed / MAX_DT);
      const f = input.forward || 0, r = input.right || 0;
      const sprint = !!input.sprint, crouch = !!input.crouch;
      this.paceScale = input.paceScale || 1;
      // Clear exhaustion before checking sprint eligibility on the first step.
      if (input.fullStamina) this.refillStamina();
      const s = Math.sin(yaw), c = Math.cos(yaw);
      // Consume the edge even in mid-air, so holding Ctrl through a landing
      // never starts a slide. The sprint must already have been moving forward.
      if (crouch && !this.heldCrouch && this.grounded && !this.queued &&
          this.running && this.wasForward && !this.exhausted && sprint && f > 0 &&
          this.vx * s + this.vy * c > .05) {
        this.sliding = true;
        // A single boost on entry. Cap chained jumps at the same slide peak.
        const peak = Math.min(this.speed, RUN*this.paceScale) * SLIDE_BOOST;
        const gain = peak / this.speed;
        this.vx *= gain;
        this.vy *= gain;
        this.speed = peak;
        this.slideBrake = (this.speed - CROUCH_SPEED) / SLIDE_TIME;
        this.recovery = Math.max(this.recovery, SLIDE_TIME);
      }
      this.heldCrouch = crouch;
      this.wasForward = f > 0;
      const unit = 1 / Math.max(1, Math.hypot(f, r));
      const dx = (s * f + c * r) * unit;
      const dy = (c * f - s * r) * unit;
      let stopped = false;
      for (let i = 0; i < steps; i++) {
        const wasSliding = this.sliding;
        this.advance(elapsed / steps, stopped?0:dx, stopped?0:dy, sprint, crouch);
        if (!input.fullStamina) this.updateStamina(elapsed / steps);
        // A wall ended this slide. Don't reaccelerate into it in the same frame.
        if (wasSliding && !this.speed) stopped = true;
      }
      return this;
    }

    canEnter(x, y) {
      return this.free(x, y) && this.floor(x, y) <= this.z + (this.grounded ? STEP : 0.05);
    }

    advance(dt, dx, dy, sprint, crouch) {
      const takeoff = this.queued;
      if (takeoff) {
        this.queued = this.grounded = this.sliding = false;
      }
      const boost = sprint && !this.sliding && !crouch && !this.exhausted && (dx !== 0 || dy !== 0);
      if (this.sliding) {
        // Brake along the original velocity, regardless of view direction.
        const scale = Math.max(CROUCH_SPEED, this.speed - this.slideBrake * dt) / this.speed;
        this.vx *= scale;
        this.vy *= scale;
      } else {
        const limit = (boost ? RUN : crouch && this.grounded ? CROUCH_SPEED : WALK)*this.paceScale;
        const ax = dx * limit - this.vx, ay = dy * limit - this.vy;
        let accel = 6;
        if (this.grounded) {
          if (!boost && this.speed > WALK + .05) accel = 96;
          else if (!dx && !dy) accel = 64;
          else accel = crouch && this.speed < CROUCH_SPEED ? 23 : 46;
        }
        const amount = Math.min(1, accel * dt / (Math.hypot(ax, ay) || 1));
        this.vx += ax * amount;
        this.vy += ay * amount;
      }

      // Resolve each axis separately to slide along the original map's walls.
      const x = this.x + this.vx * dt, y = this.y + this.vy * dt;
      if (this.canEnter(x, this.y)) this.x = x;
      else this.vx = 0;
      if (this.canEnter(this.x, y)) this.y = y;
      else this.vy = 0;
      this.speed = Math.hypot(this.vx, this.vy);
      if (this.speed < 0.0001) this.speed = this.vx = this.vy = 0;
      this.running = boost && this.speed > SPRINT_ONSET;

      if (this.pushLeft > 0) {
        // Integrate a linearly fading displacement separately from input.
        // A blocked push ends immediately and cannot carry us off a ledge.
        const left = Math.max(0, this.pushLeft - dt);
        const fraction = (this.pushLeft ** 2 - left ** 2) / PUSH_TIME ** 2;
        const px = this.x + this.pushX * fraction, py = this.y + this.pushY * fraction;
        if (this.canEnter(px, py) && (!this.grounded || this.z - this.floor(px, py) <= STEP)) {
          this.x = px;
          this.y = py;
          this.pushLeft = left;
        } else {
          this.pushLeft = 0;
        }
      }

      const ground = this.floor(this.x, this.y);
      if (takeoff) {
        // Baibu's steepest ramp rises at 7.4 m/s at full sprint. Leave
        // some upward speed relative to it, but cap the boost at abrupt steps.
        const rise = (ground - this.z) / dt;
        const cap = 9.1 * Math.max(1,this.speed / RUN);
        this.vz = Math.max(TAKEOFF, Math.min(cap, rise + 1.6));
      }
      if (this.grounded && this.z - ground <= STEP) {
        this.z = ground;
      } else {
        this.grounded = false;
        this.z += this.vz * dt - GRAVITY * dt * dt / 2;
        this.vz -= GRAVITY * dt;
        if (this.z <= ground) {
          this.landing = -Math.min(0.046, Math.max(0, -this.vz) * 0.008);
          this.z = ground;
          this.vz = 0;
          this.grounded = true;
        }
      }

      if (!this.grounded || this.speed <= CROUCH_SPEED + .0001) this.sliding = false;
      this.crouched = (crouch || this.sliding) && this.grounded;
      const change = (this.crouched ? dt : -dt) / CROUCH_TIME;
      this.crouchProgress = Math.min(1, Math.max(0, this.crouchProgress + change));

      // No camera roll or FOV change. A short, damped offset softens landings.
      const pace = this.sliding ? 0 : Math.min(1, this.speed / RUN);
      if (this.grounded) this.phase += dt * (10 + 10 * pace);
      const stride = this.grounded ? 0.022 * pace * Math.sin(this.phase) : 0;
      this.bob += (stride + this.landing - this.bob) * (1 - Math.exp(-30 * dt));
      this.landing *= Math.exp(-14 * dt);
      if (!this.speed && Math.abs(this.bob) < 0.0001) this.bob = 0;
    }

    updateStamina(dt) {
      if (this.running) {
        this.stamina = Math.max(0, this.stamina - 10 * dt);
        this.recovery = 0.8;
        if (this.stamina === 0) this.exhausted = true;
      } else if (this.recovery > 0) {
        this.recovery -= dt;
      } else {
        this.stamina = Math.min(100, this.stamina + 20 * dt);
        if (this.stamina >= 30) this.exhausted = false;
      }
    }
  }

  globalThis.GroundMotion = GroundMotion;
  if (typeof module !== 'undefined' && module.exports) module.exports = GroundMotion;
})();
