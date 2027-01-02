// Eine 3D-Figur, die eine Übung vormacht. Sie wird auf dem Gerät berechnet, es gibt keine Bilder, Videos oder fremden Bibliotheken.
//
// Von der Seite: [Hüfte x, y, Neigung des Oberkörpers in Grad, Hand 1 x, y, Hand 2 x, y, Fuß 1 x, y, Fuß 2 x, y].
// Von vorn (vorn: true): [Hüfte seitlich, y, vor, Neigung seitlich, nach vorn, dann Hand 1, Hand 2, Fuß 1, Fuß 2 je seitlich, y, vor].
// Ellbogen und Knie ergeben sich daraus. Der Boden liegt bei y = 84.
// fuss: 0 flach am Boden, 1 im rechten Winkel zum Unterschenkel, 2 gestreckt.

const RUMPF = 24; const ARM = 12; const BEIN = 17.1; const BODEN = 84; const SCHULTER = 7.5; const HUEFTE = 4.2;
// Auf welche Seite sich Arm 1, Arm 2, Bein 1 und Bein 2 beugen
const SEITE = [1, 1, -1, -1]; const RUECKENLAGE = [-1, -1, 1, 1]; const BAUCHLAGE = [-1, -1, -1, -1];

const STAND = [60, 48, 0, 63, 47, 61, 47, 60, 82, 60, 82];
const STUETZ = [53, 65, 75, 76, 82, 76, 82, 16, 82, 16, 82];
const STUETZ_TIEF = [53, 74, 86, 76, 82, 76, 82, 16, 82, 16, 82];
const HOCKE = [52, 66, 55, 73, 80, 73, 80, 54, 82, 54, 82];
const RUECKEN = [54, 78, 90, 100, 77, 100, 77, 16, 79, 16, 79];

