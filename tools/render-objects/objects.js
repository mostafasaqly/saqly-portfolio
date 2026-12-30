// Source of the rendered objects in src/assets/images/objects.
// See tools/render-objects/render.mjs for how the images are written.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const W = 640;
const H = 480;

const mat = (color, o = {}) =>
  new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35, ...o });

const M = {
  white: mat('#e6e9ef'),
  paper: mat('#f3f1ec', { roughness: 0.8, clearcoat: 0 }),
  grey: mat('#98a2b5'),
  graphite: mat('#3b4558'),
  ink: mat('#1c2230'),
  blue: mat('#1d55e0', { roughness: 0.32, clearcoat: 0.7 }),
  sky: mat('#8fb4ff'),
  amber: mat('#ee8a06', { roughness: 0.36, clearcoat: 0.5 }),
  metal: mat('#c9d0dc', { metalness: 1, roughness: 0.24, clearcoat: 0 }),
};

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function mesh(geometry, material, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0]) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = m.receiveShadow = true;
  return m;
}

const box = (w, h, d, material, pos, r = 0.06, rot) =>
  mesh(new RoundedBoxGeometry(w, h, d, 6, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), material, pos, rot);

function cyl(r, h, material, pos, rot, bevel = 0.05) {
  const p = [new THREE.Vector2(0, -h / 2)];
  for (let i = 0; i <= 8; i++) {
    const a = -Math.PI / 2 + (i / 8) * (Math.PI / 2);
    p.push(new THREE.Vector2(r - bevel + Math.cos(a) * bevel, -h / 2 + bevel + Math.sin(a) * bevel));
  }
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    p.push(new THREE.Vector2(r - bevel + Math.cos(a) * bevel, h / 2 - bevel + Math.sin(a) * bevel));
  }
  p.push(new THREE.Vector2(0, h / 2));
  return mesh(new THREE.LatheGeometry(p, 72), material, pos, rot);
}

const ball = (r, material, pos) => mesh(new THREE.SphereGeometry(r, 48, 32), material, pos);
const ring = (r, t, material, pos, rot, arc = Math.PI * 2) =>
  mesh(new THREE.TorusGeometry(r, t, 24, 96, arc), material, pos, rot);
const tube = (points, r, material) =>
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 80, r, 20), material);

/** A flat shape pushed out to a bevelled solid, centred on z. */
function solid(shape, depth, material, pos, rot, bevel = 0.04) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: depth - bevel * 2,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 5,
    curveSegments: 32,
  });
  g.translate(0, 0, -(depth - bevel * 2) / 2);
  return mesh(g, material, pos, rot);
}

function roundRect(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y).absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  s.lineTo(x + w, y + h - r).absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h).absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  s.lineTo(x, y + r).absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}

