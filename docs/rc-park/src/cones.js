// Dynamic training markers. Candidate metres and kilograms, no physical
// calibration. Approximate the foot as a solid square and the shell as a
// thin cone. A generic compound's local AABB overestimates yaw inertia and
// can change when PlayCanvas reattaches its shapes after a map switch.
const mass = .046;
const shellRadius = .060;
const shellHeight = .222;
const shellStart = .010;
const shellFraction = .8;
const footSide = 0.148;
const footThickness = 0.022;
const shellCenter = shellStart + shellHeight / 3;
const centerHeight = shellFraction * shellCenter + (1 - shellFraction) * footThickness / 2;
const transverse = mass * (
  shellFraction * (shellRadius ** 2 / 4 + shellHeight ** 2 / 18 + (shellCenter - centerHeight) ** 2) +
  (1 - shellFraction) * ((footSide ** 2 + footThickness ** 2) / 12 + (centerHeight - footThickness / 2) ** 2)
);
const axial = mass * (shellFraction * shellRadius ** 2 / 2 + (1 - shellFraction) * footSide ** 2 / 6);
const clearance = 0.0003;
const homeHeight = centerHeight + clearance;
const rest = new WeakMap();

// Build the same unscaled local geometry for the live field and the map preview.
export function createConeFactory(pc, app, parent, { orange, cream, collisions = true }) {
  const bands = [
    [0.009, 0.079, 0.059, 0.042, orange],
    [0.079, 0.124, 0.042, 0.031, cream],
    [0.124, 0.233, 0.031, 0.011, orange]
  ].map(([bottom, top, baseRadius, peakRadius, material]) => ({
    y: (bottom + top) / 2 - centerHeight,
    mesh: pc.Mesh.fromGeometry(app.graphicsDevice, new pc.ConeGeometry({
      baseRadius, peakRadius, height: top - bottom, capSegments: 10, heightSegments: 1
    })),
    material
  }));

  return (name, id, x, z) => {
    const post = new pc.Entity(name, app);
    post.setLocalPosition(x, homeHeight, z);
    const foot = new pc.Entity(name + ' base', app);
    foot.setLocalPosition(0, footThickness / 2 - centerHeight, 0);
    foot.setLocalScale(footSide, footThickness, footSide);
    foot.addComponent('render', { type: 'box', material: orange });
    post.addChild(foot);
    for (const band of bands) {
      const part = new pc.Entity('Cone band', app);
      part.setLocalPosition(0, band.y, 0);
      part.addComponent('render', { meshInstances: [new pc.MeshInstance(band.mesh, band.material)] });
      post.addChild(part);
    }
    let shell;
    if (collisions) {
      post.addComponent('collision', { type: 'compound' });
      const addShape = (y, shape) => {
        const part = new pc.Entity('Marker contact', app);
        part.setLocalPosition(0, y - centerHeight, 0);
        part.addComponent('collision', shape);
        post.addChild(part);
        return part;
      };
      addShape(footThickness / 2, { type: 'box', halfExtents: [footSide / 2, footThickness / 2, footSide / 2] });
      shell = addShape(shellStart + shellHeight / 2,
        { type: 'cone', radius: shellRadius, height: shellHeight, axis: 1 });
      post.addComponent('rigidbody', {
        type: pc.BODYTYPE_DYNAMIC, mass, friction: .85, restitution: .09,
        angularDamping: .32, linearDamping: .12, group: pc.BODYGROUP_USER_2,
        mask: pc.BODYGROUP_STATIC | pc.BODYGROUP_USER_1 | pc.BODYGROUP_USER_2 | pc.BODYGROUP_USER_3
      });
    }
    parent.addChild(post);
    const spot = new pc.Entity('Fixed training mark', app);
    spot.setLocalPosition(x, .001, z);
    spot.setLocalScale(.104, .002, .104);
    spot.addComponent('render', { type: 'cylinder', material: cream, castShadows: false });
    parent.addChild(spot);
    rest.set(post, { id, x, z, spot, shell });
    return post;
  };
}

export function setConesVisible(posts, visible) {
  for (const post of posts) {
    post.enabled = visible;
    rest.get(post).spot.enabled = visible;
  }
}

// The raycast vehicle has no physical tire bodies. These kinematic cylinders
// exclusively push light markers. They follow solved wheel transforms, never
// touch terrain or chassis, and do not add a second impulse to the suspension.
function createTreadProxies(pc, app, chassis) {
  const wheels = ['Front Left', 'Front Right', 'Rear Left', 'Rear Right'];
  return wheels.map(name => {
    const wheel = chassis.findByName(name);
    const proxy = new pc.Entity('Marker contact ' + name, app);
    proxy.enabled = false;
    proxy.addComponent('collision', { type: 'cylinder', axis: 0, radius: .058, height: .039 });
    proxy.addComponent('rigidbody', { type: pc.BODYTYPE_KINEMATIC, group: pc.BODYGROUP_USER_3,
      mask: pc.BODYGROUP_USER_2, friction: .45, restitution: .05 });
    app.root.addChild(proxy);
    return { proxy, wheel };
  });
}