// dauer: Sekunden für einen ganzen Durchlauf
const FIGUREN = {
  'Locker laufen, Arme öffnen und schließen': { dauer: 1.6, vorn: true, gestreckt: true, haltungen: [[60, 48, 0, 0, 4, 28, 25, 2, 92, 25, 2, 55, 82, 0, 65, 72, -9], [60, 47, 0, 0, 4, 57, 27, 24, 63, 27, 24, 55, 72, -9, 65, 82, 0]] },
  'Burpees': { fuss: [0, 0, 1, 1, 1, 0, 0], dauer: 4, haltungen: [STAND, HOCKE, STUETZ, STUETZ_TIEF, STUETZ, HOCKE, [60, 42, 0, 64, -3, 61, -3, 60, 76, 60, 76]] },
  'Schattenboxen': { dauer: 1.2, haltungen: [[60, 51, 6, 88, 27, 71, 30, 48, 82, 70, 82], [60, 51, 2, 71, 30, 70, 32, 48, 82, 70, 82], [61, 51, 10, 71, 30, 90, 27, 48, 82, 70, 82], [60, 51, 2, 71, 30, 70, 32, 48, 82, 70, 82]] },
  'Skater-Ausfallschritte': { dauer: 2.2, vorn: true, haltungen: [[43, 59, -4, 8, 28, 34, 46, -12, 54, 54, 18, 38, 82, 3, 27, 80, -16], [60, 51, -2, 0, 14, 46, 44, 2, 74, 44, 2, 52, 82, 0, 68, 82, 0], [77, 59, -4, -8, 28, 66, 54, 18, 86, 46, -12, 93, 80, -16, 82, 82, 3], [60, 51, -2, 0, 14, 46, 44, 2, 74, 44, 2, 52, 82, 0, 68, 82, 0]] },
  'Kniebeugen, links und rechts verlagern': { dauer: 3, vorn: true, haltungen: [[60, 54, -3, 0, 12, 57, 35, 17, 63, 35, 17, 41, 82, 0, 79, 82, 0], [50, 64, -11, 0, 34, 48, 46, 18, 54, 46, 18, 41, 82, 0, 79, 82, 0], [60, 54, -3, 0, 12, 57, 35, 17, 63, 35, 17, 41, 82, 0, 79, 82, 0], [70, 64, -11, 0, 34, 66, 46, 18, 72, 46, 18, 41, 82, 0, 79, 82, 0]] },
  'Gehen in der Hocke': { dauer: 3, haltungen: [[50, 65, 32, 74, 50, 73, 51, 62, 82, 42, 82], [56, 63, 32, 80, 48, 79, 49, 62, 82, 58, 75], [64, 65, 32, 88, 50, 87, 51, 62, 82, 76, 82], [56, 63, 32, 80, 48, 79, 49, 62, 82, 58, 75]] },
  'Enge Liegestütze': { fuss: 1, dauer: 2.2, haltungen: [STUETZ, STUETZ_TIEF] },
  'Arme vorn öffnen und schließen': { dauer: 1.3, vorn: true, gestreckt: true, haltungen: [[60, 48, 0, 0, 2, 28, 25, 0, 92, 25, 0, 54, 82, 0, 66, 82, 0], [60, 48, 0, 0, 2, 57, 26, 24, 63, 26, 24, 54, 82, 0, 66, 82, 0]] },
  'Arme seitlich heben und senken': { dauer: 1.1, vorn: true, gestreckt: true, haltungen: [[60, 48, 0, 0, 2, 31, 14, 2, 89, 14, 2, 54, 82, 0, 66, 82, 0], [60, 48, 0, 0, 2, 42, 44, 3, 78, 44, 3, 54, 82, 0, 66, 82, 0]] },
  'Bauchlage, Beine im Wechsel heben': { fuss: 2, dauer: 1.8, beugung: BAUCHLAGE, haltungen: [[54, 78, 84, 100, 79, 100, 79, 18, 64, 16, 80], [54, 78, 84, 100, 79, 100, 79, 16, 80, 18, 64]] },
  'Bauchlage, Arme nach vorn und hinten': { handbreite: 16, fuss: 2, dauer: 2.2, beugung: BAUCHLAGE, haltungen: [[54, 78, 76, 101, 69, 101, 69, 20, 78, 20, 78], [54, 78, 72, 56, 66, 56, 66, 16, 78, 16, 78]] },
  'Rückenlage, Hand zum anderen Fuß': { fuss: 1, dauer: 3, beugung: RUECKENLAGE, haltungen: [RUECKEN, [54, 78, 58, 97, 64, 53, 54, 40, 45, 16, 78], RUECKEN, [54, 78, 58, 53, 54, 97, 64, 16, 78, 40, 45]] },
  'Klappmesser mit angezogenen Knien': { fuss: 1, dauer: 2.4, beugung: RUECKENLAGE, haltungen: [[54, 78, 88, 100, 74, 100, 74, 16, 73, 16, 73], [54, 78, 32, 44, 62, 44, 62, 32, 70, 32, 70]] },
  'Bergsteiger': { fuss: 1, dauer: 1, haltungen: [[53, 62, 78, 76, 82, 76, 82, 15, 84, 60, 78], [53, 62, 78, 76, 82, 76, 82, 60, 78, 15, 84]] },
  'Stütz mit weit gestreckten Armen': { fuss: 1, dauer: 3, haltungen: [[48, 69, 80, 91, 80, 91, 80, 9, 82, 9, 82], [48, 71, 82, 91, 80, 91, 80, 9, 82, 9, 82]] },
  'Kniebeugen': { dauer: 2.6, haltungen: [[60, 48, 2, 84, 27, 84, 27, 60, 82, 60, 82], [47, 68, 36, 84, 46, 84, 46, 60, 82, 60, 82]] },
  'Liegestütze': { handbreite: 13, fuss: 1, dauer: 2.4, haltungen: [STUETZ, STUETZ_TIEF] },
  'Ausfallschritte im Wechsel': { dauer: 4, haltungen: [STAND, [60, 62, 0, 62, 61, 60, 61, 77, 82, 36, 80], STAND, [60, 62, 0, 62, 61, 60, 61, 36, 80, 77, 82]] },
  'Beckenheben': { dauer: 2.4, beugung: RUECKENLAGE, haltungen: [[54, 78, 90, 52, 81, 52, 81, 36, 82, 36, 82], [56, 65, 118, 52, 81, 52, 81, 36, 82, 36, 82]] },
  'Unterarmstütz': { fuss: 1, dauer: 3, haltungen: [[52, 70, 83, 88, 81, 88, 81, 13, 82, 13, 82], [52, 71, 84, 88, 81, 88, 81, 13, 82, 13, 82]] },
  'Hampelmänner': { dauer: 1.2, vorn: true, gestreckt: true, haltungen: [[60, 48, 0, 0, 2, 47, 46, 2, 73, 46, 2, 56, 82, 0, 64, 82, 0], [60, 46, 0, 0, 2, 28, 24, 2, 92, 24, 2, 49, 80, 0, 71, 80, 0], [60, 51, 0, 0, 2, 48, 2, 2, 72, 2, 2, 43, 82, 0, 77, 82, 0], [60, 46, 0, 0, 2, 28, 24, 2, 92, 24, 2, 49, 80, 0, 71, 80, 0]] },
  'Rückenstrecker in Bauchlage': { fuss: 2, dauer: 2.6, beugung: BAUCHLAGE, haltungen: [[54, 78, 88, 101, 79, 101, 79, 16, 80, 16, 80], [54, 78, 68, 98, 60, 98, 60, 16, 68, 16, 68]] },
  'Trizepsstütz am Stuhl': { dauer: 2.2, stuhl: true, haltungen: [[52, 58, 0, 45, 58, 45, 58, 78, 80, 78, 80], [53, 70, 0, 45, 58, 45, 58, 78, 80, 78, 80]] },
  'Kniehebelauf': { dauer: 0.9, haltungen: [[60, 48, 3, 72, 32, 52, 44, 60, 82, 68, 63], [60, 48, 3, 52, 44, 72, 32, 68, 63, 60, 82]] },
  'Fahrrad-Crunches': { fuss: 1, dauer: 1.6, beugung: RUECKENLAGE, haltungen: [[54, 78, 62, 86, 60, 86, 60, 36, 62, 20, 74], [54, 78, 62, 86, 60, 86, 60, 20, 74, 36, 62]] },
};

