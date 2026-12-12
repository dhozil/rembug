/** A promise becomes a record: a turned stamp presses a seal on ledger paper. */
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

// The same material families as DESIGN.md; lighting supplies their highlights.
const PALETTE = {
  paper: 0xf2efe6,
  paperDeep: 0xe8dfcb,
  surface: 0x17152f,
  rule: 0x40385e,
  indigo: 0x1a1740,
  indigoLift: 0x424363,
  vermilion: 0xb32f25,
  vermilionDeep: 0x5d0000,
  brass: 0x9a7b37,
  brassSoft: 0xe8d5af,
};
const ease = (t) => t * t * (3 - 2 * t);
const clamp = THREE.MathUtils.clamp;
const CYCLE = 11.6;

function buildSeal() {
  const seal = new THREE.Group();
  const profile = [
    new THREE.Vector2(0, 0.008), new THREE.Vector2(0.82, 0.008),
    new THREE.Vector2(0.96, 0.025), new THREE.Vector2(1, 0.065),
    new THREE.Vector2(0.98, 0.11), new THREE.Vector2(0.9, 0.14),
    new THREE.Vector2(0.79, 0.12), new THREE.Vector2(0, 0.12),
  ];
  const geometry = new THREE.LatheGeometry(profile, 96);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    const angle = Math.atan2(z, x);
    const wobble = 1 + Math.sin(angle * 7) * 0.025 + Math.cos(angle * 11) * 0.018;
    positions.setX(i, x * wobble);
    positions.setZ(i, z * wobble);
  }
  geometry.computeVertexNormals();
  const wax = new THREE.MeshPhysicalMaterial({
    color: PALETTE.vermilion, roughness: 0.48, metalness: 0,
    clearcoat: 0.24, clearcoatRoughness: 0.52,
  });
  const disc = new THREE.Mesh(geometry, wax);
  disc.castShadow = true;
  disc.receiveShadow = true;
  seal.add(disc);

  for (const [radius, tube] of [[0.73, 0.022], [0.58, 0.009]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 80), wax);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.129;
    seal.add(ring);
  }

  // An actual docket mark, kept in relief inside the wax, using one draw call.
  const markMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.vermilionDeep, roughness: 0.7,
  });
  const mark = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), markMaterial, 9);
  const strokes = [
    [-0.33, 0, 0.035, 0.38], [-0.26, -0.19, 0.17, 0.035], [-0.26, 0.19, 0.17, 0.035],
    [0.33, 0, 0.035, 0.38], [0.26, -0.19, 0.17, 0.035], [0.26, 0.19, 0.17, 0.035],
    [-0.08, 0, 0.045, 0.32], [0.035, -0.14, 0.22, 0.045], [0.14, -0.06, 0.045, 0.18],
  ];
  const transform = new THREE.Object3D();
  strokes.forEach(([x, z, w, h], i) => {
    transform.position.set(x, 0.128, z);
    transform.scale.set(w, 0.012, h);
    transform.updateMatrix();
    mark.setMatrixAt(i, transform.matrix);
  });
  seal.add(mark);
  return seal;
}

function buildDie() {
  const die = new THREE.Group();
  const indigo = new THREE.MeshStandardMaterial({
    color: PALETTE.indigoLift, roughness: 0.28, metalness: 0.28,
  });
  const brass = new THREE.MeshStandardMaterial({
    color: PALETTE.brassSoft, roughness: 0.28, metalness: 0.82,
  });
  function piece(geometry, material, y) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = y;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    die.add(mesh);
    return mesh;
  }
  piece(new THREE.CylinderGeometry(0.86, 0.86, 0.055, 64), brass, 0.028);
  piece(new THREE.CylinderGeometry(0.54, 0.85, 0.36, 64), indigo, 0.235);
  piece(new THREE.CylinderGeometry(0.56, 0.56, 0.045, 64), brass, 0.435);
  const grip = [
    [0.27, 0.46], [0.24, 0.53], [0.16, 0.65], [0.14, 0.86],
    [0.2, 1.06], [0.28, 1.18], [0.29, 1.3], [0.24, 1.39], [0, 1.43],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  piece(new THREE.LatheGeometry(grip, 48), indigo, 0);
  const cap = piece(new THREE.SphereGeometry(0.245, 40, 20), brass, 1.355);
  cap.scale.set(1, 0.32, 1);
  const rim = piece(new THREE.TorusGeometry(0.84, 0.015, 8, 64), brass, 0.08);
  rim.rotation.x = Math.PI / 2;
  return die;
}

