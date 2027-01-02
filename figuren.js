// Strichmännchen, die eine Übung vormachen. Nur gezeichnete Linien, keine Bilder oder Videos.
//
// Eine Haltung ist [Hüfte x, y, Neigung des Oberkörpers in Grad, Hand 1 x, y, Hand 2 x, y, Fuß 1 x, y, Fuß 2 x, y].
// Ellbogen und Knie ergeben sich daraus. Der Boden liegt bei y = 82.

const RUMPF = 24; const ARM = 12; const BEIN = 17.1;
// Auf welche Seite sich Arm 1, Arm 2, Bein 1 und Bein 2 beugen. 0 heißt gestreckt, auch wenn sie von vorn kürzer aussehen.
const SEITE = [1, 1, -1, -1]; const VORN = [1, -1, 1, -1]; const VORN_ARME_GESTRECKT = [0, 0, 1, -1]; const RUECKENLAGE = [-1, -1, 1, 1]; const BAUCHLAGE = [-1, -1, -1, -1];

const STAND = [60, 48, 0, 63, 47, 61, 47, 60, 82, 60, 82];
const STUETZ = [53, 65, 75, 76, 82, 76, 82, 16, 82, 16, 82];
const STUETZ_TIEF = [53, 74, 86, 76, 82, 76, 82, 16, 82, 16, 82];
const HOCKE = [52, 66, 55, 73, 80, 73, 80, 54, 82, 54, 82];
const RUECKEN = [54, 78, 90, 100, 77, 100, 77, 16, 79, 16, 79];
const STUHL = 'M26 59H46M29 59V82M43 59V82';