function legend(text, size, color, pos, rot, font = 700) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = color;
  g.font = `${font} 300px Cairo, "Segoe UI", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  const b = g.measureText(text);
  g.fillText(text, 256, 256 + (b.actualBoundingBoxAscent - b.actualBoundingBoxDescent) / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  const m = mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.6 }),
    pos,
    rot,
  );
  m.castShadow = false;
  return m;
}

const group = (parts, pos = [0, 0, 0], rot = [0, 0, 0]) => {
  const g = new THREE.Group();
  g.add(...parts);
  g.position.set(...pos);
  g.rotation.set(...rot);
  return g;
};

/** An app window standing upright, facing +z. */
function windowSlab(w, h, body, bar, d = 0.16) {
  return [
    box(w, h, d, body, [0, 0, 0], 0.08),
    box(w - 0.16, 0.16, 0.06, bar, [0, h / 2 - 0.17, d / 2], 0.03),
    ...[0, 1, 2].map((i) =>
      ball(0.035, i ? M.grey : M.amber, [-w / 2 + 0.2 + i * 0.11, h / 2 - 0.17, d / 2 + 0.04]),
    ),
  ];
}

function keycap(size, h, material, pos) {
  const g = new RoundedBoxGeometry(size, h, size, 8, 0.12);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 1 - 0.2 * ((p.getY(i) + h / 2) / h);
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return mesh(g, material, pos);
}

const TOP = [-Math.PI / 2, 0, 0];

const OBJECTS = {
  // Projects
  'platzi-dashboard': () => [
    group([
      ...windowSlab(3, 2.1, M.white, M.graphite),
      box(0.5, 1.6, 0.1, M.grey, [-1.14, -0.13, 0.1], 0.04),
      ...[0.45, 0.8, 0.6, 1.15, 0.85].map((h, i) =>
        box(0.2, h, 0.34, i === 3 ? M.blue : M.graphite, [-0.62 + i * 0.29, -0.86 + h / 2, 0.24], 0.04),
      ),
      ring(0.24, 0.085, M.grey, [1.12, 0.32, 0.17], [0, 0, 0]),
      ring(0.24, 0.092, M.blue, [1.12, 0.32, 0.17], [0, 0, 0.4], 2.4),
      box(0.62, 0.1, 0.1, M.grey, [1.12, -0.4, 0.12], 0.04),
      box(0.62, 0.1, 0.1, M.grey, [1.12, -0.6, 0.12], 0.04),
      box(0.4, 0.1, 0.1, M.amber, [1.01, -0.8, 0.12], 0.04),
    ]),
    box(1.6, 0.12, 0.8, M.graphite, [0, -1.12, 0], 0.05),
  ],
  'angular21-saqly': () => {
    const s = 0.86;
    const at = (x, y, z) => [(x - 0.5) * (s + 0.03), y * (s + 0.03) - 0.7, (z - 0.5) * (s + 0.03)];
    return [
      box(s, s, s, M.graphite, at(0, 0, 0), 0.12),
      box(s, s, s, M.white, at(1, 0, 0), 0.12),
      box(s, s, s, M.white, at(0, 0, 1), 0.12),
      box(s, s, s, M.graphite, at(1, 0, 1), 0.12),
      box(s, s, s, M.white, at(0, 1, 0), 0.12),
      box(s, s, s, M.amber, at(1, 1, 0), 0.12),
      box(s, s, s, M.graphite, at(0, 1, 1), 0.12),
      box(s, s, s, M.blue, [1.05, 1.02, 1.05], 0.12, [0.25, 0.5, 0.18]),
    ];
  },
  'angular-supabase-crud': () => [
    ...[M.graphite, M.white, M.blue].map((m, i) => cyl(0.95, 0.52, m, [-0.35, -0.9 + i * 0.6, -0.2], undefined, 0.09)),
    ...[0, 1, 2].map((i) => ball(0.05, i === 1 ? M.graphite : M.white, [-0.05, -0.9 + i * 0.6, 0.72])),
    group(
      [
        box(1.35, 1.5, 0.12, M.white, [0, 0, 0], 0.06),
        ...[0, 1, 2].flatMap((i) => [
          box(0.18, 0.18, 0.08, i === 1 ? M.amber : M.grey, [-0.45, 0.42 - i * 0.42, 0.08], 0.04),
          box(0.68, 0.11, 0.07, i === 1 ? M.graphite : M.grey, [0.12, 0.42 - i * 0.42, 0.08], 0.035),
        ]),
      ],
      [1.05, -0.4, 0.95],
      [-0.1, 0.12, 0],
    ),
  ],
  'saasify-app': () => [
    group(windowSlab(2.3, 1.6, M.graphite, M.ink), [-0.45, 0.35, -1]),
    group(windowSlab(2.3, 1.6, M.grey, M.graphite), [0, 0, -0.25]),
    group(
      [
        ...windowSlab(2.3, 1.6, M.white, M.graphite),
        ...[-0.7, 0, 0.7].map((x, i) =>
          box(0.58, i === 1 ? 0.98 : 0.8, i === 1 ? 0.26 : 0.12, i === 1 ? M.blue : M.grey, [x, -0.2, 0.12], 0.06),
        ),
        box(0.36, 0.09, 0.05, M.white, [0, 0.08, 0.26], 0.03),
        box(0.36, 0.14, 0.07, M.amber, [0, -0.5, 0.27], 0.05),
      ],
      [0.45, -0.35, 0.5],
    ),
  ],
  'smart-invoice-generator': () => {
    const sheet = new THREE.BoxGeometry(1.75, 2.4, 0.035, 40, 60, 1);
    const p = sheet.attributes.position;
    const curl = (y) => (y > 0.5 ? -0.28 * (y - 0.5) ** 2 : y < -0.4 ? 0.34 * (y + 0.4) ** 2 : 0);
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + curl(p.getY(i)));
    sheet.computeVertexNormals();
    const line = (w, y, m, x = -0.6, h = 0.075) => box(w, h, 0.05, m, [x + w / 2, y, 0.03 + curl(y)], 0.02);
    return [
      mesh(sheet, M.paper, [-0.25, 0, 0], [-0.1, 0, 0]).add(
        line(0.5, 0.85, M.blue, -0.6, 0.18),
        line(0.7, 0.5, M.grey),
        line(1.2, 0.2, M.grey),
        line(1.2, 0, M.grey),
        line(1.2, -0.2, M.grey),
        line(0.6, -0.62, M.graphite, 0, 0.14),
      ),
      ...[0, 1, 2, 3].map((i) => cyl(0.36, 0.13, M.amber, [1.12 + (i % 2) * 0.03, -1.12 + i * 0.14, 0.62], undefined, 0.03)),
      ...[0, 1].map((i) => cyl(0.36, 0.13, M.metal, [0.55, -1.12 + i * 0.14, 1.12], undefined, 0.03)),
    ];
  },
  saqlyng: () => {
    const w = 1.9;
    const h = 1.1;
    const t = 0.08;
    const kraft = mat('#b98a55', { roughness: 0.85, clearcoat: 0 });
    const inside = mat('#8f673a', { roughness: 0.9, clearcoat: 0 });
    return [
      box(w, t, w, inside, [0, -1.1, 0], 0.02),
      box(w, h, t, kraft, [0, -0.6, w / 2], 0.02),
      box(w, h, t, kraft, [0, -0.6, -w / 2], 0.02),
      box(t, h, w, kraft, [w / 2, -0.6, 0], 0.02),
      box(t, h, w, kraft, [-w / 2, -0.6, 0], 0.02),
      group([box(w, t * 0.7, 0.75, kraft, [0, 0, 0.37], 0.02)], [0, -0.06, w / 2], [0.7, 0, 0]),
      group([box(0.75, t * 0.7, w, kraft, [0.37, 0, 0], 0.02)], [w / 2, -0.06, 0], [0, 0, -0.6]),
      group([box(w, t * 0.7, 0.75, kraft, [0, 0, -0.37], 0.02)], [0, -0.06, -w / 2], [-1, 0, 0]),
      group([box(0.75, t * 0.7, w, kraft, [-0.37, 0, 0], 0.02)], [-w / 2, -0.06, 0], [0, 0, 1]),
      box(0.42, 0.42, 0.04, M.paper, [0.55, -0.72, w / 2 + 0.05], 0.015),
      box(0.72, 0.72, 0.72, M.white, [-0.4, 0.05, -0.35], 0.1, [0.1, 0.4, 0.05]),
      box(0.66, 0.66, 0.66, M.blue, [0.4, 0.42, 0.1], 0.1, [0.3, 0.7, 0.2]),
      cyl(0.32, 0.5, M.graphite, [-0.35, -0.05, 0.5], [0.3, 0, 0.35], 0.07),
      ball(0.27, M.amber, [0.02, 0.95, -0.4]),
    ];
  },

  mahaly: () => {
    // A shop counter: awning, till with today's sales, receipt and scanner.
    const stripes = Array.from({ length: 7 }, (_, i) => {
      const s = new THREE.Shape();
      s.moveTo(0, 0);
      s.lineTo(0.8, -0.42);
      s.absarc(0.8, -0.42, 0.001, 0, 1);
      s.lineTo(0.8, -0.62);
      s.lineTo(0, -0.16);
      s.closePath();
      const m = i % 2 ? M.white : M.blue;
      const g = solid(s, 0.44, m, [0, 0, 0], [0, -Math.PI / 2, 0], 0.03);
      g.position.set(-1.32 + i * 0.44, 1.5, 0);
      return g;
    });
    const receipt = new THREE.BoxGeometry(0.5, 0.95, 0.02, 4, 30, 1);
    const p = receipt.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - 0.3 * (p.getY(i) + 0.475) ** 2);
    receipt.computeVertexNormals();
    return [
      box(3.3, 0.7, 1.5, M.graphite, [0, -1.25, 0.1], 0.08),
      box(3.5, 0.14, 1.7, M.white, [0, -0.85, 0.1], 0.05),
      box(0.12, 2.4, 0.12, M.grey, [-1.45, 0.3, -0.35], 0.03),
      box(0.12, 2.4, 0.12, M.grey, [1.45, 0.3, -0.35], 0.03),
      group(stripes, [0, 0, -0.45]),
      group(
        [
          box(1.5, 1.0, 0.12, M.ink, [0, 0, 0], 0.07),
          box(1.36, 0.86, 0.04, M.white, [0, 0, 0.06], 0.02),
          box(0.55, 0.16, 0.05, M.blue, [-0.33, 0.26, 0.09], 0.03),
          ...[0.2, 0.34, 0.27, 0.46].map((h, i) =>
            box(0.13, h, 0.1, i === 3 ? M.blue : M.graphite, [-0.52 + i * 0.19, -0.33 + h / 2, 0.11], 0.025),
          ),
          ...[0, 1, 2].map((i) => box(0.42, 0.1, 0.05, i === 2 ? M.amber : M.grey, [0.4, 0.2 - i * 0.2, 0.09], 0.03)),
        ],
        [-0.5, -0.13, 0.35],
        [-0.22, 0.1, 0],
      ),
      box(0.4, 0.2, 0.4, M.graphite, [-0.5, -0.7, 0.2], 0.05),
      box(0.8, 0.42, 0.6, M.ink, [0.9, -0.57, 0.35], 0.09),
      mesh(receipt, M.paper, [0.9, 0.05, 0.3]),
      ...[0, 1, 2].map((i) => box(0.32, 0.045, 0.03, i === 2 ? M.blue : M.grey, [0.9, 0.26 - i * 0.13, 0.3 - 0.3 * (0.69 - i * 0.13) ** 2 + 0.02], 0.012)),
    ];
  },
  swoimy: () => {
    // The sprint board, with a paid invoice and the team's workload around it.
    const row = (w, y, m) => [
      box(1.5, 0.1, 0.05, M.grey, [0.3, y, 0.1], 0.045),
      box(w, 0.12, 0.1, m, [-0.45 + w / 2, y, 0.12], 0.055),
      box(0.38, 0.1, 0.05, M.graphite, [-0.88, y, 0.1], 0.03),
    ];
    const column = (x, cards) => [
      box(0.78, 0.98, 0.05, M.grey, [x, -0.52, 0.1], 0.05),
      ...cards.map((m, i) => box(0.66, 0.3, 0.16, m, [x, -0.22 - i * 0.38, 0.16], 0.05)),
    ];
    return [
      group([
        box(2.85, 2.35, 0.18, M.white, [0, 0, 0], 0.1),
        ...row(1.05, 0.88, M.blue),
        ...row(0.45, 0.62, M.amber),
        ...row(0.28, 0.36, M.graphite),
        ...column(-0.9, [M.white, M.amber]),
        ...column(0, [M.blue]),
        ...column(0.9, [M.graphite, M.graphite]),
      ]),
      group(
        [
          box(1.35, 0.85, 0.14, M.graphite, [0, 0, 0], 0.08),
          box(0.75, 0.17, 0.06, M.white, [-0.17, 0.08, 0.08], 0.04),
          box(0.45, 0.08, 0.05, M.grey, [-0.32, 0.27, 0.08], 0.03),
          cyl(0.2, 0.1, M.blue, [0.38, -0.17, 0.1], [Math.PI / 2, 0, 0], 0.04),
          box(0.06, 0.12, 0.05, M.white, [0.33, -0.2, 0.17], 0.02, [0, 0, 0.75]),
          box(0.06, 0.21, 0.05, M.white, [0.42, -0.16, 0.17], 0.02, [0, 0, -0.65]),
        ],
        [1.2, 1.1, 0.55],
        [0, 0, -0.06],
      ),
      group(
        [
          box(1.3, 0.8, 0.14, M.blue, [0, 0, 0], 0.08),
          ...[0.8, 0.6, 0.95].map((w, i) => box(w, 0.1, 0.07, i === 2 ? M.amber : M.white, [-0.48 + w / 2, 0.22 - i * 0.22, 0.09], 0.045)),
        ],
        [1.15, -1.05, 0.75],
        [0, 0, 0.05],
      ),
    ];
  },

  // Tracks
  'track-programming': () => [
    group(windowSlab(2.7, 1.9, M.ink, M.graphite), [-0.25, 0.15, -0.3]),
    ...[
      [0.5, M.blue, 0], [0.8, M.white, 0.62],
    ].map(([w, m, x]) => box(w, 0.13, 0.1, m, [-1.32 + x + w / 2, 0.55, -0.18], 0.04)),
    ...[[0.7, M.amber, 0.25], [0.55, M.grey, 1.05]].map(([w, m, x]) => box(w, 0.13, 0.1, m, [-1.32 + x + w / 2, 0.25, -0.18], 0.04)),
    box(0.95, 0.13, 0.1, M.white, [-0.6, -0.05, -0.18], 0.04),
    box(0.4, 0.13, 0.1, M.blue, [-1.12, -0.35, -0.18], 0.04),
    // C++
    ring(0.52, 0.17, M.blue, [0.55, -0.55, 0.75], [0, 0, Math.PI * 0.25], Math.PI * 1.5),
    ...[1.32, 1.95].flatMap((x) => [
      box(0.46, 0.16, 0.24, M.white, [x, -0.55, 0.75], 0.06),
      box(0.16, 0.46, 0.24, M.white, [x, -0.55, 0.75], 0.06),
    ]),
  ],
  'track-frontend': () => [
    group(
      [
        ...windowSlab(2.8, 2, M.white, M.graphite),
        box(2.5, 0.5, 0.14, M.blue, [0, 0.38, 0.12], 0.06),
        box(1.1, 0.1, 0.06, M.white, [-0.55, 0.46, 0.21], 0.03),
        box(0.6, 0.1, 0.06, M.sky, [-0.8, 0.28, 0.21], 0.03),
        box(0.76, 0.72, 0.12, M.grey, [-0.87, -0.42, 0.12], 0.06),
        box(0.76, 0.72, 0.12, M.grey, [0, -0.42, 0.12], 0.06),
      ],
      [-0.2, 0.1, -0.3],
    ),
    box(0.76, 0.72, 0.16, M.amber, [0.95, -0.42, 0.75], 0.07, [0.1, 0.25, -0.12]),
    solid(
      (() => {
        const s = new THREE.Shape();
        [[0, 0], [0, -0.95], [0.23, -0.74], [0.4, -1.08], [0.56, -1], [0.4, -0.67], [0.7, -0.65]].forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
        s.closePath();
        return s;
      })(),
      0.2, M.grey, [1.2, -0.45, 1.05], undefined, 0.04,
    ),
  ],
  'track-ai': () => [
    group(
      [
        box(2.1, 0.3, 2.1, M.graphite, [0, 0, 0], 0.12),
        box(1.35, 0.3, 1.35, M.blue, [0, 0.24, 0], 0.12),
        legend('AI', 1.15, '#ffffff', [0, 0.395, 0], TOP),
        ...[-0.72, -0.36, 0, 0.36, 0.72].flatMap((k) => [
          box(0.13, 0.1, 0.42, M.metal, [k, -0.02, 1.2], 0.03),
          box(0.13, 0.1, 0.42, M.metal, [k, -0.02, -1.2], 0.03),
          box(0.42, 0.1, 0.13, M.metal, [1.2, -0.02, k], 0.03),
          box(0.42, 0.1, 0.13, M.metal, [-1.2, -0.02, k], 0.03),
        ]),
        tube([V(1.35, 0, 0.36), V(1.75, 0, 0.4), V(2, 0.3, 0.5), V(2, 0.6, 0.5)], 0.05, M.amber),
        ball(0.28, M.amber, [2, 0.85, 0.5]),
        tube([V(-0.36, 0, -1.35), V(-0.4, 0.05, -1.7), V(-0.5, 0.45, -1.85), V(-0.5, 0.8, -1.85)], 0.05, M.white),
        box(0.5, 0.5, 0.5, M.white, [-0.5, 1.02, -1.85], 0.1),
      ],
      [0, 0, 0],
      [0.32, 0.1, 0],
    ),
  ],
  'track-content': () => {
    const play = new THREE.Shape();
    play.moveTo(-0.26, 0.36);
    play.lineTo(0.38, 0);
    play.lineTo(-0.26, -0.36);
    play.closePath();
    const bar = (tilt) =>
      group(
        [
          box(2.8, 0.34, 0.24, M.ink, [1.4, 0, 0], 0.05),
          ...[0, 1, 2, 3].map((i) => box(0.2, 0.3, 0.26, M.white, [0.45 + i * 0.66, 0, 0], 0.02, [0, 0, -0.45])),
        ],
        [-1.4, tilt ? 1.02 : 0.64, 0],
        [0, 0, tilt],
      );
    return [
      box(2.8, 1.75, 0.24, M.graphite, [0, -0.42, 0], 0.1),
      bar(0),
      bar(0.3),
      cyl(0.62, 0.2, M.blue, [0, -0.45, 0.16], [Math.PI / 2, 0, 0], 0.06),
      solid(play, 0.16, M.white, [0, -0.45, 0.3], undefined, 0.04),
      group([cyl(0.2, 0.5, M.metal, [0, 0.3, 0], undefined, 0.18), cyl(0.05, 0.6, M.ink, [0, -0.1, 0], undefined, 0.01), cyl(0.32, 0.1, M.amber, [0, -0.42, 0], undefined, 0.04)], [1.5, -0.85, 0.9]),
    ];
  },
  'track-bundle': () => {
    // Eight courses: eight books.
    const colors = [M.graphite, M.blue, M.white, M.amber, M.grey, M.blue, M.graphite, M.white];
    const heights = [0.3, 0.24, 0.32, 0.22, 0.28, 0.3, 0.22, 0.26];
    let y = -1.1;
    return colors.map((m, i) => {
      const h = heights[i];
      const g = group(
        [
          box(2.1, 0.05, 1.45, m, [0, h / 2 - 0.025, 0], 0.02),
          box(2.1, 0.05, 1.45, m, [0, -h / 2 + 0.025, 0], 0.02),
          box(2.1, h, 0.06, m, [0, 0, 0.7], 0.03),
          box(2.0, h - 0.08, 1.36, M.paper, [0, 0, -0.02], 0.01),
          box(0.5, 0.05, 0.03, m === M.white ? M.graphite : M.white, [-0.4, 0, 0.735], 0.012),
        ],
        [Math.sin(i * 2.1) * 0.09, y + h / 2, Math.cos(i * 1.7) * 0.05],
        [0, Math.sin(i * 1.9) * 0.13, 0],
      );
      y += h + 0.012;
      return g;
    });
  },
  'js-everywhere': () => [
    box(1.45, 1.45, 1.45, M.amber, [0, -0.1, 0], 0.16),
    legend('JS', 1.25, '#1c2230', [0.1, -0.22, 0.727]),
    // Web, mobile and desktop around the same cube.
    group([...windowSlab(1.7, 1.15, M.white, M.graphite, 0.12), box(0.6, 0.55, 0.08, M.blue, [-0.42, -0.12, 0.08], 0.04), box(0.6, 0.1, 0.06, M.grey, [0.35, 0.02, 0.08], 0.03), box(0.6, 0.1, 0.06, M.grey, [0.35, -0.2, 0.08], 0.03)], [-1.05, 0.95, -0.8]),
    group([solid(roundRect(0.7, 1.35, 0.13), 0.14, M.ink), solid(roundRect(0.6, 1.25, 0.09), 0.04, M.white, [0, 0, 0.06], undefined, 0.01), box(0.46, 0.4, 0.07, M.blue, [0, 0.3, 0.1], 0.04), box(0.46, 0.08, 0.05, M.grey, [0, -0.04, 0.09], 0.02), box(0.46, 0.16, 0.07, M.graphite, [0, -0.38, 0.1], 0.04)], [1.4, -0.4, 0.65]),
    group([box(1.5, 0.95, 0.1, M.graphite, [0, 0.45, 0], 0.05), box(1.36, 0.8, 0.04, M.blue, [0, 0.46, 0.05], 0.02), box(0.16, 0.4, 0.1, M.grey, [0, -0.15, -0.02], 0.03), box(0.7, 0.07, 0.4, M.grey, [0, -0.33, 0], 0.03)], [1.25, 0.95, -0.9]),
  ],

  // Training pages
  certificate: () => [
    group(
      [
        box(2.7, 1.9, 0.1, M.paper, [0, 0, 0], 0.05),
        ...[[2.4, 0.05, 0, 0.8], [2.4, 0.05, 0, -0.8]].map(([w, h, x, y]) => box(w, h, 0.03, M.blue, [x, y, 0.06], 0.012)),
        ...[-1.2, 1.2].map((x) => box(0.05, 1.65, 0.03, M.blue, [x, 0, 0.06], 0.012)),
        box(1.2, 0.17, 0.05, M.graphite, [0, 0.45, 0.06], 0.03),
        box(1.7, 0.08, 0.04, M.grey, [0, 0.12, 0.06], 0.02),
        box(1.4, 0.08, 0.04, M.grey, [0, -0.08, 0.06], 0.02),
      ],
      [0, 0.15, 0],
    ),
    box(0.24, 0.8, 0.05, M.blue, [0.62, -0.95, 0.12], 0.02, [0, 0, -0.18]),
    box(0.24, 0.8, 0.05, M.blue, [0.94, -0.95, 0.14], 0.02, [0, 0, 0.18]),
    cyl(0.42, 0.16, M.amber, [0.78, -0.55, 0.24], [Math.PI / 2, 0, 0], 0.05),
    ring(0.29, 0.035, M.white, [0.78, -0.55, 0.33]),
  ],
  progress: () => [
    box(2.1, 2.5, 0.16, M.graphite, [0, 0, 0], 0.12),
    box(1.85, 2.15, 0.06, M.paper, [0, -0.08, 0.09], 0.03),
    box(0.8, 0.26, 0.2, M.metal, [0, 1.18, 0.1], 0.07),
    ...[1.45, 1.1, 0.7].flatMap((w, i) => [
      box(1.5, 0.16, 0.05, M.grey, [0, 0.5 - i * 0.48, 0.13], 0.07),
      box(w, 0.18, 0.12, i === 2 ? M.amber : M.blue, [-0.75 + w / 2, 0.5 - i * 0.48, 0.17], 0.08),
    ]),
    cyl(0.36, 0.14, M.blue, [0.95, -1, 0.35], [Math.PI / 2, 0, 0], 0.05),
    box(0.1, 0.24, 0.08, M.white, [0.85, -1.05, 0.44], 0.03, [0, 0, 0.75]),
    box(0.1, 0.4, 0.08, M.white, [1.01, -0.98, 0.44], 0.03, [0, 0, -0.65]),
  ],
  coupon: () => {
    const ticket = (m, print, pos, rot) => {
      const s = new THREE.Shape();
      s.moveTo(-1.2, -0.6);
      s.lineTo(1.2, -0.6);
      s.absarc(1.2, 0, 0.2, -Math.PI / 2, Math.PI / 2, true);
      s.lineTo(1.2, 0.6);
      s.lineTo(-1.2, 0.6);
      s.absarc(-1.2, 0, 0.2, Math.PI / 2, -Math.PI / 2, true);
      s.closePath();
      return group(
        [
          solid(s, 0.14, m, undefined, undefined, 0.035),
          ...[0, 1, 2, 3, 4].map((i) => box(0.05, 0.12, 0.03, print, [0.5, -0.42 + i * 0.21, 0.07], 0.012)),
          box(0.85, 0.16, 0.05, print, [-0.35, 0.18, 0.07], 0.03),
          box(0.6, 0.1, 0.05, print, [-0.47, -0.12, 0.07], 0.03),
        ],
        pos,
        rot,
      );
    };
    return [
      ticket(M.graphite, M.grey, [0.15, 0.62, -0.7], [0, 0, 0.12]),
      ticket(M.white, M.graphite, [0.05, 0.1, 0], [0, 0, 0.02]),
      ticket(M.blue, M.white, [-0.1, -0.5, 0.7], [0, 0, -0.08]),
    ];
  },
  arabic: () => [
    box(1.6, 1.6, 1.6, M.blue, [0, 0, 0], 0.2),
    legend('ع', 1.5, '#ffffff', [0.05, 0, 0.803]),
    legend('أ', 1.3, '#ffffff', [-0.803, 0, 0], [0, -Math.PI / 2, 0]),
    legend('ب', 1.2, '#ffffff', [0, 0.803, 0], TOP),
    box(0.75, 0.75, 0.75, M.amber, [1.35, -0.42, 0.55], 0.11, [0, 0.35, 0]),
    box(0.55, 0.55, 0.55, M.white, [-1.05, -0.52, 0.85], 0.09, [0, -0.3, 0]),
  ],
  booking: () => [
    box(2.4, 2.1, 0.26, M.white, [0, -0.1, 0], 0.1),
    box(2.4, 0.55, 0.3, M.blue, [0, 0.72, 0], 0.1),
    ...[-0.65, 0.65].map((x) => cyl(0.09, 0.5, M.metal, [x, 1.02, 0], undefined, 0.04)),
    ...Array.from({ length: 12 }, (_, i) =>
      box(0.36, 0.32, 0.08, i === 6 ? M.amber : M.grey, [-0.78 + (i % 4) * 0.52, 0.12 - Math.floor(i / 4) * 0.44, 0.15], 0.05),
    ),
    cyl(0.62, 0.2, M.graphite, [1.2, -0.95, 0.55], [Math.PI / 2, 0, 0], 0.06),
    cyl(0.5, 0.05, M.white, [1.2, -0.95, 0.65], [Math.PI / 2, 0, 0], 0.015),
    box(0.06, 0.34, 0.05, M.ink, [1.2, -0.81, 0.7], 0.02),
    box(0.28, 0.06, 0.05, M.blue, [1.32, -0.95, 0.7], 0.02),
  ],

  // Open source
  'ngx-saqly-login': () => [
    ring(0.6, 0.15, M.metal, [0, 0.42, 0], [0, 0, 0], Math.PI),
    cyl(0.15, 0.5, M.metal, [-0.6, 0.2, 0], undefined, 0.01),
    cyl(0.15, 0.5, M.metal, [0.6, 0.2, 0], undefined, 0.01),
    box(2, 1.55, 0.85, M.blue, [0, -0.6, 0], 0.2),
    cyl(0.2, 0.08, M.ink, [0, -0.45, 0.43], [Math.PI / 2, 0, 0], 0.03),
    box(0.15, 0.48, 0.08, M.ink, [0, -0.72, 0.43], 0.03),
  ],
  'ngx-saqly-work-balance': () => {
    const pan = (x, y) => [
      tube([V(x, y + 1.05, 0), V(x - 0.5, y, 0)], 0.018, M.metal),
      tube([V(x, y + 1.05, 0), V(x + 0.5, y, 0)], 0.018, M.metal),
      cyl(0.6, 0.1, M.graphite, [x, y, 0], undefined, 0.045),
    ];
    return [
      cyl(0.7, 0.16, M.graphite, [0, -1.25, 0], undefined, 0.06),
      cyl(0.08, 2.25, M.metal, [0, -0.1, 0], undefined, 0.02),
      box(2.5, 0.13, 0.17, M.white, [0, 0.95, 0], 0.06),
      ball(0.17, M.blue, [0, 0.98, 0]),
      ...pan(-1.14, -0.1),
      ...pan(1.14, -0.1),
      box(0.52, 0.52, 0.52, M.blue, [-1.14, 0.22, 0], 0.08, [0, 0.4, 0]),
      ball(0.31, M.amber, [1.14, 0.25, 0]),
    ];
  },
  'ngx-saqly-supabase': () => [
    ...[M.graphite, M.white, M.graphite].map((m, i) => cyl(0.72, 0.44, m, [-0.85, -0.85 + i * 0.5, -0.2], undefined, 0.08)),
    tube([V(-0.3, -0.35, 0.3), V(0, -0.42, 0.55), V(0.3, -0.75, 0.7), V(0.65, -0.98, 0.6), V(0.93, -0.75, 0.4), V(1, -0.4, 0.3), V(1, -0.12, 0.3)], 0.07, M.amber),
    box(1.05, 1.05, 1.05, M.blue, [1, 0.42, 0.3], 0.16),
    cyl(0.13, 0.12, M.metal, [1, -0.14, 0.3], undefined, 0.03),
    box(0.55, 0.1, 0.06, M.white, [1, 0.58, 0.84], 0.03),
    box(0.35, 0.1, 0.06, M.sky, [0.9, 0.36, 0.84], 0.03),
  ],
  'arab-dev-snippets': () => [group([
    box(3.1, 0.3, 1.75, M.graphite, [0, -0.85, 0], 0.12),
    keycap(1.3, 0.72, M.white, [-0.72, -0.35, 0]),
    legend('ض', 0.95, '#1c2230', [-0.72, 0.018, 0], TOP),
    keycap(1.3, 0.72, M.blue, [0.72, -0.05, 0]),
    legend('{ }', 0.85, '#ffffff', [0.72, 0.318, 0], TOP),
  ], [0, 0, 0], [0.55, -0.3, 0])],

  // Services
  'angular-development': () => {
    const bracket = (dir) => {
      const s = new THREE.Shape();
      [[0.42, 0.95], [0.72, 0.66], [0.06, 0], [0.72, -0.66], [0.42, -0.95], [-0.52, 0]].forEach(([x, y], i) =>
        i ? s.lineTo(x * dir, y) : s.moveTo(x * dir, y),
      );
      s.closePath();
      return s;
    };
    return [
      solid(bracket(1), 0.55, M.white, [-1.2, 0, 0], undefined, 0.07),
      box(0.36, 2.3, 0.55, M.blue, [0, 0, 0], 0.09, [0, 0, -0.32]),
      solid(bracket(-1), 0.55, M.white, [1.2, 0, 0], undefined, 0.07),
    ];
  },
  'saas-mvp': () => [
    group(windowSlab(2.4, 1.7, M.white, M.graphite), [-0.35, 0.15, -0.3]),
    box(0.9, 0.95, 0.12, M.grey, [-0.95, -0.02, -0.18], 0.05),
    box(0.75, 0.12, 0.08, M.graphite, [0.2, 0.35, -0.18], 0.03),
    box(0.75, 0.12, 0.08, M.grey, [0.2, 0.12, -0.18], 0.03),
    group(
      [
        solid(roundRect(1, 1.95, 0.17), 0.18, M.ink),
        solid(roundRect(0.88, 1.82, 0.12), 0.05, M.white, [0, 0, 0.08], undefined, 0.012),
        box(0.7, 0.6, 0.1, M.blue, [0, 0.42, 0.13], 0.05),
        box(0.7, 0.1, 0.06, M.grey, [0, -0.06, 0.12], 0.03),
        box(0.48, 0.1, 0.06, M.grey, [-0.11, -0.24, 0.12], 0.03),
        box(0.7, 0.22, 0.12, M.amber, [0, -0.62, 0.14], 0.07),
      ],
      [1.05, -0.3, 0.75],
    ),
  ],
  mentoring: () => {
    const bubble = (w, h, m, tail) => {
      const g = solid(roundRect(w, h, 0.26), 0.42, m, undefined, undefined, 0.07);
      const s = new THREE.Shape();
      s.moveTo(-0.22, 0.1);
      s.lineTo(0.22, 0.1);
      s.lineTo(tail * 0.24, -0.34);
      s.closePath();
      return group([g, solid(s, 0.42, m, [-tail * (w / 2 - 0.5), -h / 2, 0], undefined, 0.07)]);
    };
    const a = bubble(2, 1.15, M.white, -1);
    a.position.set(-0.45, 0.55, -0.35);
    a.add(
      box(1.2, 0.13, 0.1, M.graphite, [-0.14, 0.2, 0.22], 0.04),
      box(0.8, 0.13, 0.1, M.grey, [-0.34, -0.08, 0.22], 0.04),
    );
    const b = bubble(1.75, 1.05, M.blue, 1);
    b.position.set(0.6, -0.65, 0.55);
    b.add(...[-0.4, 0, 0.4].map((x) => ball(0.12, M.white, [x, 0, 0.23])));
    return [a, b];
  },
  'technical-consultation': () => {
    const needle = (dir) => {
      const s = new THREE.Shape();
      s.moveTo(-0.16, 0);
      s.lineTo(0.16, 0);
      s.lineTo(0, dir * 0.82);
      s.closePath();
      return s;
    };
    const face = (parts) => group(parts, [0, -0.1, 0], [-1.05, 0, 0]);
    return [
      face([
        cyl(1.4, 0.4, M.graphite, [0, 0, 0], [Math.PI / 2, 0, 0], 0.1),
        ring(1.26, 0.1, M.metal, [0, 0, 0.2]),
        cyl(1.16, 0.06, M.white, [0, 0, 0.2], [Math.PI / 2, 0, 0], 0.02),
        ...Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * Math.PI * 2;
          return box(0.05, i % 3 ? 0.13 : 0.24, 0.04, i % 3 ? M.grey : M.ink, [Math.sin(a) * 0.98, Math.cos(a) * 0.98, 0.24], 0.015, [0, 0, -a]);
        }),
        group([
          solid(needle(1), 0.1, M.blue, [0, 0.03, 0.33], undefined, 0.025),
          solid(needle(-1), 0.1, M.grey, [0, -0.03, 0.33], undefined, 0.025),
          cyl(0.13, 0.14, M.amber, [0, 0, 0.36], [Math.PI / 2, 0, 0], 0.04),
        ], [0, 0, 0], [0, 0, -0.6]),
      ]),
    ];
  },
  contact: () => {
    const w = 2.7;
    const h = 1.75;
    const flap = new THREE.Shape();
    flap.moveTo(-w / 2 + 0.17, 0);
    flap.lineTo(w / 2 - 0.17, 0);
    flap.lineTo(0.12, -0.98);
    flap.quadraticCurveTo(0, -1.07, -0.12, -0.98);
    flap.closePath();
    return [
      group(
        [
          box(w, h, 0.2, M.white, [0, 0, 0], 0.08),
          solid(flap, 0.09, M.paper, [0, h / 2 - 0.08, 0.14], undefined, 0.03),
          cyl(0.25, 0.12, M.blue, [0, -0.14, 0.22], [Math.PI / 2, 0, 0], 0.04),
        ],
        [0, 0, 0],
        [-0.12, 0, 0.06],
      ),
    ];
  },
};

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(3);
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.03).texture;

function shoot(build) {
  const scene = new THREE.Scene();
  scene.environment = env;
  scene.environmentIntensity = 0.42;
  const object = group(build());
  scene.add(object);

  const camera = new THREE.PerspectiveCamera(20, W / H, 0.1, 60);
  const dir = V(-0.62, 0.52, 1).normalize();

  const bounds = new THREE.Box3().setFromObject(object);
  object.position.sub(bounds.getCenter(V(0, 0, 0)));
  object.updateMatrixWorld(true);

  const key = new THREE.DirectionalLight('#fff4e6', 2.5);
  key.position.set(-3.5, 6, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096);
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 16 });
  key.shadow.radius = 5;
  key.shadow.normalBias = 0.02;
  const rim = new THREE.DirectionalLight('#7fa6ff', 2.4);
  rim.position.set(5, 2, -3);
  scene.add(key, rim);

  // Move the camera back until every vertex fits, then recentre what it sees.
  camera.position.copy(dir).multiplyScalar(10);
  camera.lookAt(0, 0, 0);
  const points = [];
  object.traverse((o) => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i += 3) points.push(V(0, 0, 0).fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld));
  });
  for (let pass = 0; pass < 6; pass++) {
    camera.updateMatrixWorld(true);
    let [x0, x1, y0, y1] = [9, -9, 9, -9];
    for (const p of points) {
      const q = p.clone().project(camera);
      x0 = Math.min(x0, q.x);
      x1 = Math.max(x1, q.x);
      y0 = Math.min(y0, q.y);
      y1 = Math.max(y1, q.y);
    }
    const dist = camera.position.length();
    const half = Math.tan(THREE.MathUtils.degToRad(10)) * dist;
    const shift = V(((x0 + x1) / 2) * half * camera.aspect, ((y0 + y1) / 2) * half, 0).applyQuaternion(camera.quaternion);
    points.forEach((p) => p.sub(shift));
    object.position.sub(shift);
    camera.position.multiplyScalar(Math.max((x1 - x0) / 2, (y1 - y0) / 2) / 0.94);
  }

  renderer.render(scene, camera);
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const ctx = out.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(renderer.domElement, 0, 0, W, H);
  return out.toDataURL('image/webp', 0.9);
}

await document.fonts.load('700 300px Cairo', 'ض');
const only = new URLSearchParams(location.search).get('only');
window.rendered = {};
for (const [name, build] of Object.entries(OBJECTS)) {
  if (only && !only.split(',').includes(name)) continue;
  window.rendered[name] = shoot(build);
  const img = new Image();
  img.src = window.rendered[name];
  img.title = name;
  document.body.append(img);
}
window.done = true;
