/* Fixed-timestep vehicle physics with Engine Start/Stop ignition, rock-solid ground following (zero false bounce/shake!), punchy BMW M4 torque & smooth drift transitions */
window.HD = window.HD || {};

(function (HD) {
  'use strict';

  const M = HD.Math;
  const W = HD.World;

  const MAX_RPM = 7400;
  const IDLE_RPM = 880;
  const GRAVITY = 23.0;

  function CarPhysics(preset) {
    this.preset = preset || HD.Cars.PRESETS[0];
    this.engineOn = false;
    this.ignitionTimer = 0; // crank/flare animation timer
    this.reset(0, 425, Math.PI * 0.5);
  }

  CarPhysics.prototype.setPreset = function (preset) {
    this.preset = preset;
  };

  CarPhysics.prototype.startEngine = function () {
    if (this.engineOn) return false;
    this.engineOn = true;
    this.ignitionTimer = 0.85; // flare RPM needle up to ~3200 then settle to idle
    return true;
  };

  CarPhysics.prototype.stopEngine = function () {
    this.engineOn = false;
    this.ignitionTimer = 0;
  };

  CarPhysics.prototype.reset = function (x, z, yaw) {
    const g = W.getGroundInfo(x, z, true);
    this.x = x;
    this.y = g.height;
    this.z = z;
    this.prevGroundY = g.height;
    this.yaw = yaw !== undefined ? yaw : Math.PI * 0.5;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.speed = 0;
    this.speedKmh = 0;
    this.forwardSpeed = 0;
    this.lateralSpeed = 0;
    this.steerAngle = 0;
    this.wheelSpin = 0;

    // Suspension & sprung body state
    this.grounded = true;
    this.airTime = 0;
    this.pitch = 0;
    this.roll = 0;
    this.bodyPitch = 0;
    this.bodyRoll = 0;
    this.bodyPitchVel = 0;
    this.bodyRollVel = 0;
    this.bodyBounce = 0;
    this.bodyBounceVel = 0;
    this.wheelOffsets = [0, 0, 0, 0];

    // Drivetrain
    this.gear = 1;
    this.rpm = this.engineOn ? IDLE_RPM : 0;
    this.throttle = 0;
    this.brake = 0;
    this.reverse = false;
    this.handbrake = false;
    this.boost = 100;
    this.boostActive = false;
    this.surface = W.SURFACES.ASPHALT;
    this.tireSlip = 0;
    this.driftAngle = 0;
    this.lastImpact = 0;
    this.collisionEvent = 0;
    this.shiftKickTimer = 0;

    // Skill chain
    this.chainPoints = 0;
    this.chainMult = 1;
    this.chainTimer = 0;
    this.chainLabel = '';
    this.bankedEvent = null;
    this.wreckedEvent = false;
    this.nearMissCooldown = 0;
    this.horn = false;
  };

  CarPhysics.prototype.addSkill = function (label, points) {
    if (points <= 0) return;
    this.chainPoints += points;
    this.chainTimer = 3.2;
    this.chainLabel = label;
    if (this.chainPoints > 400) this.chainMult = Math.min(5, 1 + Math.floor(this.chainPoints / 600));
  };

  CarPhysics.prototype.bankChain = function () {
    if (this.chainPoints >= 50) {
      this.bankedEvent = { points: Math.round(this.chainPoints * this.chainMult), label: this.chainLabel, mult: this.chainMult };
    }
    this.chainPoints = 0; this.chainMult = 1; this.chainTimer = 0; this.chainLabel = '';
  };

  CarPhysics.prototype.breakChain = function () {
    if (this.chainPoints >= 100) this.wreckedEvent = true;
    this.chainPoints = 0; this.chainMult = 1; this.chainTimer = 0; this.chainLabel = '';
  };

  CarPhysics.prototype.step = function (input, dt, trafficList, destructibleList) {
    const p = this.preset;
    this.collisionEvent = 0;
    this.bankedEvent = null;
    this.wreckedEvent = false;
    this.waterResetEvent = false;
    this.horn = !!input.horn;
    if (this.nearMissCooldown > 0) this.nearMissCooldown -= dt;
    if (this.ignitionTimer > 0) this.ignitionTimer = Math.max(0, this.ignitionTimer - dt);
    if (this.shiftKickTimer > 0) this.shiftKickTimer = Math.max(0, this.shiftKickTimer - dt);

    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const fx = sinY, fz = cosY;
    const rx = cosY, rz = -sinY;

    let fwd = this.vx * fx + this.vz * fz;
    let lat = this.vx * rx + this.vz * rz;
    const speedMag = Math.hypot(this.vx, this.vz);

    const centerGround = W.getGroundInfo(this.x, this.z, true);
    const surf = centerGround.surface;
    this.surface = surf;

    const halfWB = p.wheelbase * 0.5;
    const halfT = p.track * 0.5;
    const wheelWorldPos = [
      { x: this.x + fx * halfWB - rx * halfT, z: this.z + fz * halfWB - rz * halfT },
      { x: this.x + fx * halfWB + rx * halfT, z: this.z + fz * halfWB + rz * halfT },
      { x: this.x - fx * halfWB - rx * halfT, z: this.z - fz * halfWB - rz * halfT },
      { x: this.x - fx * halfWB + rx * halfT, z: this.z - fz * halfWB + rz * halfT }
    ];
    const wheelHeights = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) {
      const gw = W.getGroundInfo(wheelWorldPos[i].x, wheelWorldPos[i].z, true);
      const visY = gw.onRamp ? -999 : W.getVisualTerrainHeight(wheelWorldPos[i].x, wheelWorldPos[i].z);
      wheelHeights[i] = Math.max(gw.height, visY);
    }

    // Progressive steering (razor sharp low-speed, rock-solid at 300 km/h!)
    const maxSteer = M.lerp(0.64, 0.27, M.clamp(speedMag / 70, 0, 1));
    const steerInput = M.clamp(input.steer || 0, -1, 1);
    const steerRate = Math.abs(steerInput) > Math.abs(this.steerAngle / maxSteer) ? 10.0 : 13.0;
    this.steerAngle = M.damp(this.steerAngle, -steerInput * maxSteer, steerRate, dt);

    // Engine ignition gate: car stays cleanly parked until player taps START!
    const rawGas = this.engineOn ? M.clamp(input.throttle || 0, 0, 1) : 0;
    const rawBrake = M.clamp(input.brake || 0, 0, 1);
    this.handbrake = !!input.handbrake || (!this.engineOn && speedMag < 1.0);
    this.reverse = false;

    let longAccel = 0;
    let brakeForce = 0;

    if (rawBrake > 0.05) {
      if (fwd > 1.8) {
        brakeForce = rawBrake * 13.2;
        this.brake = rawBrake;
        this.throttle = 0;
      } else if (this.engineOn) {
        this.reverse = true;
        this.brake = 0;
        this.throttle = rawBrake;
        longAccel = -rawBrake * p.engineForce * 0.58;
      } else {
        this.brake = rawBrake;
        this.throttle = 0;
      }
    } else {
      this.brake = 0;
      this.throttle = rawGas;
      longAccel = rawGas * p.engineForce;
    }

    // Brief subtle shift-kick drop for realistic twin-turbo DCT feel
    if (this.shiftKickTimer > 0 && longAccel > 0) longAccel *= 0.35;

    // Nitrous / M-Boost (dramatic contrast over calm realistic normal driving!)
    const wantBoost = this.engineOn && !!input.boost && rawGas > 0.1 && this.boost > 2;
    this.boostActive = wantBoost;
    if (wantBoost) {
      longAccel += 11.8;
      this.boost = Math.max(0, this.boost - dt * 22);
    } else {
      const recharge = 8.0 + (this.tireSlip > 0.25 && speedMag > 8 ? 14.0 : 0);
      this.boost = Math.min(100, this.boost + dt * recharge);
    }

    // Smooth realistic BMW M4 torque curve (normal drive feels weighty, NOT like constant Nitro!)
    const topSpeedMs = (p.topSpeedKmh / 3.6) * 0.90 * (wantBoost ? 1.18 : 1.0);
    if (fwd > 0 && longAccel > 0) {
      const speedFrac = M.clamp(fwd / topSpeedMs, 0, 1.04);
      const curve = Math.max(0, 1 - Math.pow(speedFrac, 2.2));
      longAccel *= (0.48 + 0.52 * curve) * (speedFrac > 1.0 ? 0 : 1);
    } else if (fwd < -20 && longAccel < 0) {
      longAccel = 0;
    }

    const isDirt = surf.id === 'DIRT' || surf.id === 'GRASS' || surf.id === 'SAND';
    const gripScale = p.gripMul * (isDirt ? p.dirtGripMul : 1.0);
    const effLongGrip = surf.grip * gripScale;
    const effLatGrip = surf.lateralGrip * gripScale * (this.handbrake ? 0.28 : 1.0);

    let yawRate = 0;

    if (this.grounded) {
      const frontH = (wheelHeights[0] + wheelHeights[1]) * 0.5;
      const rearH = (wheelHeights[2] + wheelHeights[3]) * 0.5;
      const slopeSin = M.clamp((frontH - rearH) / p.wheelbase, -0.4, 0.4);
      fwd -= slopeSin * GRAVITY * 0.36 * dt;

      fwd += longAccel * Math.max(0.75, effLongGrip) * dt;
      if (brakeForce > 0) {
        const bDecel = brakeForce * Math.max(0.76, effLongGrip) * dt;
        fwd = fwd > bDecel ? fwd - bDecel : 0;
      }
      if (this.handbrake && Math.abs(fwd) > 0.2) {
        const hbDecel = (this.engineOn ? 9.5 : 18.0) * effLongGrip * dt;
        fwd -= Math.sign(fwd) * Math.min(Math.abs(fwd), hbDecel);
      }

      // True physical quadratic v^2 aero drag calibrated for realistic normal top speed
      const dragAccel = surf.rollingDrag * 3.8 + 0.00072 * fwd * Math.abs(fwd);
      if (Math.abs(fwd) > 0.05) {
        const dStep = dragAccel * dt;
        fwd -= Math.sign(fwd) * Math.min(Math.abs(fwd), dStep);
      }
      if (rawGas < 0.02 && rawBrake < 0.02 && Math.abs(fwd) < 0.25) fwd = 0;

      // Crisp steering yaw rate
      const dirSign = fwd >= -0.2 ? 1 : -1;
      const lowSpeedFactor = M.smoothstep(0.0, 3.0, Math.abs(fwd));
      const slipBoost = (this.handbrake ? 1.55 : 1.0) * p.driftAssist;
      const turnSteer = -steerInput * M.lerp(3.05, 1.55, M.clamp(Math.abs(fwd) / 74, 0, 1));
      yawRate = turnSteer * lowSpeedFactor * dirSign * (this.handbrake ? 0.8 : 1.0);

      this.yaw = M.wrapAngle(this.yaw + yawRate * dt);

      const dYaw = yawRate * dt;
      const cd = Math.cos(dYaw), sd = Math.sin(dYaw);
      const oldFwd = fwd, oldLat = lat;
      fwd = oldFwd * cd + oldLat * sd;
      lat = -oldFwd * sd + oldLat * cd;

      const latGripForce = effLatGrip * (this.handbrake ? 2.4 : 12.4);
      const maxLatDamp = M.lerp(latGripForce, latGripForce * 0.52, M.clamp(Math.abs(lat) / 16, 0, 1));
      lat = M.damp(lat, 0, maxLatDamp, dt);

      const maxSlip = this.handbrake ? 0.55 : 0.30;
      if (fwd > 3 && Math.abs(Math.atan2(lat, fwd)) > maxSlip) {
        const v = Math.hypot(fwd, lat);
        fwd = v * Math.cos(maxSlip);
        lat = v * Math.sin(maxSlip) * Math.sign(lat);
      }

      const driftScrub = Math.min(0.32, Math.abs(lat) * 0.02) * (isDirt ? 0.55 : 1.0);
      fwd *= Math.max(0, 1 - driftScrub * dt * slipBoost * 0.25);

      const slipLat = Math.abs(lat) / Math.max(6.0, Math.abs(fwd) * 0.72 + 4.5);
      const wheelSpinSlip = (rawGas > 0.75 && Math.abs(fwd) < 12) ? 0.35 : 0;
      const brakeLockSlip = (this.handbrake && speedMag > 6) ? 0.65 : 0;
      this.tireSlip = M.clamp(Math.max(slipLat * 1.1, wheelSpinSlip, brakeLockSlip), 0, 1.0);
      this.driftAngle = Math.atan2(lat, Math.max(2, Math.abs(fwd)));
    } else {
      this.tireSlip = 0;
      this.airTime += dt;
      this.yaw = M.wrapAngle(this.yaw - steerInput * 0.22 * dt);
    }

    const nfx = Math.sin(this.yaw), nfz = Math.cos(this.yaw);
    const nrx = Math.cos(this.yaw), nrz = -Math.sin(this.yaw);

    if (this.grounded) {
      this.vx = nfx * fwd + nrx * lat;
      this.vz = nfz * fwd + nrz * lat;
    }

    this.x += this.vx * dt;
    this.z += this.vz * dt;

    // Gentle island outer ocean keep-in
    const distFromCenter = Math.hypot(this.x, this.z);
    if (distFromCenter > W.PLAYABLE_RADIUS) {
      const pull = (distFromCenter - W.PLAYABLE_RADIUS) / distFromCenter;
      this.x -= this.x * pull;
      this.z -= this.z * pull;
      const nx = -this.x / distFromCenter, nz = -this.z / distFromCenter;
      const vn = this.vx * nx + this.vz * nz;
      if (vn < 0) {
        this.vx -= nx * vn * 1.3;
        this.vz -= nz * vn * 1.3;
      }
    }

    // PERMANENT ZERO-SINK GROUND FOLLOWING (matches visual road ribbon height AND exact rendered terrain triangles!)
    const newCenter = W.getGroundInfo(this.x, this.z, true);
    const ribbonLift = (newCenter.surface.id === 'ASPHALT' || newCenter.surface.id === 'DIRT') ? 0.16 : 0.04;
    const newGroundY = newCenter.height + ribbonLift;
    const visCenterY = newCenter.onRamp ? -999 : (W.getVisualTerrainHeight(this.x, this.z) + 0.04);
    const maxWheelY = Math.max(wheelHeights[0], wheelHeights[1], wheelHeights[2], wheelHeights[3]) + 0.04;
    const safeFloor = Math.max(newGroundY, visCenterY, maxWheelY - 0.12);
    const prevY = this.prevGroundY;
    const slopeVy = M.clamp((newGroundY - prevY) / dt, -25, 25);
    this.prevGroundY = newGroundY;

    if (this.grounded) {
      const leavingRampLip = centerGround.rampLip && !newCenter.onRamp && speedMag > 14;
      const cliffDrop = !newCenter.onRamp && (prevY - newGroundY) > 0.72 && speedMag > 22;
      if (leavingRampLip || cliffDrop) {
        this.grounded = false;
        this.vy = leavingRampLip ? M.clamp(speedMag * 0.34, 6.0, 18.0) : Math.max(0, slopeVy * 0.4);
      } else {
        // NEVER sink below safeFloor on uphill slopes or crests; smoothly hug downhill!
        if (this.y < safeFloor || newCenter.onRamp) {
          this.y = safeFloor;
        } else {
          this.y = M.damp(this.y, safeFloor, 42, dt);
        }
        this.vy = M.clamp(slopeVy, -4, 16);
      }
    }

    if (!this.grounded) {
      this.vy -= GRAVITY * dt;
      this.y += this.vy * dt;
      if (this.y <= safeFloor) {
        const impactVy = Math.abs(this.vy);
        this.y = safeFloor;
        this.vy = 0;
        this.grounded = true;
        if (impactVy > 3.5) {
          this.bodyBounceVel -= M.clamp(impactVy * 0.20, 0.2, 2.4);
        }
        if (this.airTime > 0.45 && impactVy > 4.5) {
          this.addSkill('AIR TIME', Math.round(this.airTime * 240));
          this.collisionEvent = Math.max(this.collisionEvent, M.clamp(impactVy * 0.032, 0.16, 0.45));
        }
        this.airTime = 0;
      }
    }

    this.resolveStaticCollisions();
    if (trafficList && trafficList.length) this.resolveTrafficInteractions(trafficList);
    if (destructibleList && destructibleList.length) this.resolveDestructibles(destructibleList);

    // Prevent driving across ocean floor
    if (this.y < W.WATER_LEVEL - 1.35) {
      this.waterResetEvent = true;
    }

    this.forwardSpeed = this.vx * nfx + this.vz * nfz;
    this.lateralSpeed = this.vx * nrx + this.vz * nrz;
    this.speed = Math.hypot(this.vx, this.vz);
    this.speedKmh = this.speed * 3.6;

    this.wheelSpin += (this.forwardSpeed / p.wheelRadius) * dt;

    // 7-speed / 8-speed BMW M Steptronic DCT gearbox simulation
    if (!this.engineOn) {
      this.gear = this.reverse ? -1 : 1;
      this.rpm = M.damp(this.rpm, 0, 10, dt);
    } else if (this.ignitionTimer > 0.1) {
      // Dramatic ignition RPM flare!
      const flare = this.ignitionTimer > 0.42 ? 3200 : IDLE_RPM + 200;
      this.rpm = M.damp(this.rpm, flare, 11, dt);
    } else if (this.reverse) {
      this.gear = -1;
      this.rpm = M.clamp(IDLE_RPM + (Math.abs(this.forwardSpeed) * 3.6 / 60) * 6000, IDLE_RPM, MAX_RPM);
    } else {
      const absKmh = this.speed * 3.6;
      const numGears = 7;
      const speedNorm = absKmh / p.topSpeedKmh;
      const desiredGear = Math.min(numGears, Math.max(1, Math.floor(speedNorm * numGears) + 1));
      if (this.gear < 1) this.gear = 1;
      if (desiredGear > this.gear && this.rpm > 6200) {
        this.gear = desiredGear;
        this.shiftKickTimer = 0.06;
      } else if (desiredGear < this.gear && this.rpm < 3100) {
        this.gear = desiredGear;
      }
      if (absKmh < 8) this.gear = 1;

      const gearTop = (p.topSpeedKmh / numGears) * (this.gear + 0.2);
      const gearBot = (p.topSpeedKmh / numGears) * Math.max(0, this.gear - 1) * 0.72;
      const gFrac = M.clamp((absKmh - gearBot) / Math.max(16, gearTop - gearBot), 0, 1);
      const targetRpm = IDLE_RPM + gFrac * (MAX_RPM - IDLE_RPM - 200);
      this.rpm = M.damp(this.rpm, M.clamp(targetRpm, IDLE_RPM, MAX_RPM + 120), 14, dt);
    }

    // Smooth terrain slope pitch/roll alignment
    const fH = (wheelHeights[0] + wheelHeights[1]) * 0.5;
    const rH = (wheelHeights[2] + wheelHeights[3]) * 0.5;
    const ltH = (wheelHeights[1] + wheelHeights[3]) * 0.5; // +X left side
    const rtH = (wheelHeights[0] + wheelHeights[2]) * 0.5; // -X right side
    const targetPitch = this.grounded ? M.clamp(Math.atan2(rH - fH, p.wheelbase), -0.4, 0.4) : M.clamp(-this.vy * 0.025, -0.32, 0.32);
    const targetRoll = this.grounded ? M.clamp(Math.atan2(ltH - rtH, p.track), -0.3, 0.3) : 0;
    this.pitch = M.damp(this.pitch, targetPitch, 10, dt);
    this.roll = M.damp(this.roll, targetRoll, 10, dt);

    // Smooth critically-damped squat/dive & cornering body roll (ZERO oscillation jitter!)
    const targetBodyPitch = M.clamp(-longAccel * 0.0028 + this.brake * 0.052 - (this.boostActive ? 0.024 : 0), -0.075, 0.068);
    const targetBodyRoll = M.clamp((this.speed * yawRate) * 0.0028, -0.075, 0.075);

    this.bodyPitch = M.damp(this.bodyPitch, targetBodyPitch, 8.5, dt);
    this.bodyRoll = M.damp(this.bodyRoll, targetBodyRoll, 8.5, dt);

    // Gentle damped vertical landing compression only (NO road noise shake on asphalt!)
    this.bodyBounceVel += (-this.bodyBounce * 65 - this.bodyBounceVel * 14) * dt;
    this.bodyBounce = M.clamp(this.bodyBounce + this.bodyBounceVel * dt, -0.18, 0.12);

    // Smooth visual wheel vertical offsets
    for (let i = 0; i < 4; i++) {
      const targetOff = this.grounded ? M.clamp(wheelHeights[i] - this.y, -0.16, 0.16) : -0.15;
      this.wheelOffsets[i] = M.damp(this.wheelOffsets[i], targetOff, 14, dt);
    }

    // Skill chain
    if (this.grounded && this.tireSlip > 0.26 && this.speedKmh > 32 && Math.abs(this.driftAngle) > 0.15) {
      this.addSkill(this.surface.id === 'DIRT' ? 'RALLY SLIDE' : 'DRIFT', dt * (100 + this.speedKmh * 1.4));
    } else if (this.grounded && this.speedKmh > 190) {
      this.addSkill('HIGH SPEED', dt * (this.speedKmh - 150) * 1.4);
    }
    if (this.chainTimer > 0) {
      this.chainTimer -= dt;
      if (this.chainTimer <= 0) this.bankChain();
    }
  };

  CarPhysics.prototype.resolveStaticCollisions = function () {
    const carR = 1.6;
    const cols = W.staticColliders;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (c.type === 'circle') {
        const dx = this.x - c.x, dz = this.z - c.z;
        const minDist = c.r + carR;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDist * minDist && dSq > 1e-6) {
          const d = Math.sqrt(dSq);
          const nx = dx / d, nz = dz / d;
          this.x = c.x + nx * minDist;
          this.z = c.z + nz * minDist;
          this.applyBounce(nx, nz);
        }
      } else if (c.type === 'box') {
        const dx = this.x - c.x, dz = this.z - c.z;
        const lx = dx * c.cos - dz * c.sin;
        const lz = dx * c.sin + dz * c.cos;
        const clx = M.clamp(lx, -c.hw, c.hw);
        const clz = M.clamp(lz, -c.hd, c.hd);
        const ex = lx - clx, ez = lz - clz;
        const dSq = ex * ex + ez * ez;
        if (dSq < carR * carR) {
          const d = Math.sqrt(dSq) || 0.001;
          const lnx = d > 0.002 ? ex / d : (Math.abs(lx) > Math.abs(lz) ? Math.sign(lx) : 0);
          const lnz = d > 0.002 ? ez / d : (Math.abs(lx) > Math.abs(lz) ? 0 : Math.sign(lz));
          const push = carR - d;
          const wc = Math.cos(c.yaw), ws = Math.sin(c.yaw);
          const nx = lnx * wc + lnz * ws;
          const nz = -lnx * ws + lnz * wc;
          this.x += nx * push;
          this.z += nz * push;
          this.applyBounce(nx, nz);
        }
      }
    }
  };

  CarPhysics.prototype.applyBounce = function (nx, nz) {
    const vn = this.vx * nx + this.vz * nz;
    if (vn < 0) {
      const impact = Math.abs(vn);
      this.vx -= nx * vn * 1.24;
      this.vz -= nz * vn * 1.24;
      this.vx *= 0.84; this.vz *= 0.84;
      if (impact > 5.0) {
        const intensity = M.clamp(impact / 30, 0.16, 0.9);
        this.collisionEvent = Math.max(this.collisionEvent, intensity);
        if (impact > 12.0) this.breakChain();
      }
    }
  };

  CarPhysics.prototype.resolveTrafficInteractions = function (trafficList) {
    const pFx = Math.sin(this.yaw), pFz = Math.cos(this.yaw);
    const off = 1.32;
    const hitDist = 2.42; // 1.21m radius per sphere on 5m cars -> crisp zero-overlap bumper contact!
    const hitSq = hitDist * hitDist;
    for (let i = 0; i < trafficList.length; i++) {
      const t = trafficList[i];
      const cdx = this.x - t.x, cdz = this.z - t.z;
      const cDistSq = cdx * cdx + cdz * cdz;
      if (cDistSq > 7.5 * 7.5) continue;

      const tFx = Math.sin(t.yaw || 0), tFz = Math.cos(t.yaw || 0);
      let collided = false;
      for (const ps of [-off, off]) {
        const px = this.x + pFx * ps, pz = this.z + pFz * ps;
        for (const ts of [-off, off]) {
          const tx = t.x + tFx * ts, tz = t.z + tFz * ts;
          const dx = px - tx, dz = pz - tz;
          const dSq = dx * dx + dz * dz;
          if (dSq < hitSq && dSq > 1e-6) {
            const d = Math.sqrt(dSq);
            const nx = dx / d, nz = dz / d;
            const push = (hitDist - d) + 0.02;
            this.x += nx * push;
            this.z += nz * push;
            this.applyBounce(nx, nz);
            t.speed *= 0.25;
            collided = true;
          }
        }
      }
      if (!collided && cDistSq < 7.0 * 7.0 && this.speedKmh > 80 && this.nearMissCooldown <= 0) {
        this.nearMissCooldown = 1.3;
        this.addSkill('NEAR MISS', 200);
      }
    }
  };

  CarPhysics.prototype.resolveDestructibles = function (list) {
    const carR = 1.6;
    for (let i = 0; i < list.length; i++) {
      const d = list[i];
      if (!d.alive) continue;
      const dx = d.x - this.x, dz = d.z - this.z;
      if (dx * dx + dz * dz < (carR + d.r) * (carR + d.r)) {
        d.alive = false;
        d.vx = this.vx * 1.15 + (Math.random() - 0.5) * 6;
        d.vz = this.vz * 1.15 + (Math.random() - 0.5) * 6;
        d.vy = 5.5 + Math.min(8, this.speed * 0.25);
        d.rotVel = (Math.random() - 0.5) * 14;
        this.addSkill('WRECKAGE', 75);
      }
    }
  };

  HD.CarPhysics = CarPhysics;
})(window.HD);