// dauer: Sekunden für einen ganzen Durchlauf
const FIGUREN = {
  'Locker laufen, Arme öffnen und schließen': { dauer: 1.6, beugung: VORN_ARME_GESTRECKT, haltungen: [[60, 48, 0, 36, 26, 84, 26, 56, 82, 64, 74], [60, 47, 0, 58, 33, 62, 33, 56, 74, 64, 82]] },
  'Burpees': { dauer: 4, beugung: SEITE, haltungen: [STAND, HOCKE, STUETZ, STUETZ_TIEF, STUETZ, HOCKE, [60, 42, 0, 64, -3, 61, -3, 60, 76, 60, 76]] },
  'Schattenboxen': { dauer: 1.2, beugung: SEITE, haltungen: [[60, 51, 6, 88, 27, 71, 30, 48, 82, 70, 82], [60, 51, 2, 71, 30, 70, 32, 48, 82, 70, 82], [61, 51, 10, 71, 30, 90, 27, 48, 82, 70, 82], [60, 51, 2, 71, 30, 70, 32, 48, 82, 70, 82]] },
  'Skater-Ausfallschritte': { dauer: 2, beugung: VORN, haltungen: [[42, 58, 14, 30, 46, 62, 50, 40, 82, 22, 80], [60, 50, 0, 46, 44, 74, 44, 52, 82, 68, 82], [78, 58, -14, 58, 50, 90, 46, 98, 80, 80, 82], [60, 50, 0, 46, 44, 74, 44, 52, 82, 68, 82]] },
  'Kniebeugen, links und rechts verlagern': { dauer: 2.8, beugung: VORN, haltungen: [[60, 53, 0, 57, 36, 63, 36, 42, 82, 78, 82], [50, 63, 0, 47, 46, 53, 46, 42, 82, 78, 82], [60, 53, 0, 57, 36, 63, 36, 42, 82, 78, 82], [70, 63, 0, 67, 46, 73, 46, 42, 82, 78, 82]] },
  'Gehen in der Hocke': { dauer: 3, beugung: SEITE, haltungen: [[50, 65, 32, 74, 50, 73, 51, 62, 82, 42, 82], [56, 63, 32, 80, 48, 79, 49, 62, 82, 58, 75], [64, 65, 32, 88, 50, 87, 51, 62, 82, 76, 82], [56, 63, 32, 80, 48, 79, 49, 62, 82, 58, 75]] },
  'Enge Liegestütze': { dauer: 2.2, beugung: SEITE, haltungen: [STUETZ, STUETZ_TIEF] },
  'Arme vorn öffnen und schließen': { dauer: 1.2, beugung: VORN_ARME_GESTRECKT, haltungen: [[60, 48, 0, 36, 25, 84, 25, 56, 82, 64, 82], [60, 48, 0, 58, 33, 62, 33, 56, 82, 64, 82]] },
  'Arme seitlich heben und senken': { dauer: 1, beugung: VORN_ARME_GESTRECKT, haltungen: [[60, 48, 0, 38, 15, 82, 15, 56, 82, 64, 82], [60, 48, 0, 44, 42, 76, 42, 56, 82, 64, 82]] },
  'Bauchlage, Beine im Wechsel heben': { dauer: 1.8, beugung: BAUCHLAGE, haltungen: [[54, 78, 84, 100, 79, 100, 79, 18, 64, 16, 80], [54, 78, 84, 100, 79, 100, 79, 16, 80, 18, 64]] },
  'Bauchlage, Arme nach vorn und hinten': { dauer: 2.2, beugung: BAUCHLAGE, haltungen: [[54, 78, 76, 101, 69, 101, 69, 20, 78, 20, 78], [54, 78, 72, 56, 66, 56, 66, 16, 78, 16, 78]] },
  'Rückenlage, Hand zum anderen Fuß': { dauer: 3, beugung: RUECKENLAGE, haltungen: [RUECKEN, [54, 78, 58, 97, 64, 53, 54, 40, 45, 16, 78], RUECKEN, [54, 78, 58, 53, 54, 97, 64, 16, 78, 40, 45]] },
  'Klappmesser mit angezogenen Knien': { dauer: 2.4, beugung: RUECKENLAGE, haltungen: [[54, 78, 88, 100, 74, 100, 74, 16, 73, 16, 73], [54, 78, 32, 44, 62, 44, 62, 32, 70, 32, 70]] },
  'Bergsteiger': { dauer: 1, beugung: SEITE, haltungen: [[53, 62, 78, 76, 82, 76, 82, 15, 84, 60, 78], [53, 62, 78, 76, 82, 76, 82, 60, 78, 15, 84]] },
  'Stütz mit weit gestreckten Armen': { dauer: 3, beugung: SEITE, haltungen: [[48, 69, 80, 91, 80, 91, 80, 9, 82, 9, 82], [48, 71, 82, 91, 80, 91, 80, 9, 82, 9, 82]] },
  'Kniebeugen': { dauer: 2.6, beugung: SEITE, haltungen: [[60, 48, 2, 84, 27, 84, 27, 60, 82, 60, 82], [47, 68, 36, 84, 46, 84, 46, 60, 82, 60, 82]] },
  'Liegestütze': { dauer: 2.4, beugung: SEITE, haltungen: [STUETZ, STUETZ_TIEF] },
  'Ausfallschritte im Wechsel': { dauer: 4, beugung: SEITE, haltungen: [STAND, [60, 62, 0, 62, 61, 60, 61, 77, 82, 36, 80], STAND, [60, 62, 0, 62, 61, 60, 61, 36, 80, 77, 82]] },
  'Beckenheben': { dauer: 2.4, beugung: RUECKENLAGE, haltungen: [[54, 78, 90, 52, 81, 52, 81, 36, 82, 36, 82], [56, 65, 118, 52, 81, 52, 81, 36, 82, 36, 82]] },
  'Unterarmstütz': { dauer: 3, beugung: SEITE, haltungen: [[52, 70, 83, 88, 81, 88, 81, 13, 82, 13, 82], [52, 71, 84, 88, 81, 88, 81, 13, 82, 13, 82]] },
  'Hampelmänner': { dauer: 1.2, beugung: VORN_ARME_GESTRECKT, haltungen: [[60, 48, 0, 47, 44, 73, 44, 57, 82, 63, 82], [60, 47, 0, 37, 24, 83, 24, 50, 80, 70, 80], [60, 51, 0, 50, 6, 70, 6, 44, 82, 76, 82], [60, 47, 0, 37, 24, 83, 24, 50, 80, 70, 80]] },
  'Rückenstrecker in Bauchlage': { dauer: 2.6, beugung: BAUCHLAGE, haltungen: [[54, 78, 88, 101, 79, 101, 79, 16, 80, 16, 80], [54, 78, 68, 98, 60, 98, 60, 16, 68, 16, 68]] },
  'Trizepsstütz am Stuhl': { dauer: 2.2, beugung: SEITE, geraet: STUHL, haltungen: [[52, 58, 0, 45, 58, 45, 58, 78, 80, 78, 80], [53, 70, 0, 45, 58, 45, 58, 78, 80, 78, 80]] },
  'Kniehebelauf': { dauer: 0.9, beugung: SEITE, haltungen: [[60, 48, 3, 72, 32, 52, 44, 60, 82, 68, 63], [60, 48, 3, 52, 44, 72, 32, 68, 63, 60, 82]] },
  'Fahrrad-Crunches': { dauer: 1.6, beugung: RUECKENLAGE, haltungen: [[54, 78, 62, 86, 60, 86, 60, 36, 62, 20, 74], [54, 78, 62, 86, 60, 86, 60, 20, 74, 36, 62]] },
};

