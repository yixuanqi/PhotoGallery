const liftTravelM = 2.10;
const treadClearanceM = 0.0005;
const approachSeconds = 0.72;
const liftSeconds = 1.19;
const alignSeconds = 0.34;

function ease(value) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * t * (t * (6 * t - 15) + 10);
}

export function createGarageCinematic(pc, garage, { entity: chassis, projectDeckShadows, lowestTreadY }, setPanelOpening) {
  const shot = { position: new pc.Vec3(), rotation: new pc.Quat(), target: new pc.Vec3(), color: new pc.Color() };
  const body = new pc.Vec3();
  const bodyRotation = new pc.Quat();
  const parkedVelocity = new pc.Vec3();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let station;
  let motion;

  function interpolateShot(a, b, blend, arc = 0) {
    shot.position.lerp(a.position, b.position, blend);
    shot.position.y += arc;
    shot.rotation.slerp(a.rotation, b.rotation, blend);
    shot.target.lerp(a.target, b.target, blend);
    shot.color.lerp(a.color, b.color, blend);
    shot.fov = pc.math.lerp(a.fov, b.fov, blend);
    shot.nearClip = pc.math.lerp(a.nearClip, b.nearClip, blend);
    shot.farClip = pc.math.lerp(a.farClip, b.farClip, blend);
    shot.width = pc.math.lerp(a.width, b.width, blend);
  }

  function fieldDolly(approach) {
    const eased = ease(approach);
    const arc = Math.sin(Math.PI * eased) ** 2 * station.arcHeight;
    interpolateShot(station.field, station.close, eased, arc);
  }

  function moveLift(lift, startPose, endPose) {
    const height = ease(lift);
    const enclosure = ease((lift - 0.29) / 0.71);
    const panel = ease((lift - 0.74) / 0.26);
    const lighting = ease((lift - 0.24) / 0.76);
    const finish = ease((lift - 0.09) / 0.84);
    const span = pc.math.lerp(0.26, 1, ease((lift - 0.02) / 0.82));
    const dockShot = garage.inspectionShot();
    interpolateShot(station.close, dockShot, lighting);
    shot.position.y = station.close.position.y + liftTravelM * height;
    shot.target.y = station.close.target.y + liftTravelM * height;
    shot.width = pc.math.lerp(1, dockShot.width, panel);
    chassis.setPosition(body.lerp(startPose.position, endPose.position, height));
    chassis.setRotation(bodyRotation.slerp(startPose.rotation, endPose.rotation, height));
    const deckHeight = Math.min(station.floor - liftTravelM * (1 - height), lowestTreadY(body, bodyRotation) - treadClearanceM);
    garage.setLift(deckHeight, lift > 0, enclosure, finish, span);
    setPanelOpening(panel);
    projectDeckShadows(deckHeight);
  }

  function park(pose) {
    const rigidbody = chassis.rigidbody;
    rigidbody.teleport(pose.position, pose.rotation);
    rigidbody.linearVelocity = parkedVelocity;
    rigidbody.angularVelocity = parkedVelocity;
    rigidbody.body.clearForces();
  }

  function applyEntrance(time) {
    if (time < approachSeconds) {
      motion.phase = 'approach';
      fieldDolly(time / approachSeconds);
    } else {
      motion.phase = 'lift';
      moveLift((time - approachSeconds) / liftSeconds, station.parked, station.docked);
    }
  }

  function applyExit(time) {
    if (time < alignSeconds) {
      motion.phase = 'align';
      interpolateShot(motion.start, garage.inspectionShot(), ease(time / alignSeconds));
    } else if (time < alignSeconds + liftSeconds) {
      motion.phase = 'lower';
      moveLift(1 - (time - alignSeconds) / liftSeconds, station.parked, motion.pose);
    } else {
      motion.phase = 'recede';
      fieldDolly(1 - (time - alignSeconds - liftSeconds) / approachSeconds);
    }
  }

  return {
    enter(field, heading, paving, finish) {
      const parked = { position: chassis.getPosition().clone(), rotation: chassis.getRotation().clone() };
      const docked = { position: parked.position.clone(), rotation: new pc.Quat().setFromEulerAngles(0, heading, 0) };
      docked.position.y += liftTravelM;
      const floor = lowestTreadY(docked.position, docked.rotation) - treadClearanceM;
      garage.open({ x: parked.position.x, y: floor, z: parked.position.z, heading, paving });
      const close = garage.inspectionShot();
      close.position.y -= liftTravelM;
      close.target.y -= liftTravelM;
      close.color.copy(field.color);
      close.width = 1;
      station = { field, close, parked, docked, floor,
        arcHeight: Math.min(1.25, field.position.distance(parked.position) * 0.16) };
      garage.setLift(floor - liftTravelM, false, 0, 0, 0.26);
      garage.applyShot(field);
      motion = { direction: 'enter', phase: 'approach', elapsed: 0,
        duration: approachSeconds + liftSeconds, end: docked, finish };
    },
    exit(finish) {
      const start = garage.getShot();
      const pose = { position: chassis.getPosition().clone(), rotation: chassis.getRotation().clone() };
      garage.setReady(false);
      garage.setFocus('car');
      garage.applyShot(start);
      motion = { direction: 'exit', phase: 'align', elapsed: 0,
        duration: alignSeconds + liftSeconds + approachSeconds, start, pose, end: station.parked, finish };
    },
    advance(dt) {
      const { direction, duration, end, finish } = motion;
      motion.elapsed = Math.min(duration, motion.elapsed + Math.min(dt, 0.08) * (reducedMotion.matches ? 3 : 1));
      direction === 'enter' ? applyEntrance(motion.elapsed) : applyExit(motion.elapsed);
      garage.applyShot(shot);
      if (motion.elapsed < duration) return;
      park(end);
      motion = null;
      finish();
    },
    get active() { return Boolean(motion); },
    getState() {
      return motion && { direction: motion.direction, phase: motion.phase, progress: motion.elapsed / motion.duration };
    }
  };
}