export function createConeSession(pc, app, vehicle, markers, slalom, onTouch) {
  const chassis = vehicle.entity;
  // Bullet's default suspension ray uses group 1, which must be excluded from
  // the cone mask. Give the real chassis another bit, preserving its other masks.
  const baseGroup = chassis.rigidbody.group;
  const treads = createTreadProxies(pc, app, chassis);
  const sources = new Set([chassis, ...treads.map(t => t.proxy)]);
  const route = Object.values(markers);
  const zeros = new pc.Vec3();
  const states = [...route, ...slalom.markers].map(post => {
    const state = { post, ...rest.get(post) };
    state.contact = ({ other }) => {
      if (sources.has(other)) state.pending = true;
    };
    return state;
  });
  let active = [];

  function syncTreads() {
    for (const { proxy, wheel } of treads) {
      proxy.setPosition(wheel.getPosition());
      proxy.setRotation(wheel.getRotation());
    }
  }

  // In the workshop the vehicle simulation keeps running on a raised slab.
  // Freeze the field props and avoid counting hits against the last wheel poses.
  function pause(paused) {
    if (!active.length) return;
    for (const { post } of active) post.rigidbody.enabled = !paused;
    for (const { proxy } of treads) proxy.rigidbody.enabled = !paused;
  }

  function reset(mode) {
    for (const entry of active) entry.post.collision.off('contact', entry.contact);
    setConesVisible(route, mode === 'route');
    slalom.setActive(mode === 'slalom');
    active = states.filter(({ post }) => post.enabled);
    const enabled = active.length > 0;
    const group = enabled ? baseGroup | pc.BODYGROUP_USER_1 : baseGroup;
    if (chassis.rigidbody.group !== group) {
      chassis.rigidbody.group = group;
      chassis.rigidbody.body.setActivationState(pc.BODYSTATE_DISABLE_DEACTIVATION);
    }
    if (enabled) syncTreads();
    for (const { proxy } of treads) {
      proxy.enabled = enabled;
      if (enabled) proxy.rigidbody.syncEntityToBody();
    }
    const car = chassis.getPosition();
    for (const entry of active) {
      const { post, x, z } = entry;
      // Compound re-enabling can rebuild child shapes. Avoid the standard
      // 40 mm Bullet margin which would float this scale model above the floor.
      entry.shell.collision.shape.setMargin(.002);
      const body = post.rigidbody;
      // A garage change can restart a run at the parked car rather than at
      // spawn. Do not teleport a displaced marker into its occupied footprint.
      const occupied = Math.hypot(car.x - x, car.z - z) <= .37;
      if (!occupied) body.teleport(x, homeHeight, z, 0, 0, 0);
      const inertia = new Ammo.btVector3(transverse, axial, transverse);
      body.body.setMassProps(mass, inertia);
      body.body.updateInertiaTensor();
      Ammo.destroy(inertia);
      body.linearVelocity = zeros;
      body.angularVelocity = zeros;
      body.body.clearForces();
      entry.pending = false;
      // Restart the score without treating the old push as a fresh impact.
      entry.latched = occupied && entry.latched;
      entry.touches = entry.clearTicks = 0;
      post.collision.on('contact', entry.contact);
    }
  }

  function update() {
    if (!active.length) return;
    syncTreads();
    const car = chassis.getPosition();
    for (const entry of active) {
      if (entry.pending) {
        if (!entry.latched) {
          entry.touches++;
          onTouch(entry.id);
        }
        entry.pending = false;
        entry.latched = true;
        entry.clearTicks = 0;
      } else if (entry.latched) {
        // Require both spatial separation and 100 ms without contact. Compound
        // child changes and short-lived gaps in a sustained push are one hit.
        const p = entry.post.getPosition();
        if (Math.hypot(car.x - p.x, car.y - p.y, car.z - p.z) > .46) {
          if (++entry.clearTicks >= 6) entry.latched = false;
        } else entry.clearTicks = 0;
      }
    }
  }

  function snapshot() {
    return active.map(({ id, post, touches }) => {
      const { x, y, z } = post.getPosition();
      const q = post.getRotation();
      return { id, x, y, z, q: [q.x, q.y, q.z, q.w], touches };
    });
  }
  reset('route');
  return { reset, update, snapshot, pause };
}