export function createSealScene(canvas) {
  const compact = window.matchMedia("(max-width: 980px)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, compact ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const environment = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environmentTarget = pmrem.fromScene(environment, 0.04);
  environment.dispose();
  pmrem.dispose();

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.surface);
  scene.environment = environmentTarget.texture;
  scene.environmentIntensity = 0.62;
  scene.add(new THREE.HemisphereLight(PALETTE.paper, PALETTE.indigo, 0.65));
  const key = new THREE.DirectionalLight(PALETTE.paper, 2.4);
  key.position.set(-3, 6, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 4, bottom: -3, near: 0.5, far: 15 });
  key.shadow.normalBias = 0.025;
  key.shadow.bias = -0.0001;
  scene.add(key);
  const fill = new THREE.DirectionalLight(PALETTE.brassSoft, 0.9);
  fill.position.set(3, 3, -4);
  scene.add(fill);

  const paper = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    new THREE.MeshStandardMaterial({ color: PALETTE.surface, roughness: 1 }),
  );
  paper.rotation.x = -Math.PI / 2;
  paper.position.y = -0.008;
  paper.receiveShadow = true;
  scene.add(paper);

  // Batch the ledger rules instead of issuing one draw call for each line.
  const rulePoints = [];
  for (let i = -12; i <= 12; i++) {
    rulePoints.push(new THREE.Vector3(-12, 0, i * 0.38), new THREE.Vector3(12, 0, i * 0.38));
  }
  scene.add(new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(rulePoints),
    new THREE.LineBasicMaterial({ color: PALETTE.rule, transparent: true, opacity: 0.55 }),
  ));
  const margin = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-1.7, 0.001, -12), new THREE.Vector3(-1.7, 0.001, 12)]),
    new THREE.LineBasicMaterial({ color: PALETTE.vermilion, transparent: true, opacity: 0.25 }),
  );
  scene.add(margin);

  const seal = buildSeal();
  seal.rotation.y = -0.12;
  scene.add(seal);
  const die = buildDie();
  die.position.y = 1.25;
  scene.add(die);

  // A measured object plate: fixed scale keeps the entire travel in frame.
  const camera = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 40);
  const cameraBase = new THREE.Vector3(3.2, 5.2, 8.2);
  const target = new THREE.Vector3(0, 0.95, 0);
  camera.position.copy(cameraBase);
  camera.lookAt(target);
  function resize() {
    const { width, height } = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    renderer.setSize(w, h, false);
    const aspect = w / h;
    const halfHeight = Math.max(1.95, 1.85 / aspect);
    camera.left = -halfHeight * aspect;
    camera.right = halfHeight * aspect;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
    if (!raf) renderer.render(scene, camera);
  }

  const pointer = new THREE.Vector2();
  const smooth = new THREE.Vector2();
  let scrollLift = 0;
  let elapsed = 0;
  let last = 0;
  let raf = 0;
  let onScreen = false;
  let destroyed = false;
  let frames = 0;
  let frameTime = 0;
  let downgraded = false;

  function pose(time) {
    const t = time % CYCLE;
    let press;
    // Approach, press, hold, lift clear of the seal, then a long readable rest.
    if (t < 1.4) press = ease(t / 1.4);
    else if (t < 2.3) press = 1;
    else if (t < 4.1) press = 1 - ease((t - 2.3) / 1.8);
    else press = 0;
    const lift = 1 - press;
    die.position.set(lift * 0.16, 0.11 + lift * 1.15, -lift * 0.16);
    die.rotation.set(lift * -0.075, -0.12 + lift * 0.09, lift * -0.06);
    const contact = t > 1.05 && t < 2.65 ? Math.sin(clamp((t - 1.05) / 1.6, 0, 1) * Math.PI) : 0;
    seal.scale.set(1 + contact * 0.065, 1 - contact * 0.23, 1 + contact * 0.065);
  }

  function frame(now) {
    raf = 0;
    if (destroyed || document.hidden || !onScreen) return;
    const rawDt = last ? (now - last) / 1000 : 1 / 60;
    last = now;
    const dt = Math.min(rawDt, 0.05);
    elapsed += dt;
    pose(elapsed);
    const smoothing = 1 - Math.exp(-dt * 4);
    smooth.lerp(pointer, smoothing);
    scrollLift += (Math.min(window.scrollY / 500, 1) * 0.16 - scrollLift) * smoothing;
    camera.position.set(cameraBase.x + smooth.x * 0.18, cameraBase.y + smooth.y * 0.1 + scrollLift, cameraBase.z);
    camera.lookAt(target);
    key.position.x = -3 + smooth.x * 0.35;
    renderer.render(scene, camera);
    frames++;
    frameTime += rawDt;
    if (!downgraded && frames >= 150) {
      if (frameTime / frames > 0.028 && renderer.getPixelRatio() > 1) {
        renderer.setPixelRatio(1);
        resize();
        downgraded = true;
      }
      frames = 0;
      frameTime = 0;
    }
    raf = requestAnimationFrame(frame);
  }
  function syncPlayback() {
    if (destroyed) return;
    if (!document.hidden && onScreen) {
      if (!raf) {
        last = 0;
        raf = requestAnimationFrame(frame);
      }
    } else {
      cancelAnimationFrame(raf);
      raf = 0;
      last = 0;
    }
  }
  function onPointerMove(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.set(
      clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1),
      clamp(((event.clientY - rect.top) / rect.height) * 2 - 1, -1, 1),
    );
  }
  function onPointerLeave() { pointer.set(0, 0); }
  canvas.parentElement.addEventListener("pointermove", onPointerMove);
  canvas.parentElement.addEventListener("pointerleave", onPointerLeave);
  document.addEventListener("visibilitychange", syncPlayback);
  const intersection = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    syncPlayback();
  }, { threshold: 0.01 });
  intersection.observe(canvas);
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  pose(0);
  resize();

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    cancelAnimationFrame(raf);
    canvas.parentElement?.removeEventListener("pointermove", onPointerMove);
    canvas.parentElement?.removeEventListener("pointerleave", onPointerLeave);
    document.removeEventListener("visibilitychange", syncPlayback);
    intersection.disconnect();
    observer.disconnect();
    const geometries = new Set();
    const materials = new Set();
    scene.traverse((node) => {
      if (node.geometry) geometries.add(node.geometry);
      if (node.material) {
        const list = Array.isArray(node.material) ? node.material : [node.material];
        list.forEach((material) => materials.add(material));
      }
      if (node.isInstancedMesh) node.dispose();
    });
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    key.shadow.dispose();
    environmentTarget.dispose();
    renderer.dispose();
  }
  return { destroy, resize };
}
