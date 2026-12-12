import { trailArt } from './trail-art.js';
import { gateArt } from './gate-art.js';
import { bubbles } from './bubbles.js';
import { createTank } from './tank.js';
import { createDuck } from './ducks.js';
import { breeze } from './breeze.js';
import { garden } from './garden.js';
import { creek } from './creek.js';
import { meadow } from './meadow.js';
import { bridge } from './bridge.js';
import { makeCamera } from './camera.js';
import { forest } from './forest.js';
import { waterworks } from './waterworks.js';
import { ferry } from './ferry.js';
import { bayScene } from './bay-scene.js';
import { bayBells } from './bay-bells.js';

const crossings = { forest, canal: waterworks, ferry };

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const { camera, frame } = makeCamera();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xd8eff6);
  scene.fog = new THREE.Fog(0xfff7df, 21, 63);
  scene.add(new THREE.HemisphereLight(0xfffdf2, 0xffdeb6, 0.56));
  const sun = new THREE.DirectionalLight(0xffedda, 0.535);
  sun.position.set(-15, 32, 14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { near: 3, far: 85, left: -21, right: 21, top: 16, bottom: -16 });
  sun.shadow.bias = -0.00055;
  sun.shadow.normalBias = 0.038;
  scene.add(sun, sun.target);
  const tank = createTank(),
    ducks = [0, 1, 2].map(createDuck);
  scene.add(tank.root, ...ducks.map((d) => d.root));
  const updateBubbles = bubbles(scene);
  const worlds = new Map();
  let current,
    reset = true;
  function build(level) {
    const root = new THREE.Group(),
      last = new THREE.Group();
    if (level.puzzle === 'bay') {
      const scene = bayScene(root, level);
      const chimes = bayBells(root, level);
      return { root, level, bay(g, dt) { scene(g, dt); chimes(g, dt); } };
    }
    root.add(last);
    const trail = trailArt(root, level),
      gates = gateArt(root, level);
    const animate = meadow(last, level);
    const mechanism = (crossings[level.puzzle] || (level.id === 3 ? creek : bridge))(last, level);
    const grass = level.id === 1 ? garden(last, level) : null;
    return { root, last, trail, gates, animate, mechanism, grass, level, wind: breeze(last, level) };
  }
  function resize() {
    const w = innerWidth,
      h = innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.setSize(w, h);
    reset = true;
  }
  resize();
  window.addEventListener('resize', resize);
  function render(g, dt, mode) {
    if (current?.level !== g.level) {
      if (current) scene.remove(current.root);
      if (!worlds.has(g.level)) worlds.set(g.level, build(g.level));
      current = worlds.get(g.level);
      scene.add(current.root);
      reset = true;
    }
    if (current.bay) current.bay(g, dt);
    else {
      current.last.visible = g.player.x > -59;
      if (current.last.visible) {
        current.animate(g.time);
        current.mechanism(g, dt);
        current.wind(g);
        current.grass?.(g, dt);
      }
      current.trail(g, dt);
      current.gates(g, dt);
    }
    updateBubbles(g, dt);
    const offset = Math.min(0, g.player.x + 10);
    sun.position.x = offset - 15;
    sun.target.position.x = offset;
    tank.update(g.player, g.time, dt);
    ducks.forEach((d, i) => d.update(g.ducks[i], g.time, dt));
    const distance = frame(g, dt, reset, mode);
    scene.fog.near = distance + 3;
    scene.fog.far = distance + 42;
    reset = false;
    renderer.render(scene, camera);
  }
  function stats() {
    const project = (root, h) => {
      const v = root.position.clone();
      v.y += h;
      v.project(camera);
      return [((v.x + 1) * innerWidth) / 2, ((1 - v.y) * innerHeight) / 2];
    };
    return {
      ...renderer.info.render,
      ...renderer.info.memory,
      subjects: [project(tank.root, 1), ...ducks.map((o) => project(o.root, 0.5))],
    };
  }
  return { render, stats };
}
