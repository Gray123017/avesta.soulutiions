/* Avesta's 3D network scene.
 *
 * Imported only from this file so esbuild can tree-shake three: the full
 * library is 2084KB raw / 411KB gzipped, which is not something to put in
 * front of a phone on a Zambian mobile connection. Only the pieces named
 * below are pulled in.
 *
 * Orbit control is hand-rolled rather than imported, because OrbitControls
 * brings in more than a drag-to-rotate needs.
 */
import {
  Scene, PerspectiveCamera, WebGLRenderer, Group,
  BoxGeometry, CylinderGeometry, SphereGeometry,
  MeshStandardMaterial, MeshBasicMaterial, Mesh,
  AmbientLight, DirectionalLight, Color, Fog,
  BufferGeometry, Float32BufferAttribute, LineBasicMaterial, Line,
  MathUtils,
} from 'three';

const GREEN = 0x163e33;
const GOLD  = 0xd98e3b;
const SLATE = 0x2f4a42;
const PALE  = 0xe8efea;

function box(w, h, d, colour, metal = 0.25, rough = 0.55) {
  return new Mesh(new BoxGeometry(w, h, d),
    new MeshStandardMaterial({ color: colour, metalness: metal, roughness: rough }));
}

/* A small office as Avesta actually wires one: a router, a switch, two
 * workstations and a camera, with the links drawn between them. */
function buildNetwork() {
  const g = new Group();
  const nodes = [];

  const router = box(1.5, 0.35, 1.0, GREEN, 0.4, 0.4);
  router.position.set(0, 1.4, 0);
  g.add(router); nodes.push(router);

  for (let i = 0; i < 3; i++) {
    const led = new Mesh(new SphereGeometry(0.06, 10, 10),
      new MeshBasicMaterial({ color: GOLD }));
    led.position.set(-0.45 + i * 0.3, 1.58, 0.45);
    g.add(led);
  }

  const sw = box(1.8, 0.28, 0.9, SLATE, 0.5, 0.4);
  sw.position.set(0, 0.5, 0);
  g.add(sw); nodes.push(sw);

  const seats = [[-2.0, -0.7, 1.1], [2.0, -0.7, 1.1]];
  for (const [x, y, z] of seats) {
    const screen = box(1.15, 0.72, 0.09, PALE, 0.1, 0.8);
    screen.position.set(x, y + 0.45, z);
    const stand = box(0.14, 0.34, 0.14, SLATE, 0.5, 0.5);
    stand.position.set(x, y + 0.02, z);
    const base = box(0.6, 0.06, 0.34, SLATE, 0.5, 0.5);
    base.position.set(x, y - 0.17, z);
    g.add(screen, stand, base); nodes.push(screen);
  }

  const camBody = new Mesh(new CylinderGeometry(0.17, 0.17, 0.52, 14),
    new MeshStandardMaterial({ color: PALE, metalness: 0.3, roughness: 0.5 }));
  camBody.rotation.z = Math.PI / 2;
  camBody.rotation.y = -0.4;
  camBody.position.set(-2.1, 1.5, -0.6);
  const lens = new Mesh(new SphereGeometry(0.11, 12, 12),
    new MeshStandardMaterial({ color: 0x111a17, metalness: 0.8, roughness: 0.2 }));
  lens.position.set(-1.85, 1.44, -0.6);
  g.add(camBody, lens); nodes.push(camBody);

  /* The links. A line between two points, not a gradient stroke: a gradient
   * on an axis-aligned line paints nothing, which silently blanked these
   * same connections when they were drawn in SVG. */
  const link = (a, b) => {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(
      [a.x, a.y, a.z, b.x, b.y, b.z], 3));
    return new Line(geo, new LineBasicMaterial({ color: GOLD, transparent: true, opacity: 0.55 }));
  };
  g.add(link(router.position, sw.position));
  for (const n of nodes.slice(2)) g.add(link(sw.position, n.position));

  return g;
}

export function mount(canvas, opts = {}) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true,
    powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));

  const scene = new Scene();
  scene.fog = new Fog(new Color(0xf4f7f5), 9, 18);

  const camera = new PerspectiveCamera(42, 1, 0.1, 100);
  camera.position.set(0, 1.1, 7.2);

  scene.add(new AmbientLight(0xffffff, 1.5));
  const key = new DirectionalLight(0xffffff, 2.1);
  key.position.set(3, 6, 5);
  scene.add(key);
  const rim = new DirectionalLight(0xd98e3b, 0.8);
  rim.position.set(-5, 2, -4);
  scene.add(rim);

  const world = buildNetwork();
  scene.add(world);

  let spin = 0.5, drag = false, lastX = 0, vel = 0, raf = 0, stopped = false;
  const reduce = opts.reduce === true;

  const size = () => {
    const r = canvas.getBoundingClientRect();
    const w = Math.max(1, r.width), h = Math.max(1, r.height);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  size();

  const onDown = e => { drag = true; lastX = (e.touches ? e.touches[0] : e).clientX; vel = 0; };
  const onMove = e => {
    if (!drag) return;
    const x = (e.touches ? e.touches[0] : e).clientX;
    vel = (x - lastX) * 0.006;
    spin += vel; lastX = x;
    if (e.cancelable) e.preventDefault();
  };
  const onUp = () => { drag = false; };
  canvas.addEventListener('pointerdown', onDown);
  addEventListener('pointermove', onMove, { passive: false });
  addEventListener('pointerup', onUp);
  canvas.addEventListener('touchstart', onDown, { passive: true });
  canvas.addEventListener('touchmove', onMove, { passive: false });
  canvas.addEventListener('touchend', onUp);
  addEventListener('resize', size);

  const tick = () => {
    if (stopped) return;
    raf = requestAnimationFrame(tick);
    if (!drag) { spin += reduce ? 0 : 0.0022 + vel; vel *= 0.94; }
    world.rotation.y = spin;
    world.rotation.x = MathUtils.lerp(world.rotation.x, -0.12, 0.05);
    renderer.render(scene, camera);
  };
  tick();

  return {
    destroy() {
      stopped = true;
      cancelAnimationFrame(raf);
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerup', onUp);
      removeEventListener('resize', size);
      scene.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose());
      });
      renderer.dispose();
    },
    pause() { stopped = true; cancelAnimationFrame(raf); },
    resume() { if (stopped) { stopped = false; tick(); } },
  };
}