// ---------- Skelett ----------

const plus = (a, b, n = 1) => [a[0] + b[0] * n, a[1] + b[1] * n, a[2] + b[2] * n];
const mal = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const eins = (a) => { const l = Math.hypot(...a) || 1; return a.map((n) => n / l); };
const misch = (a, b, t) => a.map((n, i) => n + (b[i] - n) * t);

/** Gelenk und Ende von Arm oder Bein. pol gibt an, wohin sich Ellbogen oder Knie beugen. */
function glied(von, ziel, laenge, pol, gestreckt) {
  const weg = plus(ziel, von, -1); const u = eins(weg); const weit = gestreckt ? laenge * 1.99 : Math.min(Math.hypot(...weg), laenge * 1.99);
  const p = eins(plus(pol, u, -mal(pol, u)));
  return [plus(plus(von, u, weit / 2), p, Math.sqrt(laenge * laenge - weit * weit / 4)), plus(von, u, weit)];
}

/** Alle Körperteile als Kapseln [Anfang, Radius, Ende, Radius, Farbe]. x zeigt nach vorn, y nach oben, z zur Seite. */
function koerper(f, h, fuss) {
  let huefte; let rumpf; let vorn; let quer; let haende; let fuesse; let polArm; let polBein;
  const grad = Math.PI / 180;
  if (f.vorn) {
    const p = (i) => [h[i + 2], BODEN - h[i + 1], 60 - h[i]];
    huefte = [h[2], BODEN - h[1], 60 - h[0]];
    rumpf = eins([Math.sin(h[4] * grad), Math.cos(h[4] * grad), -Math.sin(h[3] * grad)]);
    quer = eins([0, rumpf[2] * -1, 1]); vorn = kreuz(rumpf, quer);
    haende = [p(5), p(8)]; fuesse = [p(11), p(14)];
    polArm = [[-0.3, -1, 0.7], [-0.3, -1, -0.7]]; polBein = [[1, 0.1, 0.55], [1, 0.1, -0.55]];
  } else {
    const b = f.beugung || SEITE; const w = h[2] * grad; const hb = f.handbreite || SCHULTER;
    const p = (i, z) => [h[i] - 60, BODEN - h[i + 1], z];
    huefte = [h[0] - 60, BODEN - h[1], 0]; rumpf = [Math.sin(w), Math.cos(w), 0];
    const bauch = b === RUECKENLAGE ? -1 : 1; vorn = [Math.cos(w) * bauch, -Math.sin(w) * bauch, 0]; quer = [0, 0, 1];
    haende = [p(3, hb), p(5, -hb)]; fuesse = [p(7, HUEFTE), p(9, -HUEFTE)];
    // Senkrecht zur Linie zwischen Anfang und Ende, in der Ebene von der Seite
    const seitlich = (von, ziel, r, z) => { const d = eins(plus(ziel, von, -1)); return [d[1] * r, -d[0] * r, z]; };
    polArm = haende.map((x, i) => seitlich(plus(huefte, rumpf, RUMPF), x, b[i], i ? -0.35 : 0.35));
    polBein = fuesse.map((x, i) => seitlich(huefte, x, b[i + 2], i ? -0.12 : 0.12));
  }
  const brust = plus(huefte, rumpf, RUMPF); const kopfRichtung = eins(plus(misch(rumpf, [0, 1, 0], 0.15), vorn, 0.1));
  const kopf = plus(brust, kopfRichtung, 11.5);
  const teile = [
    [plus(huefte, quer, 2.6), 5, plus(huefte, quer, -2.6), 5, 1],
    [plus(huefte, rumpf, 4), 5.2, plus(huefte, rumpf, 15), 6, 2],
    [plus(plus(brust, rumpf, -5), quer, 3.6), 5.4, plus(plus(brust, rumpf, -5), quer, -3.6), 5.4, 2],
    [plus(brust, rumpf, -1), 2.8, plus(brust, kopfRichtung, 6), 2.5, 0],
    [plus(kopf, kopfRichtung, -1.6), 4.3, plus(kopf, kopfRichtung, 1.4), 4.9, 3],
  ];
  [1, -1].forEach((s, i) => {
    const schulter = plus(brust, quer, SCHULTER * s); const [ellbogen, hand] = glied(schulter, haende[i], ARM, polArm[i], f.gestreckt);
    const unterarm = eins(plus(hand, ellbogen, -1));
    teile.push([schulter, 3.3, ellbogen, 2.5, 0], [ellbogen, 2.5, hand, 1.7, 0], [hand, 1.9, plus(hand, unterarm, 2.4), 1.6, 0]);
    const gelenk = plus(huefte, quer, HUEFTE * s); const [knie, ferse] = glied(gelenk, fuesse[i], BEIN, polBein[i], false);
    const schiene = eins(plus(ferse, knie, -1)); const mitte = misch(gelenk, knie, 0.62);
    // Vorderseite des Unterschenkels, damit der Fuß in die richtige Richtung zeigt
    const spitze = eins(plus(vorn, schiene, -mal(vorn, schiene))); const flach = eins([1, 0, f.vorn ? 0.35 * s : 0.1 * s]);
    const zehen = fuss <= 1 ? eins(misch(flach, spitze, fuss)) : eins(plus(spitze, schiene, 2.5));
    teile.push([gelenk, 4.8, mitte, 4.1, 1], [mitte, 3.9, knie, 3.1, 0], [knie, 3.1, ferse, 2, 0], [plus(ferse, zehen, -1), 2.2, plus(ferse, zehen, 6), 1.8, 4]);
  });
  return { teile, kopf, blick: eins(plus(vorn, kopfRichtung, -0.75)) };
}