const rund = (n) => Math.round(n * 10) / 10;

/** Ellbogen oder Knie zwischen zwei Punkten. Zu weite Ziele werden auf die Länge von Arm oder Bein gekürzt. */
function glied(x, y, zx, zy, laenge, richtung) {
  const d = Math.hypot(zx - x, zy - y) || 0.01; const weit = Math.min(d, laenge * 2);
  const ux = (zx - x) / d; const uy = (zy - y) / d; const ab = Math.sqrt(laenge * laenge - weit * weit / 4) * richtung;
  return [x, y, x + ux * weit / 2 - uy * ab, y + uy * weit / 2 + ux * ab, x + ux * weit, y + uy * weit].map(rund).join(' ');
}

function zeichnung([hx, hy, neigung, ...z], beugung) {
  const w = neigung * Math.PI / 180; const sx = hx + RUMPF * Math.sin(w); const sy = hy - RUMPF * Math.cos(w);
  return {
    kopf: [rund(hx + (RUMPF + 9) * Math.sin(w)), rund(hy - (RUMPF + 9) * Math.cos(w))],
    linien: [
      glied(sx, sy, z[2], z[3], ARM, beugung[1]), glied(hx, hy, z[6], z[7], BEIN, beugung[3]),
      [hx, hy, sx, sy].map(rund).join(' '),
      glied(sx, sy, z[0], z[1], ARM, beugung[0]), glied(hx, hy, z[4], z[5], BEIN, beugung[2]),
    ],
  };
}

/** Zwischenschritte, damit Arme und Beine unterwegs gleich lang bleiben. Jede Bewegung beginnt und endet sanft. */
function bilder({ haltungen, beugung }) {
  const erg = []; const schritte = 6;
  haltungen.forEach((a, i) => {
    const b = haltungen[(i + 1) % haltungen.length];
    for (let k = 0; k < schritte; k++) { const t = (1 - Math.cos(Math.PI * k / schritte)) / 2; erg.push(zeichnung(a.map((n, j) => n + (b[j] - n) * t), beugung)); }
  });
  return [...erg, erg[0]];
}

export const hatFigur = (name) => Object.hasOwn(FIGUREN, name);

/** SVG als Text. Ohne bewegt steht das Männchen in der zweiten Haltung still. */
export function figur(name, bewegt = true) {
  if (!hatFigur(name)) return '';
  const f = FIGUREN[name]; const b = bilder(f); const still = b[6];
  const lauf = (attribut, werte) => bewegt ? `<animate attributeName="${attribut}" values="${werte.join(';')}" dur="${f.dauer}s" repeatCount="indefinite"/>` : '';
  const vonVorn = f.beugung[2] > 0 && f.beugung[3] < 0;
  const linie = (i) => `<polyline${i < 2 && !vonVorn ? ' class="hinten"' : ''} points="${still.linien[i]}">${lauf('points', b.map((x) => x.linien[i]))}</polyline>`;
  return `<svg class="figur" viewBox="6 -6 108 92" aria-hidden="true"><path class="boden" d="M10 84H110"/>${f.geraet ? `<path class="boden" d="${f.geraet}"/>` : ''}${[0, 1, 2, 3, 4].map(linie).join('')}<circle cx="${still.kopf[0]}" cy="${still.kopf[1]}" r="6">${lauf('cx', b.map((x) => x.kopf[0]))}${lauf('cy', b.map((x) => x.kopf[1]))}</circle></svg>`;
}
