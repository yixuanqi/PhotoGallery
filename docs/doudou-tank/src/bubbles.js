// Paint the transparent shell in view space so its white crescent stays
// in the upper left, like the hand-painted bubbles on the little sign.
function soapFilm() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec3 facing;
      void main() {
        facing = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 facing;
      void main() {
        vec3 n = normalize(facing);
        vec2 p = n.xy;
        float r = length(p);
        vec3 blue = vec3(.31, .82, .98);
        vec3 film = mix(blue, vec3(.98, .64, .82), smoothstep(.1, .93, p.x*.36 - p.y*.84));
        film = mix(film, vec3(.95, 1., .85), smoothstep(.84, .93, r));
        film = mix(film, vec3(.11, .47, .56), smoothstep(.94, 1., r));
        float crescent = (1. - smoothstep(.07, .12, abs(r - .68)))
          * smoothstep(.75, .86, dot(normalize(p + vec2(.0001)), vec2(-.74, .67)));
        float dotLight = 1. - smoothstep(.073, .113, distance(p, vec2(.02, .68)));
        float glint = max(crescent, dotLight);
        gl_FragColor = vec4(mix(film, vec3(1.), glint), max(.41 + .59 * smoothstep(.34, .87, r), glint));
      }`,
  });
}

export function bubbles(scene) {
  // Reuse two small batches. A new bubble can coexist with a previous pop.
  const foam = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 24, 16), soapFilm(), 12);
  const confetti = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.1, 0.21, 0.023),
    new THREE.MeshBasicMaterial(),
    12
  );
  const palette = [0xffcf3d, 0xff8673, 0x7cdaed, 0xffffdf];
  for (let i = 0; i < 12; i++) confetti.setColorAt(i, new THREE.Color(palette[i % 4]));
  for (const mesh of [foam, confetti]) {
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    scene.add(mesh);
  }

  const temp = new THREE.Object3D();
  const tails = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let tracking = false;
  function sphere(x, y, z, size) {
    temp.position.set(x, y, z);
    temp.scale.setScalar(size);
    temp.updateMatrix();
    foam.setMatrixAt(foam.count++, temp.matrix);
  }
  return (g, dt) => {
    const { bubble, burst, time } = g;
    foam.count = confetti.count = 0;
    temp.rotation.set(0, 0, 0);
    if (bubble) {
      sphere(bubble.x, bubble.y, bubble.z, 0.4 + 0.018 * Math.sin(time * 19));
      let toward = bubble;
      for (let i = 0; i < tails.length; i++) {
        const trail = tails[i];
        if (!tracking || trail.distanceToSquared(toward) > 9) trail.copy(toward);
        else trail.lerp(toward, 1 - Math.exp(-dt * 18));
        sphere(trail.x, trail.y + 0.11 * Math.sin(i * 3 + time * 12), trail.z, 0.15 - 0.039 * i);
        toward = trail;
      }
    }
    tracking = !!bubble;

    if (burst && burst.age < 0.72) {
      const { x, y, z, age: t, hit } = burst;
      const fade = Math.min(1, (0.72 - t) * 4);
      const reach = (hit ? 1.2 : 0.7) * (1 - Math.exp(-6 * t));
      for (let i = 0; i < 8; i++) {
        const a = i * 2.4;
        sphere(
          x + Math.cos(a) * reach,
          y + (1.9 + 0.7 * (i % 3)) * t - 2.2 * t * t,
          z + Math.sin(a) * reach,
          (0.065 + 0.038 * (i % 3)) * fade
        );
      }
      if (hit) {
        for (let i = 0; i < 12; i++) {
          const a = i * 2.4;
          temp.position.set(
            x + Math.cos(a) * reach * 1.38,
            y + (2.5 + (i % 4)) * t - 5.7 * t * t,
            z + Math.sin(a) * reach
          );
          temp.rotation.set(t * 9 + a, t * 7, a + t * 4);
          temp.scale.setScalar(fade);
          temp.updateMatrix();
          confetti.setMatrixAt(confetti.count++, temp.matrix);
        }
      }
    }
    for (const mesh of [foam, confetti]) {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
    }
  };
}