/** Haltung zum Zeitpunkt t in Sekunden. Jede Bewegung beginnt und endet sanft. */
function haltung(f, t) {
  const n = f.haltungen.length; const x = (t / f.dauer) % 1 * n; const i = Math.floor(x); const j = (i + 1) % n;
  const w = (1 - Math.cos(Math.PI * (x - i))) / 2; const fuss = (k) => Array.isArray(f.fuss) ? f.fuss[k] : f.fuss || 0;
  return koerper(f, misch(f.haltungen[i], f.haltungen[j], w), fuss(i) + (fuss(j) - fuss(i)) * w);
}

// ---------- Zeichnen ----------

const TEILE = 19;
const ECKEN = 'attribute vec2 p; varying vec2 v; void main() { v = p; gl_Position = vec4(p, 0., 1.); }';
// Der Körper ist eine Abstandsfunktion aus weich verbundenen Kapseln. Jeder Bildpunkt tastet sich an die Oberfläche heran.
const PUNKTE = `precision highp float;
varying vec2 v; uniform vec4 A[${TEILE}]; uniform vec4 B[${TEILE}]; uniform float F[${TEILE}];
uniform vec3 rechts, hoch, tief, kopf, blick; uniform vec2 masse; uniform float stuhl, pixel; uniform vec4 kugel;
float kapsel(vec3 p, vec4 a, vec4 b) { vec3 q = p - a.xyz, d = b.xyz - a.xyz; float h = clamp(dot(q, d) / dot(d, d), 0., 1.); return length(q - d * h) - mix(a.w, b.w, h); }
float kasten(vec3 p, vec3 b) { vec3 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - .5; }
float sitz(vec3 p) { vec3 q = p - vec3(-25., 23., 0.); vec3 b = vec3(abs(q.x) - 7., q.y + 11.5, abs(q.z) - 9.5); return min(kasten(q, vec3(8., .8, 10.5)), kasten(b, vec3(.5, 11., .5))); }
float feld(vec3 p) {
  float d = 1e3;
  for (int i = 0; i < ${TEILE}; i++) { float e = kapsel(p, A[i], B[i]); float h = max(1.5 - abs(d - e), 0.); d = min(d, e) - h * h / 6.; }
  if (stuhl > .5) d = min(d, sitz(p));
  return d;
}
float schatten(vec3 p, vec3 l) { float s = 1., t = 1.5; for (int i = 0; i < 14; i++) { float d = feld(p + l * t); s = min(s, 7. * d / t); t += clamp(d, 1.5, 7.); if (s < .02 || t > 75.) break; } return clamp(s, 0., 1.); }
void main() {
  vec3 o = vec3(0., 41., 0.) + rechts * v.x * masse.x + hoch * v.y * masse.y - tief * 90.;
  vec3 l = normalize(rechts * -.45 + vec3(0., 1., 0.) - tief * .55);
  float t = 20., d = 0., nah = 1e3; bool da = false;
  // Strahlen, die weit am Körper vorbeigehen, sparen sich die Suche
  vec3 w = kugel.xyz - o; float mitte = dot(w, tief); float quer = length(w - tief * mitte);
  if (quer < kugel.w || stuhl > .5) for (int i = 0; i < 56; i++) { if (i == 0 && stuhl < .5) t = max(t, mitte - sqrt(kugel.w * kugel.w - quer * quer)); d = feld(o + tief * t); nah = min(nah, d); if (d < .06) { da = true; break; } t += d * .95; if (t > 165.) break; }
  float boden = -o.y / tief.y; vec4 farbe = vec4(0.);
  vec3 b = o + tief * boden; vec2 m = abs(b.xz) - vec2(45., 17.); float rand = length(max(m, 0.)) + min(max(m.x, m.y), 0.) - 3.;
  float matte = clamp(.5 - rand / pixel, 0., 1.);
  if (matte > 0.) farbe = vec4(vec3(.27, .31, .38) * mix(.45, 1., schatten(b, l)), 1.) * matte;
  float deckung = da ? 1. : clamp(1. - nah / pixel, 0., 1.);
  if ((da && (t < boden || matte <= 0.))) {
    vec3 p = o + tief * t; vec2 e = vec2(.08, 0.);
    vec3 n = normalize(vec3(feld(p + e.xyy) - feld(p - e.xyy), feld(p + e.yxy) - feld(p - e.yxy), feld(p + e.yyx) - feld(p - e.yyx)));
    float best = 1e3, f = 0.; for (int i = 0; i < ${TEILE}; i++) { float k = kapsel(p, A[i], B[i]); if (k < best) { best = k; f = F[i]; } }
    vec3 c = vec3(.87, .66, .52);
    if (f > .5) c = vec3(.13, .15, .19);
    if (f > 1.5) c = vec3(.93, .94, .96);
    if (f > 2.5) c = dot(p - kopf, blick) < 1.1 ? vec3(.2, .14, .11) : vec3(.87, .66, .52);
    if (f > 3.5) c = vec3(.82, .25, .2);
    if (stuhl > .5 && sitz(p) < best) c = vec3(.55, .42, .3);
    float hell = max(dot(n, l), 0.) * mix(.35, 1., schatten(p + n * .6, l));
    float himmel = .5 + .5 * n.y; float kante = pow(1. - max(dot(n, -tief), 0.), 3.);
    c = c * (.3 + .18 * himmel + .72 * hell) + kante * .1;
    farbe = vec4(pow(c, vec3(.9)), 1.);
  } else if (!da && deckung > 0.) farbe = mix(farbe, vec4(.3, .25, .22, 1.), deckung * .6);
  gl_FragColor = farbe;
}`;

let gl; // null, wenn das Gerät kein WebGL kann
let orte;
function bereit() {
  if (gl !== undefined) return gl;
  const c = document.createElement('canvas'); gl = c.getContext('webgl', { alpha: true, antialias: false, preserveDrawingBuffer: true }) || null;
  if (!gl) return null;
  const prog = gl.createProgram();
  for (const [art, text] of [[gl.VERTEX_SHADER, ECKEN], [gl.FRAGMENT_SHADER, PUNKTE]]) { const s = gl.createShader(art); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(prog, s); }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(prog)); gl = null; return null; }
  gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(prog, 'p'), 2, gl.FLOAT, false, 0, 0);
  orte = Object.fromEntries(['A', 'B', 'F', 'rechts', 'hoch', 'tief', 'kopf', 'blick', 'masse', 'stuhl', 'pixel', 'kugel'].map((n) => [n, gl.getUniformLocation(prog, n)]));
  // Nach längerer Zeit im Hintergrund kann das Handy den Grafikspeicher leeren. Dann beim nächsten Bild neu anfangen.
  c.addEventListener('webglcontextlost', () => { gl = undefined; });
  return gl;
}

function zeichne(ziel, f, t) {
  const b = ziel.width; const h = ziel.height; const g = gl.canvas;
  if (g.width !== b || g.height !== h) { g.width = b; g.height = h; gl.viewport(0, 0, b, h); }
  const { teile, kopf, blick } = haltung(f, t);
  const dreh = (f.vorn ? 62 : 28) * Math.PI / 180; const kipp = 13 * Math.PI / 180;
  const rechts = [Math.cos(dreh), 0, -Math.sin(dreh)]; const tief = [-Math.sin(dreh) * Math.cos(kipp), -Math.sin(kipp), -Math.cos(dreh) * Math.cos(kipp)];
  const hoehe = 52;
  gl.uniform4fv(orte.A, teile.flatMap((x) => [...x[0], x[1]])); gl.uniform4fv(orte.B, teile.flatMap((x) => [...x[2], x[3]])); gl.uniform1fv(orte.F, teile.map((x) => x[4]));
  gl.uniform3fv(orte.rechts, rechts); gl.uniform3fv(orte.tief, tief); gl.uniform3fv(orte.hoch, kreuz(rechts, tief)); gl.uniform3fv(orte.kopf, kopf); gl.uniform3fv(orte.blick, blick);
  const punkte = teile.flatMap((x) => [x[0], x[2]]); const m = [0, 1, 2].map((i) => (Math.min(...punkte.map((p) => p[i])) + Math.max(...punkte.map((p) => p[i]))) / 2);
  gl.uniform4f(orte.kugel, ...m, Math.max(...punkte.map((p) => Math.hypot(...plus(p, m, -1)))) + 7);
  gl.uniform2f(orte.masse, hoehe * b / h, hoehe); gl.uniform1f(orte.stuhl, f.stuhl ? 1 : 0); gl.uniform1f(orte.pixel, hoehe * 2 / h);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  const k = ziel.getContext('2d'); k.clearRect(0, 0, b, h); k.drawImage(g, 0, 0);
}

export const hatFigur = (name) => Object.hasOwn(FIGUREN, name);

/** Platz für die Figur als HTML. Gezeichnet wird, sobald figurenStarten() läuft. */
export const figur = (name) => hatFigur(name) ? `<canvas class="figur" data-figur="${name}" aria-hidden="true"></canvas>` : '';

let laeuft = false; let zuletzt = 0;
/** Bewegt alle sichtbaren Figuren auf der Seite und hört auf, wenn keine mehr da ist. */
export function figurenStarten(bewegt = true) {
  if (laeuft || !document.querySelector('canvas[data-figur]')) return;
  if (!bereit()) { document.querySelectorAll('canvas[data-figur]').forEach((c) => c.remove()); return; }
  laeuft = true; zuletzt = 0; requestAnimationFrame(bild);
  function bild(jetzt) {
    const alle = document.querySelectorAll('canvas[data-figur]');
    if (!alle.length || !bereit()) { laeuft = false; return; }
    requestAnimationFrame(bild);
    // Etwa 30 Bilder pro Sekunde reichen und schonen den Akku
    if (jetzt - zuletzt < 30) return;
    const s = zuletzt ? Math.min(0.1, (jetzt - zuletzt) / 1000) : 0; zuletzt = jetzt;
    for (const c of alle) {
      const r = c.getBoundingClientRect(); if (!r.width || r.bottom < 0 || r.top > innerHeight) continue;
      const name = c.dataset.figur; const f = FIGUREN[name]; const neu = c.gezeigt !== name;
      if (neu) { c.gezeigt = name; c.zeit = bewegt ? 0 : f.dauer / f.haltungen.length; }
      if (!neu && (!bewegt || c.dataset.halt)) continue;
      const d = Math.min(1.75, devicePixelRatio || 1); const b = Math.round(r.width * d); const h = Math.round(r.height * d);
      if (c.width !== b || c.height !== h) { c.width = b; c.height = h; }
      c.zeit += s; zeichne(c, f, c.zeit);
    }
  }
}

/** Ein einzelnes Bild zu einem festen Zeitpunkt, zum Prüfen der Haltungen. */
export const figurBild = (c, name, anteil) => bereit() && zeichne(c, FIGUREN[name], FIGUREN[name].dauer * anteil);
