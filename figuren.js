// Eine 3D-Figur, die Übungen vormacht. Sie wird auf dem Gerät berechnet, es gibt keine Bilder, Videos oder fremden Bibliotheken.
//
// Achsen: x nach vorn, y nach oben, z zur Seite. Der Boden liegt bei y = 0, die Figur ist etwa 88 groß.
// Seite 1 (Arm, Bein) liegt bei +z, Seite 2 bei -z. Jede Übung ist eine Funktion der Zeit: 0 ist der Anfang, 1 das Ende eines Durchlaufs.

const OBERARM = 15; const UNTERARM = 13; const SCHENKEL = 21; const SCHIENE = 20.5; const SCHULTER = 9.2; const HUEFTE = 4.7;
const FERSE = 4.1; // Höhe des Knöchels, wenn der Fuß flach steht
const HAND = 2.2; // Höhe des Handgelenks, wenn die Hand am Boden liegt
const GRAD = Math.PI / 180;

// ---------- Rechnen ----------

const plus = (a, b, n = 1) => [a[0] + b[0] * n, a[1] + b[1] * n, a[2] + b[2] * n];
const mal = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const eins = (a) => { const l = Math.hypot(...a) || 1; return a.map((n) => n / l); };
const misch = (a, b, t) => typeof a === 'number' ? a + (b - a) * t : a.map((n, i) => n + (b[i] - n) * t);
const weich = (t) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
const welle = (p) => (1 - Math.cos(2 * Math.PI * p)) / 2; // 0, dann 1 in der Mitte, dann wieder 0
const rest = (p) => ((p % 1) + 1) % 1;

/** Verlauf durch Stützpunkte [[Zeit, Wert], ...], am Ende wieder wie am Anfang. Schwingt nicht über und steht still, wo sich nichts ändert. */
function weg(p, punkte) {
  const n = punkte.length; const t = rest(p);
  const zeit = (i) => punkte[((i % n) + n) % n][0] + Math.floor(i / n); const wert = (i, k) => { const w = punkte[((i % n) + n) % n][1]; return typeof w === 'number' ? w : w[k]; };
  let i = n - 1; while (i >= 0 && punkte[i][0] > t) i--;
  const spanne = zeit(i + 1) - zeit(i); const x = (t - zeit(i)) / spanne;
  const steigung = (j, k) => {
    const a = (wert(j, k) - wert(j - 1, k)) / (zeit(j) - zeit(j - 1)); const b = (wert(j + 1, k) - wert(j, k)) / (zeit(j + 1) - zeit(j));
    return a * b <= 0 ? 0 : 2 * a * b / (a + b);
  };
  const eine = (k) => {
    const a = wert(i, k); const b = wert(i + 1, k); const x2 = x * x; const x3 = x2 * x;
    return a * (2 * x3 - 3 * x2 + 1) + b * (3 * x2 - 2 * x3) + steigung(i, k) * spanne * (x3 - 2 * x2 + x) + steigung(i + 1, k) * spanne * (x3 - x2);
  };
  return typeof punkte[0][1] === 'number' ? eine(0) : punkte[0][1].map((_, k) => eine(k));
}

// ---------- Bewegungen ----------
//
// Eine Haltung enthält:
//   h Hüfte [x, y, z], v Neigung nach vorn in Grad (90 Bauchlage, -90 Rückenlage), b Krümmung des Rückens, s Neigung zur Seite, d Drehung der Schultern, g Drehung der Hüfte
//   a1, a2 Arme: entweder Winkel { vor, seit, beuge, innen } im Schultergelenk und Ellbogen oder { hand: [x, y, z], pol } für eine feste Stelle im Raum
//   f1, f2 Knöchel [x, y, z], fuss 0 flach, 1 auf den Zehen, 2 gestreckt. Ohne Angabe rollt der Fuß beim Anheben ab.

const spiegel = ([x, y, z]) => [x, y, -z];
const beide = (arm) => ({ a1: arm, a2: arm.hand ? { ...arm, hand: spiegel(arm.hand) } : arm });
const AM_BODEN = { flach: 1 }; const SENKRECHT_HOCH = [0, 1, 0]; const SENKRECHT_TIEF = [0, -1, 0];
/** Knöchel, wenn der Ballen bei x fest aufsteht und die Ferse um w Grad angehoben ist. */
const aufBallen = (x, z, w, stufe = 0) => [x - 5.2 * Math.cos(w * GRAD) + 1.9 * Math.sin(w * GRAD), stufe + 2.2 + 5.2 * Math.sin(w * GRAD) + 1.9 * Math.cos(w * GRAD), z];

/** Laufen auf der Stelle. ziel ist die Stelle, zu der das Schwungbein den Knöchel hebt. */
function lauf(p, ziel = [-8, 15], feder = 1.3) {
  const bein = (q, z) => { const t = rest(q); const s = t < 0.52 ? 0 : Math.sin(Math.PI * (t - 0.52) / 0.48) ** 1.4; return [ziel[0] * s, FERSE + (ziel[1] - FERSE) * s, z]; };
  return { h: [0, 43.6 + feder * Math.cos(4 * Math.PI * (p + 0.02)), 0], v: 4, f1: bein(p, 4.6), f2: bein(p + 0.5, -4.6), d: 7 * Math.sin(2 * Math.PI * p) };
}
/** Arme schwingen gegengleich zu den Beinen. */
const schwung = (p, weite = 28, beuge = 92) => { const arm = (q) => ({ vor: 2 + weite * Math.sin(2 * Math.PI * q), seit: 9, beuge, innen: 14 }); return { a1: arm(p + 0.02), a2: arm(p + 0.52) }; };

const KNIE_HOCH = [17, 25]; const FERSEN = [-17, 34];
const armkreis = (p) => { const t = rest(p); return t < 0.5 ? { vor: 4, seit: 176 - 166 * weich(t * 2), beuge: 5, innen: 0 } : { vor: 4 + 172 * weich(t * 2 - 1), seit: 10 - 14 * Math.sin(Math.PI * (t * 2 - 1)), beuge: 5 + 12 * Math.sin(Math.PI * (t * 2 - 1)), innen: 0 }; };
const armOeffnen = (p) => ({ vor: 88, seit: -14 + 112 * welle(p), beuge: 14 - 8 * welle(p), innen: 20 });
const armSeitlich = (p) => ({ vor: 4, seit: 14 + 100 * welle(p), beuge: 7, innen: 0 });

const AUFWAERMEN = [
  ['Locker laufen', 0.72, (p) => ({ ...lauf(p), ...schwung(p) })],
  ['Arme kreisen', 1.44, (p) => ({ ...lauf(p * 2, [-6, 11], 0.9), d: 0, ...beide(armkreis(p)) })],
  ['Arme vorn öffnen und schließen', 1.44, (p) => ({ ...lauf(p * 2, [-6, 11], 0.9), d: 0, ...beide(armOeffnen(p)) })],
  ['Unterarme nach außen drehen', 1.44, (p) => ({ ...lauf(p * 2, [-6, 11], 0.9), d: 0, ...beide({ vor: 4, seit: 9, beuge: 92, innen: 42 - 104 * welle(p) }) })],
  ['Fersen zum Po', 0.76, (p) => ({ ...lauf(p, FERSEN), v: 7, ...schwung(p, 20) })],
  ['Knie hoch', 0.8, (p) => ({ ...lauf(p, KNIE_HOCH), v: -1, ...schwung(p + 0.5, 32) })],
];

// Liegestütz: Schultern, Hüfte und Knöchel bilden eine Linie
const OBEN = { h: [-5.5, 21.5, 0], v: 70.5 }; const UNTEN = { h: [-4.2, 10.2, 0], v: 86 }; const ZEHEN = [-44.3, 7.4, 5]; const ZEHEN_UNTEN = [-45.4, 7.6, 5];
const liegestuetz = (p, x, breit, arm) => { const t = welle(p); return { h: misch(OBEN.h, UNTEN.h, t), v: misch(OBEN.v, UNTEN.v, t), ...beide({ hand: [x, HAND, breit], ...arm, ...AM_BODEN }), f1: misch(ZEHEN, ZEHEN_UNTEN, t), f2: spiegel(misch(ZEHEN, ZEHEN_UNTEN, t)), fusswinkel: 90 - 13 * t }; };

function burpee(p) {
  const hand = weg(p, [[0, [15, HAND, 10]], [0.6, [15, HAND, 10]], [0.64, [16, 6, 10]], [0.72, [20, 58, 10]], [0.79, [6, 101, 9]], [0.84, [8, 98, 10]], [0.91, [18, 55, 11]], [0.97, [16, 10, 10]]]);
  const fuss = weg(p, [[0, [0, FERSE, 6]], [0.02, [-1, FERSE, 6]], [0.07, [-22, 11, 6]], [0.12, ZEHEN], [0.17, ZEHEN], [0.28, ZEHEN_UNTEN], [0.32, ZEHEN_UNTEN], [0.43, ZEHEN], [0.46, ZEHEN], [0.52, [-20, 12, 6]], [0.58, [0, FERSE, 6]], [0.73, [0, FERSE, 6]], [0.79, [-1, 12, 6]], [0.85, [0, FERSE, 6]]]);
  return {
    h: weg(p, [[0, [-9, 20, 0]], [0.07, [-6, 31, 0]], [0.13, OBEN.h], [0.17, OBEN.h], [0.28, UNTEN.h], [0.32, UNTEN.h], [0.43, OBEN.h], [0.46, OBEN.h], [0.52, [-6, 31, 0]], [0.58, [-9, 20, 0]], [0.62, [-9, 20, 0]], [0.73, [0, 45, 0]], [0.79, [0, 52.5, 0]], [0.85, [-1, 44, 0]], [0.92, [-8, 31, 0]]]),
    v: weg(p, [[0, 66], [0.07, 95], [0.13, 71], [0.17, 71], [0.28, 86], [0.32, 86], [0.43, 71], [0.46, 71], [0.52, 95], [0.58, 66], [0.62, 64], [0.73, 5], [0.79, 0], [0.85, 7], [0.92, 42]]),
    b: weg(p, [[0, 16], [0.13, 0], [0.46, 0], [0.58, 16], [0.73, 0], [0.85, 2]]),
    ...beide({ hand, pol: [-0.3, -1, 0.5], flach: weg(p, [[0, 1], [0.6, 1], [0.66, 0], [0.92, 0]]) }),
    f1: fuss, f2: spiegel(fuss), fuss: weg(p, [[0, 0], [0.03, 0], [0.1, 1], [0.48, 1], [0.57, 0], [0.72, 0], [0.79, 1.5], [0.85, 0]]),
  };
}

function boxen(p) {
  const DECKUNG = { vor: 46, seit: 10, beuge: 130, innen: 20 }; const SCHLAG = { vor: 90, seit: -6, beuge: 4, innen: 10 };
  const arm = (t) => Object.fromEntries(Object.keys(DECKUNG).map((k) => [k, misch(DECKUNG[k], SCHLAG[k], t)]));
  const links = weg(p, [[0, 0], [0.04, 0], [0.13, 1], [0.27, 0], [0.9, 0]]); const rechts = weg(p, [[0, 0], [0.44, 0], [0.56, 1], [0.72, 0]]);
  return {
    h: [1.5 * rechts, 41.5 + 0.8 * Math.cos(4 * Math.PI * p), 0], v: 8, g: -18 + 26 * rechts, d: -14 - 16 * links + 44 * rechts, a1: arm(links), a2: arm(rechts), faust: 1,
    f1: [10, FERSE, 6], f2: [-12, 6 + 1.5 * rechts, -7], fuss: [0, 0.3 + 0.3 * rechts], geradeaus: 1,
  };
}

/** Sprung zur Seite: ein Bein trägt, das andere kreuzt dahinter, die Gegenhand geht zum Boden. */
function skater(p) {
  const fuss = (q) => weg(q, [[0, [4, FERSE, 20]], [0.16, [3, FERSE, 19]], [0.32, [-9, 12, -2]], [0.48, [-19, 9, -27]], [0.56, [-19, 9, -27]], [0.7, [-5, 11, 8]], [0.84, [3, FERSE, 20]]]);
  const seite = weg(p, [[0, 1], [0.06, 1], [0.44, -1], [0.56, -1], [0.94, 1]]); const tief = Math.abs(seite) ** 1.5;
  // u ist 1, wenn der Arm unten ist, und -1, wenn er hinten oben ist
  const arm = (u) => ({ vor: 14 + 30 * tief + u * (u > 0 ? 24 : 105) * tief, seit: 48 - 46 * tief * (u > 0 ? u : 0) - 22 * tief * (u < 0 ? -u : 0), beuge: 24 - 16 * tief, innen: 10 });
  return { h: [-7 * tief, 40 - 11 * tief, 13 * seite], v: 20 + 40 * tief, b: 8 * tief, d: 30 * seite, a1: arm(-seite), a2: arm(seite), f1: fuss(p), f2: spiegel(fuss(p + 0.5)) };
}

const GEFALTET = { vor: 46, seit: 4, beuge: 118, innen: 34 };
function seitbeugen(p) {
  const s = weg(p, [[0, 1], [0.1, 1], [0.4, -1], [0.6, -1], [0.9, 1]]); const tief = Math.abs(s) ** 1.4;
  return { h: [-1 - 12 * tief, 40 - 14.5 * tief, 14 * s], v: 14 + 26 * tief, d: 0, ...beide(GEFALTET), f1: [0, FERSE, 23.5], f2: [0, FERSE, -23.5], aussen: 24 };
}

function hocke(p) {
  const heben = (von, bis) => { const t = (p - von) / (bis - von); return t > 0 && t < 1 ? 5 * Math.sin(Math.PI * t) : 0; };
  const x1 = weg(p, [[0, -1], [0.03, -1], [0.22, 13], [0.5, 13], [0.72, -1]]); const x2 = weg(p, [[0, -10], [0.25, -10], [0.47, 5], [0.75, 5], [0.97, -10]]);
  return { h: [(x1 + x2) / 2 - 9, 25 + 3 * welle(p * 4), 0], v: 36, b: 4, d: 0, ...beide(GEFALTET), f1: [x1, FERSE + heben(0.03, 0.22) + heben(0.5, 0.72), 7], f2: [x2, FERSE + heben(0.25, 0.47) + heben(0.75, 0.97), -7], fuss: 0 };
}

function schwimmer(p) {
  const s = welle(p); const arm = (t) => ({ vor: 167 + 19 * t, seit: 14, beuge: 10, innen: 0 }); const bein = (t, z) => [-45.3, 4 + 12 * t, z];
  return { h: [-4, 7, 0], v: 88, b: -9, a1: arm(s), a2: arm(1 - s), f1: bein(1 - s, 5), f2: bein(s, -5), fuss: 2, kopf: -8 };
}
function zugBauchlage(p) {
  const t = weg(p, [[0, 0], [0.06, 0], [0.46, 1], [0.56, 1]]);
  return { h: [-4, 7, 0], v: 88, b: -14 - 3 * t, ...beide({ vor: 167, seit: 10 + 150 * t, beuge: 8 + 16 * Math.sin(Math.PI * t), innen: 0 }), f1: [-45.3, 5.5, 5], f2: [-45.3, 5.5, -5], fuss: 2, kopf: -6 };
}

function fussBeruehren(p) {
  const eine = (q) => { const t = rest(q); return t < 0.5 ? Math.sin(Math.PI * t * 2) ** 1.3 : 0; }; const r = eine(p); const l = eine(p + 0.5); const s = r + l;
  const arm = (t) => ({ vor: 176 - 104 * t, seit: 14 - 16 * t, beuge: 8, innen: 0 });
  const bein = (t, z) => { const w = 2 + 76 * t; return [4 + 41 * Math.cos(w * GRAD), 6 + 41 * Math.sin(w * GRAD), z]; };
  return { h: [4, 6.2, 0], v: -89 + 25 * s, b: 20 * s, d: 16 * (r - l), a1: arm(l), a2: arm(r), f1: bein(r, 5), f2: bein(l, -5), fuss: 1 };
}
function klappmesser(p) {
  const t = weg(p, [[0, 0], [0.08, 0], [0.45, 1], [0.58, 1]]);
  return { h: [0, 6.4, 0], v: -87 + 57 * t, b: 20 * t, ...beide({ vor: 176 - 112 * t, seit: 24 - 20 * t, beuge: 8 + 26 * t, innen: 12 }), f1: [41.4 - 17 * t, 9 + 12 * t, 5], f2: [41.4 - 17 * t, 9 + 12 * t, -5], fuss: 1 };
}

function bergsteiger(p) {
  const bein = (q, z) => { const t = weg(q, [[0, 0], [0.08, 0], [0.42, 1], [0.58, 1], [0.92, 0]]); return [-39 + 39 * t, 7.4 + 4 * t + 3 * Math.sin(Math.PI * t), z]; };
  return { h: [-4, 28.6 + 0.5 * welle(p * 2), 0], v: 86, b: 3, ...beide({ hand: [19.5, HAND, 10], pol: [-0.3, -1, 0.5], ...AM_BODEN }), f1: bein(p, 5), f2: bein(p + 0.5, -5), fuss: 1 };
}

function ausfallschritt(p) {
  const t = rest(p * 2); const vorn = rest(p) < 0.5; const s = weg(t, [[0, 0], [0.08, 0], [0.34, 1], [0.62, 1], [0.9, 0]]); const tief = weg(t, [[0, 0], [0.22, 0.1], [0.45, 1], [0.54, 1], [0.78, 0.1], [0.9, 0]]);
  const vor = [-9 + 38 * s, FERSE + 5 * Math.sin(Math.PI * s) * (1 - tief), 5]; const hinten = aufBallen(-3.8, 5, 78 * tief);
  return { h: [-9 + 19 * s, 45 - 3 * s - 16 * tief, 0], v: 3, ...beide({ vor: 4, seit: 12, beuge: 16, innen: 0 }), f1: vorn ? vor : hinten, f2: spiegel(vorn ? hinten : vor), fusswinkel: vorn ? [0, 78 * tief] : [78 * tief, 0] };
}

const unterarmstuetz = (p) => ({ h: [-4.4, 14 + 0.5 * welle(p), 0], v: 81, ...beide({ hand: [34, HAND, 7], pol: [1, 0, 0], ...AM_BODEN }), f1: [-45.2, 7.4, 5], f2: [-45.2, 7.4, -5], fuss: 1 });

// Farben der Geräte
const METALL = 0; const GUMMI = 1; const POLSTER = 2; const HOLZ = 3; const BAND = 4;
const hocker = [{ k: [[-26, 22.3, 0], [10, 1.3, 13], 0, HOLZ] }, ...[[-34.5, 11.5], [-34.5, -11.5], [-17.5, 11.5], [-17.5, -11.5]].map(([x, z]) => ({ s: [[x, 0, z], [x, 22, z], 0.9, HOLZ] }))];

// Übungen: dauer in Sekunden für einen Durchlauf, sicht von der Seite oder von vorn, boden für Übungen im Liegen
const FIGUREN = {
  'Einlaufen und aufwärmen': { teile: AUFWAERMEN, sicht: 52 },
  'Burpees': { dauer: 3.8, haltung: burpee },
  'Schattenboxen': { dauer: 1.5, sicht: 42, haltung: boxen },
  'Skater-Ausfallschritte': { dauer: 2.2, sicht: 74, haltung: skater },
  'Kniebeugen, links und rechts verlagern': { dauer: 3.4, sicht: 66, haltung: seitbeugen },
  'Gehen in der Hocke': { dauer: 4.4, haltung: hocke },
  'Enge Liegestütze': { dauer: 2, boden: true, haltung: (p) => liegestuetz(p, 11.5, 9, { pol: [-0.3, -1, 0.12] }) },
  'Arme vorn öffnen und schließen': { dauer: 1.2, sicht: 56, haltung: (p) => ({ ...lauf(p * 2, [-4, 8], 0.5), d: 0, ...beide(armOeffnen(p)) }) },
  'Arme seitlich heben und senken': { dauer: 1.1, sicht: 62, haltung: (p) => ({ ...lauf(p * 2, [-4, 8], 0.5), d: 0, ...beide(armSeitlich(p)) }) },
  'Bauchlage, Arm und Bein im Wechsel heben': { dauer: 2, boden: true, haltung: schwimmer },
  'Bauchlage, Arme nach vorn und hinten': { dauer: 2.8, boden: true, haltung: zugBauchlage },
  'Rückenlage, Hand zum anderen Fuß': { dauer: 3.4, boden: true, haltung: fussBeruehren },
  'Klappmesser mit angezogenen Knien': { dauer: 2.8, boden: true, haltung: klappmesser },
  'Bergsteiger': { dauer: 0.9, boden: true, haltung: bergsteiger },
  'Stütz mit weit gestreckten Armen': { dauer: 3, boden: true, haltung: (p) => ({ h: [-5, 15.5 + 0.6 * welle(p), 0], v: 87, ...beide({ hand: [45, HAND, 9], pol: [-0.2, -1, 0.5], ...AM_BODEN }), f1: [-46, 7.4, 5], f2: [-46, 7.4, -5], fuss: 1 }) },
  'Kniebeugen': { dauer: 2.8, haltung: (p) => { const t = weg(p, [[0, 0], [0.06, 0], [0.48, 1], [0.56, 1]]); return { h: [-15 * t, 45 - 22 * t, 0], v: 2 + 40 * t, b: -4 * t, ...beide({ vor: 6 + 122 * t, seit: 6, beuge: 10, innen: 10 }), f1: [0, FERSE, 8], f2: [0, FERSE, -8], aussen: 16 }; } },
  'Liegestütze': { dauer: 2.4, boden: true, haltung: (p) => liegestuetz(p, 13.5, 15.5, { unterarm: SENKRECHT_TIEF }) },
  'Ausfallschritte im Wechsel': { dauer: 5, haltung: ausfallschritt },
  'Beckenheben': { dauer: 2.8, boden: true, haltung: (p) => { const w = 25 * weg(p, [[0, 0], [0.06, 0], [0.42, 1], [0.58, 1]]); return { h: [-27 + 27 * Math.cos(w * GRAD), 6 + 27 * Math.sin(w * GRAD), 0], v: -90 - w, ...beide({ hand: [0, HAND, 16], pol: [0, 0, 1], ...AM_BODEN }), kopf: w, f1: [20, FERSE, 6], f2: [20, FERSE, -6], fuss: 0 }; } },
  'Unterarmstütz': { dauer: 3, boden: true, haltung: unterarmstuetz },
  'Hampelmänner': { dauer: 1, sicht: 66, haltung: (p) => { const t = welle(p); const y = 3.5 * Math.abs(Math.sin(2 * Math.PI * p)); return { h: [0, 44.5 - 2.5 * t + y, 0], v: 2, ...beide({ vor: 3, seit: 10 + 155 * t, beuge: 8 + 10 * t, innen: 0 }), f1: [0, FERSE + y, 4.5 + 15 * t], f2: [0, FERSE + y, -4.5 - 15 * t] }; } },
  'Rückenstrecker in Bauchlage': { dauer: 3, boden: true, haltung: (p) => { const t = weg(p, [[0, 0], [0.08, 0], [0.42, 1], [0.6, 1]]); return { h: [-4, 8.8, 0], v: 89 - 4 * t, b: -4 - 24 * t, ...beide({ vor: 172 - 10 * t, seit: 24, beuge: 10, innen: 0 }), f1: [-45.1 + 0.2 * t, 4 + 9 * t, 5], f2: [-45.1 + 0.2 * t, 4 + 9 * t, -5], fuss: 2 }; } },
  'Trizepsstütz am Stuhl': { dauer: 2.6, geraete: hocker, haltung: (p) => { const t = welle(p); return { h: [-8 + t, 26.5 - 9.5 * t, 0], v: 3, ...beide({ hand: [-17, 26, 10], pol: [-1, 0, 0.1], ...AM_BODEN }), f1: [25, FERSE, 5], f2: [25, FERSE, -5], fuss: 0.25 }; } },
  'Kniehebelauf': { dauer: 0.7, haltung: (p) => ({ ...lauf(p, KNIE_HOCH, 1.8), v: 2, ...schwung(p + 0.5, 36) }) },
  'Fahrrad-Crunches': { dauer: 2, boden: true, haltung: (p) => { const s = Math.cos(2 * Math.PI * p); const bein = (t, z) => [22 + 20 * t, 27 - 13 * t, z]; return { h: [3, 6.4, 0], v: -64, b: 24, d: -26 * s, ...beide({ vor: 128, seit: 52, beuge: 142, innen: 62 }), f1: bein((1 + s) / 2, 5), f2: bein((1 - s) / 2, -5), fuss: 1 }; } },
};

// ---------- Übungen mit Gewichten ----------
//
// Geräte bestehen aus Stangen { s: [Anfang, Ende, Radius, Farbe] } und Polstern { k: [Mitte, halbe Maße, Winkel, Farbe] }.
// hantel in der Haltung: 'lang' (Langhantel in beiden Händen), 'kurz' (zwei Kurzhanteln), 'eine' (eine Kurzhantel in beiden Händen), 'scheibe'.
// achse gibt an, wie die Kurzhantel liegt: 'quer', 'laengs' (Daumen nach vorn), 'vor' oder 'hoch', jeweils vom Körper aus.

const hebt = (p) => weg(p, [[0, 0], [0.05, 0], [0.38, 1], [0.47, 1]]); // zügig hoch, langsam zurück
const senkt = (p) => weg(p, [[0, 0], [0.05, 0], [0.5, 1], [0.56, 1]]); // langsam runter, zügig hoch
const richtung = (v) => [Math.sin(v * GRAD), Math.cos(v * GRAD), 0];
const schulterort = (h, v) => plus(h, richtung(v), 23.7);
/** Handgelenk bei hängenden Armen: x und z sind vorgegeben, die Höhe ergibt sich aus der Armlänge. */
const haengend = (h, v, x, z) => { const s = schulterort(h, v); return [x, s[1] - Math.sqrt(Math.max(0, 27.85 ** 2 - (x - s[0]) ** 2 - (z - SCHULTER) ** 2)), z]; };
/** Knöchel aus den Winkeln von Oberschenkel und Knie. */
const beinwinkel = (h, a, b, z) => { const o = a * GRAD; const u = (a - b) * GRAD; return [h[0] + SCHENKEL * Math.sin(o) + SCHIENE * Math.sin(u), h[1] - SCHENKEL * Math.cos(o) - SCHIENE * Math.cos(u), z]; };

/** Bank unter dem Rücken (seite -1) oder vor der Brust (seite 1), passend zu Hüfte und Neigung des Oberkörpers. */
function bank(h, v, seite = -1) {
  const u = richtung(v); const f = [Math.cos(v * GRAD), -Math.sin(v * GRAD), 0]; const flach = v === -90;
  const mitte = plus(plus(h, u, flach ? 14 : 18), f, seite * 7.4); const winkel = Math.atan2(u[1], u[0]); const fuss = [[mitte[0] + (flach ? 16 : 0), 1, 0], [mitte[0] - (flach ? 16 : 0), 1, 0]];
  const teile = [{ k: [mitte, [flach ? 27 : 20, 1.6, 7], winkel, POLSTER] }];
  if (flach) for (const x of fuss) teile.push({ s: [[x[0], mitte[1] - 1, 0], x, 1.2, METALL] }, { s: [[x[0], 1, -9], [x[0], 1, 9], 1.1, METALL] });
  else {
    const unten = plus(mitte, u, -20); const sitz = [unten[0] + (seite < 0 ? 9 : -7), seite < 0 ? h[1] - 7.4 : unten[1] - 1, 0];
    teile.push({ k: [sitz, [seite < 0 ? 9 : 6, 1.6, 7], 0, POLSTER] }, { s: [[sitz[0], sitz[1], 0], [sitz[0], 1, 0], 1.2, METALL] }, { s: [plus(mitte, u, 6), [mitte[0] + u[0] * 12, 1, 0], 1.1, METALL] });
    teile.push({ s: [[sitz[0], 1, -9], [sitz[0], 1, 9], 1.1, METALL] }, { s: [[mitte[0] + u[0] * 12, 1, -9], [mitte[0] + u[0] * 12, 1, 9], 1.1, METALL] });
  }
  return teile;
}
const RECK = 104;
const reck = [{ s: [[0, RECK, -23], [0, RECK, 23], 0.9, METALL] }, { s: [[0, 0, -22], [0, RECK, -22], 1.1, METALL] }, { s: [[0, 0, 22], [0, RECK, 22], 1.1, METALL] }];

const stand2 = (z = 6) => ({ f1: [0, FERSE, z], f2: [0, FERSE, -z], fuss: 0 });
/** Hüfte so, dass die Stange über der Fußmitte bleibt. vor und hoch geben ihre Lage an der Brust an. */
const ueberFussmitte = (v, y, vor, hoch) => [2.5 - (27 + hoch) * Math.sin(v * GRAD) - vor * Math.cos(v * GRAD), y, 0];
function kreuzheben(p, hantel, z) {
  // Die Hüfte geht nach hinten, die Knie bleiben leicht gebeugt, die Schienbeine fast senkrecht
  const t = senkt(p); const h = [0.5 - 11.5 * t, 45.3 - 2.6 * t, 0]; const v = 1 + 71 * t; const x = 6.6 - 1.4 * t;
  return { h, v, ...beide({ hand: haengend(h, v, x, z), pol: [-1, 0, 0.5] }), ...stand2(5.5), hantel, achse: 'quer', faust: 1, kopf: -8 * t };
}
function klimmzug(p, breit, pol) {
  const t = hebt(p); const v = -3 - 13 * t; const tief = Math.sqrt(27.9 ** 2 - (breit - SCHULTER) ** 2 - 36); const s = [-6 - 3 * t, RECK - 2.2 - tief + (tief - 1.5) * t, 0];
  const h = plus(s, richtung(v), -23.7); const a = 22 + 8 * t; const knie = [h[0] + 21 * Math.sin(a * GRAD), h[1] - 21 * Math.cos(a * GRAD)];
  return { h, v, ...beide({ hand: [0, RECK - 2.2, breit], pol }), f1: beinwinkel(h, a, 92, 4), f2: beinwinkel(h, a, 92, -4), fuss: 1.6, faust: 1, kopf: 10 * t,
    geraete: [{ s: [[2, RECK, 0], [knie[0] + 0.5, knie[1] - 3, 3], 0.6, BAND] }] };
}
function wadenheben(p) {
  // Der Ballen steht fest auf der Kante, die Ferse sinkt unter die Stufe und geht dann so hoch wie möglich
  const w = -24 + 76 * hebt(p); const f = aufBallen(6.5, 5, w, 9.8); const x = 4.5;
  return { h: [x, f[1] + Math.sqrt(41.3 ** 2 - (x - f[0]) ** 2), 0], v: 1, ...beide({ vor: 2, seit: 8, beuge: 10, innen: 10 }), f1: f, f2: spiegel(f), fusswinkel: w, stufe: 9.8 };
}
const LIEGT = { h: [10, 25.8, 0], v: -90, f1: [28, FERSE, 11], f2: [28, FERSE, -11], fuss: 0, faust: 1 };
const SCHRAEG = { h: [2, 27, 0], v: -58, f1: [28, FERSE, 10], f2: [28, FERSE, -10], fuss: 0, faust: 1 };
const SITZT = { h: [2, 27, 0], v: -32, f1: [28, FERSE, 7], f2: [28, FERSE, -7], fuss: 0, faust: 1 };
const AUFGELEGT = { h: [-8, 34, 0], v: 52, f1: aufBallen(-39, 7, 65), f2: aufBallen(-39, -7, 65), fusswinkel: 65, faust: 1 };

const MIT_GEWICHT = {
  kniebeuge: { dauer: 3.6, sicht: 42, haltung: (p) => { const t = senkt(p); const v = 9 + 31 * t; return { h: ueberFussmitte(v, 45.2 - 23.2 * t, -5.4, -0.6), v, ...beide({ brust: [-4.6, -3.4, 17], pol: [-0.5, -1, 0] }), f1: [0, FERSE, 9], f2: [0, FERSE, -9], fuss: 0, aussen: 22, hantel: 'lang', stange: [-5.4, -0.6, 0], faust: 1 }; } },
  frontkniebeuge: { dauer: 3.6, sicht: 42, haltung: (p) => { const t = senkt(p); const v = 1 + 17 * t; return { h: ueberFussmitte(v, 45.1 - 23.1 * t, 4.6, -0.2), v, ...beide({ brust: [4.2, 2.2, 11.5], pol: [1, -0.4, 0] }), f1: [0, FERSE, 9], f2: [0, FERSE, -9], fuss: 0, aussen: 22, hantel: 'lang', stange: [4.8, -0.2, 0], faust: 1 }; } },
  rumaenisches_kreuzheben: { dauer: 3.8, sicht: 42, haltung: (p) => kreuzheben(p, 'lang', 12) },
  rumaenisches_kreuzheben_kh: { dauer: 3.8, sicht: 36, haltung: (p) => kreuzheben(p, 'kurz', 9.5) },
  bankdruecken: { dauer: 3.4, sicht: 40, mitte: 30, haltung: (p) => ({ ...LIEGT, ...beide({ hand: misch([-13, 52.2, 17.5], [-7, 31, 18.5], senkt(p)), unterarm: SENKRECHT_HOCH }), hantel: 'lang' }), geraete: bank(LIEGT.h, -90) },
  trizeps_liegend: { dauer: 3, sicht: 34, mitte: 30, haltung: (p) => ({ ...LIEGT, ...beide({ vor: 100, seit: 0, beuge: 6 + 100 * senkt(p), innen: 0 }), hantel: 'kurz', achse: 'laengs' }), geraete: bank(LIEGT.h, -90) },
  schraegbank_kh: { dauer: 3.4, sicht: 40, mitte: 36, haltung: (p) => { const s = schulterort(SCHRAEG.h, -58); return { ...SCHRAEG, ...beide({ hand: misch(plus(s, [0.5, 27.3, 12]), plus(s, [4, 5.5, 20]), senkt(p)), unterarm: SENKRECHT_HOCH }), hantel: 'kurz', achse: 'quer' }; }, geraete: bank(SCHRAEG.h, -58) },
  curls_schraegbank: { dauer: 3, sicht: 34, mitte: 36, haltung: (p) => ({ ...SITZT, ...beide({ vor: -30 + 6 * hebt(p), seit: 7, beuge: 8 + 126 * hebt(p), innen: 0 }), hantel: 'kurz', achse: 'quer' }), geraete: bank(SITZT.h, -32) },
  kh_rudern: { dauer: 3, sicht: 32, mitte: 34, haltung: (p) => { const s = schulterort(AUFGELEGT.h, 52); return { ...AUFGELEGT, ...beide({ hand: misch(plus(s, [0, -27.6, 11.5]), plus(s, [-12.5, -17, 15]), hebt(p)), unterarm: SENKRECHT_TIEF }), hantel: 'kurz', achse: 'laengs' }; }, geraete: bank(AUFGELEGT.h, 52, 1) },
  lh_rudern: { dauer: 2.8, sicht: 42, haltung: (p) => { const h = [-14, 40, 0]; const t = hebt(p); const unten = haengend(h, 60, 6.5, 14); return { h, v: 60, ...beide({ hand: [unten[0] - 8 * t * t, unten[1] + (41 - unten[1]) * t, 14 + 2 * t], unterarm: SENKRECHT_TIEF }), ...stand2(7), hantel: 'lang', faust: 1, kopf: -8 }; } },
  seitheben: { dauer: 2.8, sicht: 58, haltung: (p) => ({ h: [0.5, 45.3, 0], v: 3, ...beide({ vor: 4, seit: 9 + 76 * hebt(p), beuge: 14, innen: 0, ebene: 24 }), ...stand2(6), hantel: 'kurz', achse: 'vor', faust: 1 }) },
  reverse_flys: { dauer: 2.8, sicht: 44, mitte: 34, haltung: (p) => { const t = hebt(p); return { ...AUFGELEGT, ...beide({ vor: 56 + 24 * t, seit: 2 + 78 * t, beuge: 16, innen: 60 * t }), hantel: 'kurz', achse: 'hoch' }; }, geraete: bank(AUFGELEGT.h, 52, 1) },
  hammercurls: { dauer: 5.4, sicht: 36, haltung: (p) => { const arm = (q) => { const t = q >= 0 && q < 0.5 ? hebt(q * 2) : 0; return { vor: 2 + 6 * t, seit: 7, beuge: 10 + 120 * t, innen: 0 }; }; return { h: [0.5, 45.3, 0], v: 1, a1: arm(p), a2: arm(p - 0.5), ...stand2(6), hantel: 'kurz', achse: 'laengs', faust: 1 }; } },
  trizeps_ueber_kopf: { dauer: 3, sicht: 32, hoehe: 64, mitte: 55, haltung: (p) => ({ h: [0.5, 45.3, 0], v: 0, ...beide({ brust: misch([-1, 23.6, 1.8], [-12.5, 9, 1.8], senkt(p)), pol: [0.6, 1, 0.35] }), ...stand2(6), hantel: 'eine' }) },
  bulgarische_kniebeuge: { dauer: 3.4, sicht: 32, haltung: (p) => { const t = senkt(p); const v = 6 + 14 * t; return { h: [-4 - 3 * t, 43.4 - 17 * t, 0], v, ...beide({ vor: v, seit: 9, beuge: 6, innen: 0 }), f1: [10, FERSE, 5], f2: [-30, 22, -5], fusswinkel: [0, 165], hantel: 'kurz', achse: 'vor', faust: 1 }; }, geraete: [{ k: [[-34, 18.4, 0], [7, 1.6, 17], 0, POLSTER] }, { s: [[-34, 18, 11], [-34, 1, 11], 1.2, METALL] }, { s: [[-34, 18, -11], [-34, 1, -11], 1.2, METALL] }, { s: [[-41, 1, 11], [-27, 1, 11], 1.1, METALL] }, { s: [[-41, 1, -11], [-27, 1, -11], 1.1, METALL] }] },
  klimmzug: { dauer: 3.4, sicht: 48, hoehe: 66, mitte: 56, haltung: (p) => klimmzug(p, 14, [-0.1, -1, 0.6]), geraete: reck },
  klimmzug_untergriff: { dauer: 3.4, sicht: 48, hoehe: 66, mitte: 56, haltung: (p) => klimmzug(p, 9.5, [0.9, -1, 0.15]), geraete: reck },
  knieheben: { dauer: 3, sicht: 34, hoehe: 66, mitte: 56, haltung: (p) => { const t = hebt(p); const v = -2 - 9 * t; const h = plus([-1 - 1.5 * t, RECK - 2.4 - 27.4, 0], richtung(v), -23.7); return { h, v, b: 8 * t, ...beide({ hand: [0, RECK - 2.2, 11], pol: [-0.2, -1, 0.6] }), f1: beinwinkel(h, 2 + 104 * t, 6 + 96 * t, 4.5), f2: beinwinkel(h, 2 + 104 * t, 6 + 96 * t, -4.5), fuss: 1, faust: 1 }; }, geraete: reck },
  wadenheben: { dauer: 2.8, sicht: 30, haltung: wadenheben, geraete: [{ k: [[16, 4.9, 0], [12, 4.9, 15], 0, HOLZ] }] },
  crunches: { dauer: 2.8, boden: true, haltung: (p) => { const t = hebt(p); return { h: [0, 6.2, 0], v: -89 + 3 * t, b: 36 * t, ...beide({ brust: [8, -11, 9.6], pol: [-0.6, -1, 1] }), f1: [25, FERSE, 6], f2: [25, FERSE, -6], fuss: 0, hantel: 'scheibe' }; } },
};
Object.assign(FIGUREN, MIT_GEWICHT);

const zylinder = (m, a, von, bis, radius, farbe) => ({ s: [plus(m, a, von), plus(m, a, bis), radius, farbe] });
const kurzhantel = (m, a) => [zylinder(m, a, -5, 5, 0.8, METALL), zylinder(m, a, -7.4, -3.4, 3.1, GUMMI), zylinder(m, a, 3.4, 7.4, 3.1, GUMMI)];
/** Alle Geräte zu einer Haltung, feste und solche, die der Körper bewegt. */
function geraete(f, k) {
  const { p, griffe: [g1, g2], brust } = k; const liste = [...(f.geraete || []), ...(p.geraete || [])]; const mitte = misch(g1.ort, g2.ort, 0.5);
  if (p.hantel === 'lang') { const m = p.stange ? plus(k.hals, raum(brust, p.stange)) : mitte; const z = [0, 0, 1]; liste.push(zylinder(m, z, -43, 43, 0.75, METALL), zylinder(m, z, 32, 35, 10.5, GUMMI), zylinder(m, z, -35, -32, 10.5, GUMMI), zylinder(m, z, 35, 37, 7, GUMMI), zylinder(m, z, -37, -35, 7, GUMMI)); }
  if (p.hantel === 'kurz') for (const g of [g1, g2]) {
    const a = { quer: brust.q, laengs: kreuz(brust.q, g.un), vor: brust.f, hoch: brust.u }[p.achse]; liste.push(...kurzhantel(g.ort, eins(plus(a, g.un, -mal(a, g.un)))));
  }
  if (p.hantel === 'eine') liste.push(...kurzhantel(plus(mitte, [0, -4, 0]), [0, 1, 0]));
  if (p.hantel === 'scheibe') liste.push(zylinder(plus(k.hals, raum(brust, [7.8, -10, 0])), brust.f, -1.1, 1.1, 8, GUMMI));
  return liste;
}

// ---------- Skelett ----------

/** Gelenk und Ende von Arm oder Bein. pol gibt an, wohin sich Ellbogen oder Knie beugen. */
function glied(von, ziel, l1, l2, pol) {
  const w = plus(ziel, von, -1); const u = eins(w); const weit = Math.min(Math.hypot(...w), (l1 + l2) * 0.998);
  const x = (weit * weit + l1 * l1 - l2 * l2) / (2 * weit); const p = eins(plus(pol, u, -mal(pol, u)));
  return [plus(plus(von, u, x), p, Math.sqrt(Math.max(0, l1 * l1 - x * x))), plus(von, u, weit)];
}
/** Drei Achsen eines Körperteils: u nach oben, f nach vorn, q zu Seite 1. */
function achsen(vor, seite, dreh) {
  const v = vor * GRAD; const s = seite * GRAD; const d = dreh * GRAD;
  const u = [Math.sin(v) * Math.cos(s), Math.cos(v) * Math.cos(s), Math.sin(s)]; const f0 = eins(plus([Math.cos(v), -Math.sin(v), 0], u, -mal([Math.cos(v), -Math.sin(v), 0], u))); const q0 = kreuz(f0, u);
  return { u, f: plus(f0.map((n) => n * Math.cos(d)), q0, Math.sin(d)), q: plus(q0.map((n) => n * Math.cos(d)), f0, -Math.sin(d)) };
}
const raum = (k, [vor, hoch, seit]) => plus(plus(k.f.map((n) => n * vor), k.u, hoch), k.q, seit);

/** Alle Körperteile als Kapseln [Anfang, Radius, Ende, Radius, Farbe + Muskelbauch / 10] sowie Lage von Becken, Brust und Kopf. */
function koerper(p) {
  const neig = p.v || 0; const s = p.s || 0; const g = p.g || 0; const kr = p.b || 0;
  const becken = achsen(neig, s, g); const brust = achsen(neig + kr, s, g + (p.d || 0));
  const taille = plus(p.h, becken.u, 10); const hals = plus(taille, brust.u, 17);
  // Im Stehen bleibt der Blick nach vorn gerichtet, im Liegen folgt der Kopf dem Rücken
  const n = neig + kr; const folgt = n < 0 ? 1 : 0.35 + 0.65 * weich((n - 45) / 30);
  const kopf = achsen(n * folgt + (n < 0 ? 8 : 0) + (p.kopf || 0), s * 0.5, (g + (p.d || 0)) * (p.geradeaus ? 0.1 : 0.35));
  const genick = plus(hals, brust.u, 2.5); const schaedel = plus(genick, kopf.u, 8.2);
  const teile = [[plus(hals, brust.u, -1), 3.4, plus(genick, kopf.u, 3.5), 2.9, 0], [plus(plus(hals, brust.q, 6.4), brust.u, -3), 2.6, plus(plus(hals, brust.q, -6.4), brust.u, -3), 2.6, 2]];
  const griffe = []; const arme = [p.a1, p.a2]; const fuesse = [p.f1, p.f2];
  [1, -1].forEach((z, i) => {
    const a = arme[i]; const schulter = plus(plus(hals, brust.q, SCHULTER * z), brust.u, -3.3); let ellbogen; let hand;
    if (a.hand || a.brust) {
      const ziel = a.hand || plus(hals, raum(brust, [a.brust[0], a.brust[1], a.brust[2] * z]));
      // unterarm: gewünschte Richtung vom Ellbogen zur Hand, zum Beispiel senkrecht beim Drücken. Der Ellbogen kommt ihr so nah wie möglich.
      const pol = a.unterarm ? plus(plus(ziel, [a.unterarm[0], a.unterarm[1], a.unterarm[2] * z], -UNTERARM), schulter, -1) : raum(brust, [a.pol[0], a.pol[1], a.pol[2] * z]);
      [ellbogen, hand] = glied(schulter, ziel, OBERARM, UNTERARM, pol);
    }
    else {
      const v = a.vor * GRAD; const o = a.seit * GRAD; const m = a.innen * GRAD; const e = a.beuge * GRAD;
      const ob = [Math.sin(v) * Math.cos(o), -Math.cos(v) * Math.cos(o), Math.sin(o)];
      const quer = [Math.cos(v) * Math.cos(m), Math.sin(v) * Math.cos(m), -Math.sin(m)]; const r = eins(plus(quer, ob, -mal(quer, ob)));
      const un = plus(ob.map((x) => x * Math.cos(e)), r, Math.sin(e)); const vorn = (a.ebene || 0) * GRAD; // so weit liegt die Ebene des Arms vor dem Körper
      const welt = (x) => raum(brust, [x[0] * Math.cos(vorn) + x[2] * Math.sin(vorn), x[1], (x[2] * Math.cos(vorn) - x[0] * Math.sin(vorn)) * z]);
      ellbogen = plus(schulter, welt(ob), OBERARM); hand = plus(ellbogen, welt(un), UNTERARM);
    }
    const un = eins(plus(hand, ellbogen, -1)); griffe.push({ ort: plus(hand, un, 2.2), un, z }); const finger = eins(misch(un, eins([brust.u[0], 0, brust.u[2]]), 0.92 * (a.flach || 0)));
    const mitte = misch(schulter, ellbogen, 0.58);
    // Der Daumen zeigt zur Körpermitte, bei aufgestützter Hand liegt er am Boden
    const innen = eins(plus(misch(brust.q.map((x) => -x * z), brust.f, 0.45), un, -mal(misch(brust.q.map((x) => -x * z), brust.f, 0.45), un)));
    teile.push([schulter, 3.7, mitte, 3.25, 2.03], [mitte, 2.7, ellbogen, 2.15, 0.02], [ellbogen, 2.15, hand, 1.4, 0.06]);
    if (p.faust) teile.push([plus(hand, un, 1.4), 2.1, plus(hand, un, 3), 2, 0], [plus(plus(hand, un, 1.4), innen, 1.4), 1, plus(plus(hand, un, 3.2), innen, 1.7), 0.9, 0]);
    else teile.push([plus(hand, finger, 0.6), 1.6, plus(hand, finger, 5), 1.05, 0], [plus(hand, finger, 0.8), 0.9, plus(plus(hand, finger, 2.9), innen, 2), 0.65, 0]);
    const gelenk = plus(p.h, becken.q, HUEFTE * z); const ziel = fuesse[i]; const auswaerts = (p.aussen || 6) * GRAD;
    // Das Knie zeigt immer quer zum Bein nach vorn, auch wenn die Ferse am Po ist
    const pol = plus(eins(kreuz(becken.q, plus(ziel, gelenk, -1))), becken.q, Math.tan(auswaerts) * z); const [knie, knoechel] = glied(gelenk, ziel, SCHENKEL, SCHIENE, pol);
    const sch = eins(plus(knoechel, knie, -1)); const flach = [Math.cos(auswaerts), 0, Math.sin(auswaerts) * z]; const vorn = eins(kreuz(becken.q, sch));
    const art = Array.isArray(p.fuss) ? p.fuss[i] : p.fuss ?? Math.min(1, Math.max(0, (knoechel[1] - FERSE) / 9));
    const winkel = Array.isArray(p.fusswinkel) ? p.fusswinkel[i] : p.fusswinkel; // Ferse angehoben (+) oder abgesenkt (-), in Grad
    const zehen = winkel != null ? plus(flach.map((n) => n * Math.cos(winkel * GRAD)), [0, -1, 0], Math.sin(winkel * GRAD)) : art <= 1 ? eins(misch(flach, eins(plus(vorn, sch, 0.15)), art)) : eins(misch(eins(plus(vorn, sch, 0.15)), sch, (art - 1) * 0.85));
    const sohle = winkel != null ? plus(flach.map((n) => -n * Math.sin(winkel * GRAD)), [0, -1, 0], Math.cos(winkel * GRAD)) : art <= 1 ? misch([0, -1, 0], sch, Math.max(0, art)) : sch; const ferse = plus(knoechel, sohle, 1.9 * (art > 1 ? 2 - art : 1));
    // Steht der Ballen auf, bleiben die Zehen flach, auch wenn die Ferse hochgeht
    const ballen = plus(ferse, zehen, 5.2); const steht = 1 - weich((ballen[1] - (p.stufe || 0) - 2.4) / 2.5); const spitze = eins(misch(zehen, flach, zehen[1] < 0 || (p.stufe && winkel < 0) ? steht : 0));
    const saum = misch(gelenk, knie, 0.74);
    teile.push([gelenk, 5.1, saum, 4.2, 1.03], [saum, 3.5, knie, 2.9, 0], [plus(knie, sch, 0.5), 2.7, knoechel, 1.7, 0.11], [plus(ferse, zehen, -2), 2.1, ballen, 1.95, 4], [ballen, 1.9, plus(ballen, spitze, 2.5), 1.65, 4]);
  });
  return { teile, becken, brust, kopf, hals, griffe, p, mitten: [plus(p.h, becken.u, 1), misch(plus(p.h, becken.u, 9), plus(taille, brust.u, 1), 0.5), plus(taille, brust.u, 8.6), schaedel] };
}

/** Zustand einer Übung nach t Sekunden. anteil ist bei mehrteiligen Übungen der Fortschritt von 0 bis 1. */
function stand(f, t, anteil) {
  if (!f.teile) return koerper(f.haltung(rest(t / f.dauer)));
  const n = f.teile.length; const x = anteil == null ? (t / 3.2) % n : Math.min(0.9999, anteil) * n;
  const i = Math.floor(x); return koerper(f.teile[i][2](rest(t / f.teile[i][1])));
}

/** Name des Teils, der gerade dran ist, zum Beispiel beim Aufwärmen. */
export function figurTeil(name, anteil) { const f = Object.hasOwn(FIGUREN, name) && FIGUREN[name]; return f && f.teile ? f.teile[Math.floor(Math.min(0.9999, Math.max(0, anteil)) * f.teile.length)][0] : ''; }

// ---------- Zeichnen ----------

const KAPSELN = 22; const STANGEN = 10; const POLSTERZAHL = 2; const SCHATTEN = 512;
// Der Körper besteht aus Kapseln und Ellipsoiden. Jede bekommt ein Netz, dessen Ecken auf die gemeinsame, weich verbundene Oberfläche rücken.
// So rechnet das Gerät nur an einigen tausend Ecken statt viele Male an jedem Bildpunkt.
const GEMEINSAM = `precision highp float; precision highp int;
uniform vec4 A[${KAPSELN}], B[${KAPSELN}]; uniform float F[${KAPSELN}]; uniform vec3 M[4], X[9]; uniform vec3 rechts, hoch, tief, licht; uniform vec4 kugel;
// f nach vorn, u nach oben, q zur Seite
vec3 lage(vec3 p, int i) { if (i == 0) { p -= M[0]; return vec3(dot(p, X[0]), dot(p, X[1]), dot(p, X[2])); } if (i == 1) { p -= M[1]; return vec3(dot(p, X[3]), dot(p, X[4]), dot(p, X[5])); } if (i == 2) { p -= M[2]; return vec3(dot(p, X[3]), dot(p, X[4]), dot(p, X[5])); } p -= M[3]; return vec3(dot(p, X[6]), dot(p, X[7]), dot(p, X[8])); }
float oval(vec3 q, vec3 r) { float a = length(q / r), b = length(q / (r * r)); return a * (a - 1.) / max(b, .0001); }
// Der Muskelbauch sitzt im oberen Drittel, zum Beispiel bei der Wade
float dicke(vec4 a, vec4 b, float f, float h) { return mix(a.w, b.w, h) + fract(f) * 67.5 * h * (1. - h) * (1. - h); }
vec3 lichtort(vec3 p) { vec3 r = normalize(cross(licht, vec3(1., 0., 0.))), u = cross(r, licht), q = p - kugel.xyz; return vec3(dot(q, r), dot(q, u), -dot(q, licht)) / kugel.w; }
`;
const ECKEN = `${GEMEINSAM}
attribute float teil, h; attribute vec3 n; varying vec3 ort, normale; varying float sorte;
uniform vec2 masse, versatz; uniform float blickhoehe, ausLicht; uniform vec4 S[${STANGEN}], T[${STANGEN}], K[${POLSTERZAHL}], L[${POLSTERZAHL}];
vec3 welt(vec3 v, int i) { if (i == 0) return X[0] * v.x + X[1] * v.y + X[2] * v.z; if (i < 3) return X[3] * v.x + X[4] * v.y + X[5] * v.z; return X[6] * v.x + X[7] * v.y + X[8] * v.z; }
vec3 mitte(int i) { if (i == 0) return M[0]; if (i == 1) return M[1]; if (i == 2) return M[2]; return M[3]; }
// Abstand in w, Richtung nach außen in xyz
vec4 kapsel(vec3 p, vec4 a, vec4 b, float f) {
  vec3 d = b.xyz - a.xyz, q = p - a.xyz; float l = length(d); d /= l; float h = clamp(dot(q, d) / l, 0., 1.); q -= d * h * l; float w = length(q);
  float steil = h > 0. && h < 1. ? (b.w - a.w + fract(f) * 67.5 * (1. - h) * (1. - 3. * h)) / l : 0.;
  return vec4(normalize(q / max(w, .001) - d * steil), w - dicke(a, b, f, h));
}
vec4 ei(vec3 p, int i, vec3 m, vec3 r) { vec3 q = lage(p, i) - m; return vec4(welt(normalize(q / (r * r) + vec3(0., 1e-5, 0.)), i), oval(q, r)); }
vec4 weich(vec4 a, vec4 b, float k) { float h = max(k - abs(a.w - b.w), 0.) / k; vec4 x = a.w < b.w ? a : b, y = a.w < b.w ? b : a; return vec4(mix(x.xyz, y.xyz, h * .5), x.w - h * h * k * .25); }
vec4 feld(vec3 p) {
  vec4 d = weich(ei(p, 0, vec3(0.), vec3(5.4, 6.2, 7.3)), weich(ei(p, 1, vec3(0.), vec3(4.7, 8.5, 7.)), ei(p, 2, vec3(0.), vec3(5.5, 9.4, 9.9)), 4.), 2.);
  for (int i = 0; i < ${KAPSELN}; i++) d = weich(d, kapsel(p, A[i], B[i], F[i]), F[i] > 1.9 && F[i] < 3. ? 3.2 : 1.1);
  vec4 k = weich(ei(p, 3, vec3(-.3, .9, 0.), vec3(5.5, 5.5, 4.6)), ei(p, 3, vec3(1.3, -2.9, 0.), vec3(3.9, 3.7, 3.4)), 2.5);
  d = weich(d, weich(k, ei(p, 3, vec3(5.2, -1.1, 0.), vec3(.75)), 1.2), .8); return vec4(normalize(d.xyz), d.w);
}
void quer(vec3 d, out vec3 a, out vec3 b) { a = normalize(cross(d, abs(d.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.))); b = cross(d, a); }
void main() {
  int i = int(teil + .5); vec3 p, r, a, b; sorte = 9.; normale = vec3(0., 1., 0.);
  if (i < ${KAPSELN}) { vec4 u = A[i], v = B[i]; vec3 d = normalize(v.xyz - u.xyz); quer(d, a, b); p = mix(u.xyz, v.xyz, h) + (a * n.x + b * n.y + d * n.z) * dicke(u, v, F[i], h); }
  else if (i < 31) {
    int k = 3; vec3 m = vec3(0.);
    if (i == 22) { k = 0; r = vec3(5.4, 6.2, 7.3); } else if (i == 23) { k = 1; r = vec3(4.7, 8.5, 7.); } else if (i == 24) { k = 2; r = vec3(5.5, 9.4, 9.9); }
    else if (i == 25) { m = vec3(-.3, .9, 0.); r = vec3(5.5, 5.5, 4.6); } else if (i == 26) { m = vec3(1.3, -2.9, 0.); r = vec3(3.9, 3.7, 3.4); } else if (i == 27) { m = vec3(5.2, -1.1, 0.); r = vec3(.75); }
    else if (i == 30) { m = vec3(-.7, 1.3, 0.); r = vec3(5.5, 5.5, 4.85); sorte = 7.; } else { m = vec3(-.2, -.6, i == 28 ? 4.6 : -4.6); r = vec3(1.1, 1.6, .6); sorte = 8.; }
    p = mitte(k) + welt(m + n * r, k); normale = welt(normalize(n / r), k);
  } else if (i < 41) {
    vec4 u = S[i - 31], v = T[i - 31]; vec3 d = v.xyz - u.xyz; float l = length(d); d /= l; quer(d, a, b); float rund = min(.25, u.w * .5);
    float halb = sign(h) * (l * .5 - rund) + n.z * rund; p = (u.xyz + v.xyz) * .5 + d * halb + (a * n.x + b * n.y) * (abs(h) > 1.5 ? 0. : 1.) * rund + (abs(h) > 1.5 ? vec3(0.) : (u.w - rund) * (length(n.xy) > .001 ? a * n.x + b * n.y : vec3(0.)) / max(length(n.xy), .001));
    normale = a * n.x + b * n.y + d * n.z; sorte = v.w;
  } else if (i < 43) {
    vec4 u = K[i - 41], v = L[i - 41]; float c = cos(u.w), s = sin(u.w); float o = floor(h / 4.), g = h - o * 4.; vec3 z = vec3(g > .5 && g < 2.5 ? -1. : 1., o > .5 ? 1. : -1., g > 1.5 ? -1. : 1.);
    vec3 q = h > 7.5 ? n * v.y : z * (v.xyz - .6) + n * .6; p = u.xyz + vec3(c * q.x - s * q.y, s * q.x + c * q.y, q.z); normale = vec3(c * n.x - s * n.y, s * n.x + c * n.y, n.z); sorte = v.w;
  } else { p = vec3(n.x, 0., n.z); sorte = 10.; }
  if (i < 28) { vec4 f = feld(p); if (f.w > -2.) { p -= f.xyz * f.w; f = feld(p); p -= f.xyz * f.w; } normale = f.xyz; }
  ort = p; vec3 q = p - vec3(0., blickhoehe, 0.);
  gl_Position = ausLicht > .5 ? vec4(lichtort(p), 1.) : vec4((dot(q, rechts) - versatz.x) / masse.x, (dot(q, hoch) - versatz.y) / masse.y, dot(q, tief) / 150., 1.);
}`;
const PUNKTE = `${GEMEINSAM}
varying vec3 ort, normale; varying float sorte; uniform float ausLicht, pixel; uniform sampler2D karte;
float kapsel(vec3 p, vec4 a, vec4 b, float f) { vec3 q = p - a.xyz, d = b.xyz - a.xyz; float h = clamp(dot(q, d) / dot(d, d), 0., 1.); return length(q - d * h) - dicke(a, b, f, h); }
float schnitt(vec3 q) { return 1.1 + .92 * q.x + .03 * q.z * q.z - q.y; }
float haar(vec3 q) { return max(oval(q - vec3(-.7, 1.3, 0.), vec3(5.5, 5.5, 4.85)), schnitt(q) * .7); }
float probe(vec3 k, vec2 v) { return step(k.z, dot(texture2D(karte, k.xy + v), vec4(1., 1. / 255., 1. / 65025., 0.))); }
float schatten(vec3 p, float weite) {
  vec3 k = lichtort(p) * .5 + .5; if (k.x < .01 || k.y < .01 || k.x > .99 || k.y > .99) return 1.; k.z -= .5 / kugel.w; vec2 w = vec2(weite / kugel.w * .5); float s = probe(k, vec2(0.));
  s += probe(k, w * vec2(.5, 0.)) + probe(k, w * vec2(-.5, 0.)) + probe(k, w * vec2(.25, .43)) + probe(k, w * vec2(-.25, .43)) + probe(k, w * vec2(.25, -.43)) + probe(k, w * vec2(-.25, -.43));
  s += probe(k, w * vec2(.92, .38)) + probe(k, w * vec2(.38, .92)) + probe(k, w * vec2(-.38, .92)) + probe(k, w * vec2(-.92, .38)) + probe(k, w * vec2(-.92, -.38)) + probe(k, w * vec2(-.38, -.92)) + probe(k, w * vec2(.38, -.92)) + probe(k, w * vec2(.92, -.38));
  return s / 15.;
}
void main() {
  vec3 p = ort, c = vec3(.85, .63, .49);
  if (sorte > 6.5 && sorte < 7.5) { if (schnitt(lage(p, 3)) > 0.) discard; c = vec3(.17, .11, .08); }
  if (ausLicht > .5) { float z = clamp(gl_FragCoord.z, 0., .9999); vec3 e = fract(z * vec3(1., 255., 65025.)); gl_FragColor = vec4(e.x - e.y / 255., e.y - e.z / 255., e.z, 1.); return; }
  if (sorte > 9.5) { vec2 m = abs(p.xz) - vec2(54., 21.); float a = clamp(.5 - (length(max(m, 0.)) + min(max(m.x, m.y), 0.) - 3.) / pixel, 0., 1.); gl_FragColor = vec4(vec3(.27, .31, .38) * mix(.45, 1., schatten(p, 2.6)), 1.) * a; return; }
  if (sorte > 8.5) {
    float f = 1., best = oval(lage(p, 0), vec3(5.4, 6.2, 7.3)), k = min(oval(lage(p, 1), vec3(4.7, 8.5, 7.)), oval(lage(p, 2), vec3(5.5, 9.4, 9.9))); if (k < best) { best = k; f = 2.; }
    for (int i = 0; i < ${KAPSELN}; i++) { k = kapsel(p, A[i], B[i], F[i]); if (k < best) { best = k; f = F[i]; } }
    vec3 q = lage(p, 3); k = min(oval(q - vec3(-.3, .9, 0.), vec3(5.5, 5.5, 4.6)), min(oval(q - vec3(1.3, -2.9, 0.), vec3(3.9, 3.7, 3.4)), length(q - vec3(5.2, -1.1, 0.)) - .75)); if (k < best) { best = k; f = 3.; }
    if (f > .5) c = vec3(.12, .13, .17);
    if (f > 1.5) c = vec3(.17, .4, .66);
    if (f > 2.5) {
      c = vec3(.85, .63, .49); if (haar(q) < .12) c = vec3(.17, .11, .08);
      vec2 auge = vec2(q.y - .2, abs(q.z) - 1.9); if (q.x > 2.5 && length(auge * vec2(1.3, 1.)) < .55) c = vec3(.1, .08, .08);
      if (q.x > 2.5 && abs(q.y - 1.5) < .28 && abs(abs(q.z) - 1.9) < 1.) c = vec3(.2, .13, .1);
      if (q.x > 2.5 && abs(q.y + 4.1) < .2 && abs(q.z) < 1.3) c = vec3(.62, .36, .3);
    }
    if (f > 3.5) c = vec3(.86, .87, .9);
  } else if (sorte < 6.) c = sorte < .5 ? vec3(.62, .64, .68) : sorte < 1.5 ? vec3(.2, .21, .24) : sorte < 2.5 ? vec3(.44, .2, .19) : sorte < 3.5 ? vec3(.55, .42, .3) : vec3(.2, .62, .33);
  vec3 n = normalize(normale); float an = max(dot(n, licht), 0.);
  float hell = an > 0. ? an * mix(.35, 1., schatten(p + n * .9, 1.4)) : 0.; float himmel = .5 + .5 * n.y; float kante = pow(1. - max(dot(n, -tief), 0.), 3.);
  gl_FragColor = vec4(pow(c * (.32 + .2 * himmel + .7 * hell) + kante * .09, vec3(.9)), 1.);
}`;

/** Netze aller Teile. Jede Ecke hat [Teil, Lage auf der Achse, Richtung nach außen], der Rest entsteht beim Zeichnen aus der Haltung. */
function netze() {
  const ecken = []; const dreiecke = [];
  const gitter = (teil, reihen, spalten, ecke) => {
    const n = ecken.length / 5;
    for (let i = 0; i < reihen; i++) for (let j = 0; j < spalten; j++) ecken.push(teil, ...ecke(i, j));
    for (let i = 0; i < reihen - 1; i++) for (let j = 0; j < spalten - 1; j++) { const a = n + i * spalten + j; dreiecke.push(a, a + 1, a + spalten, a + 1, a + spalten + 1, a + spalten); }
  };
  const rund = (w, j, n) => { const a = j / n * 2 * Math.PI; return [Math.cos(w) * Math.cos(a), Math.cos(w) * Math.sin(a), Math.sin(w)]; };
  for (let k = 0; k < KAPSELN; k++) gitter(k, 19, 19, (i, j) => i < 5 ? [0, ...rund((i / 5 - 1) * Math.PI / 2, j, 18)] : i > 13 ? [1, ...rund((i - 13) / 5 * Math.PI / 2, j, 18)] : [(i - 5) / 8, ...rund(0, j, 18)]);
  const kugeln = { 22: 24, 23: 28, 24: 28, 25: 28, 26: 20, 27: 12, 28: 12, 29: 12, 30: 28 };
  for (const [k, n] of Object.entries(kugeln)) gitter(Number(k), n / 2 + 1, n + 1, (i, j) => [0, ...rund((i / (n / 2) - 0.5) * Math.PI, j, n)]);
  const koerperzahl = dreiecke.length;
  // Stange: Deckel, gerundete Kante, Mantel, gerundete Kante, Deckel. Lage ±2 ist die Mitte des Deckels.
  const profil = [[-2, -90], [-1, -90], [-1, -45], [-1, 0], [1, 0], [1, 45], [1, 90], [2, 90]];
  for (let k = 0; k < STANGEN; k++) gitter(31 + k, 8, 29, (i, j) => { const [h, w] = profil[i]; const a = j / 28 * 2 * Math.PI; const c = Math.max(0.002, Math.cos(w * GRAD)); return [h, c * Math.cos(a), c * Math.sin(a), Math.sin(w * GRAD)]; });
  const stangenzahl = (dreiecke.length - koerperzahl) / STANGEN;
  // Polster und Kasten: eine Kugel, deren acht Viertel auseinandergezogen sind
  for (let k = 0; k < POLSTERZAHL; k++) gitter(41 + k, 10, 17, (r, j) => { const i = Math.min(7, Math.max(0, r - 1)); if (r !== i + 1) return [r ? 9 : 8, 0, r ? 1 : -1, 0]; const s = j % 16; const viertel = Math.floor(s / 4); const a = (viertel + (s % 4) / 3) * Math.PI / 2; const oben = i > 3 ? 1 : 0; const w = ((i % 4) / 3 - 1 + oben) * Math.PI / 2; return [viertel + oben * 4, Math.cos(w) * Math.cos(a), Math.sin(w), Math.cos(w) * Math.sin(a)]; });
  const polsterzahl = (dreiecke.length - koerperzahl - stangenzahl * STANGEN) / POLSTERZAHL;
  gitter(43, 2, 2, (i, j) => [0, i ? 58 : -58, 0, j ? 25 : -25]);
  return { ecken: new Float32Array(ecken), dreiecke: new Uint16Array(dreiecke), zahl: { koerper: koerperzahl, stange: stangenzahl, polster: polsterzahl } };
}

let gl; // null, wenn das Gerät kein WebGL kann
let orte; let zahl; let licht; let karte; // licht zeichnet in die Karte, in der die Schatten stehen
function bereit() {
  if (gl !== undefined) return gl;
  const c = document.createElement('canvas'); c.width = c.height = 16; gl = c.getContext('webgl', { alpha: true, antialias: true, preserveDrawingBuffer: true }) || null;
  if (!gl) return null;
  const prog = gl.createProgram();
  for (const [art, text] of [[gl.VERTEX_SHADER, ECKEN], [gl.FRAGMENT_SHADER, PUNKTE]]) { const s = gl.createShader(art); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(prog, s); }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error('Figur:', gl.getProgramInfoLog(prog), gl.getAttachedShaders(prog).map((s) => gl.getShaderInfoLog(s)).join(' ')); gl = null; return null; }
  gl.useProgram(prog); const netz = netze(); zahl = netz.zahl;
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, netz.ecken, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, netz.dreiecke, gl.STATIC_DRAW);
  for (const [name, n, ab] of [['teil', 1, 0], ['h', 1, 4], ['n', 3, 8]]) { const o = gl.getAttribLocation(prog, name); gl.enableVertexAttribArray(o); gl.vertexAttribPointer(o, n, gl.FLOAT, false, 20, ab); }
  orte = Object.fromEntries(['A', 'B', 'F', 'M', 'X', 'rechts', 'hoch', 'tief', 'licht', 'masse', 'S', 'T', 'K', 'L', 'pixel', 'blickhoehe', 'versatz', 'kugel', 'ausLicht'].map((n) => [n, gl.getUniformLocation(prog, n)]));
  karte = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, karte); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SCHATTEN, SCHATTEN, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  for (const [was, wert] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, was, wert);
  licht = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, licht); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, karte, 0);
  const tiefe = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, tiefe); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, SCHATTEN, SCHATTEN); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, tiefe);
  gl.enable(gl.DEPTH_TEST); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  // Nach längerer Zeit im Hintergrund kann das Handy den Grafikspeicher leeren. Dann beim nächsten Bild neu anfangen.
  c.addEventListener('webglcontextlost', () => { gl = undefined; });
  return gl;
}

/** Zeichnet mehrere Figuren nebeneinander in ein gemeinsames Bild und verteilt es dann. Das ist viel schneller als jede für sich. */
function zeichne(auftraege) {
  const g = gl.canvas; let x = 0; let y = 0; let spalte = 0; let breite = 0; let hoehe = 0;
  for (const a of auftraege) {
    const { width: b, height: h } = a.ziel; if (y && y + h > 2048) { x += spalte; y = 0; spalte = 0; }
    a.x = x; a.y = y; y += h; spalte = Math.max(spalte, b); breite = Math.max(breite, x + b); hoehe = Math.max(hoehe, y);
  }
  if (g.width < breite || g.height < hoehe || g.width * g.height > breite * hoehe * 3) { g.width = breite; g.height = hoehe; }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  for (const a of auftraege) male(a, [a.x, g.height - a.y - a.ziel.height, a.ziel.width, a.ziel.height]);
  for (const { ziel, x: links, y: oben } of auftraege) { const k = ziel.getContext('2d'); k.clearRect(0, 0, ziel.width, ziel.height); k.drawImage(g, links, oben, ziel.width, ziel.height, 0, 0, ziel.width, ziel.height); }
}

const kamera = (f, sicht) => {
  const dreh = (sicht ?? f.sicht ?? 26) * GRAD; const kipp = (f.boden ? 17 : 11) * GRAD;
  const rechts = [Math.cos(dreh), 0, -Math.sin(dreh)]; const tief = [-Math.sin(dreh) * Math.cos(kipp), -Math.sin(kipp), -Math.cos(dreh) * Math.cos(kipp)];
  return { rechts, tief, hoch: kreuz(rechts, tief), blickhoehe: f.mitte ?? (f.boden ? 24 : 49) };
};

/** Ausschnitt, in den die Figur samt Geräten während der ganzen Bewegung genau passt. */
const rahmen = new Map();
function rahmenVon(f) {
  if (rahmen.has(f)) return rahmen.get(f);
  const { rechts, hoch, blickhoehe } = kamera(f); const grenzen = [Infinity, -Infinity, Infinity, -Infinity];
  const dazu = (ort, radius) => { const o = plus(ort, [0, blickhoehe, 0], -1); [rechts, hoch].forEach((achse, i) => { const w = o[0] * achse[0] + o[1] * achse[1] + o[2] * achse[2]; grenzen[i * 2] = Math.min(grenzen[i * 2], w - radius); grenzen[i * 2 + 1] = Math.max(grenzen[i * 2 + 1], w + radius); }); };
  const n = f.teile ? f.teile.length : 1;
  for (let i = 0; i < n; i++) for (let j = 0; j < 20; j++) {
    const k = f.teile ? koerper(f.teile[i][2](j / 20)) : koerper(f.haltung(j / 20));
    for (const x of k.teile) { dazu(x[0], x[1]); dazu(x[2], x[3]); }
    dazu(k.mitten[3], 8);
    for (const x of geraete(f, k)) if (x.s) { dazu(x.s[0], x.s[2]); dazu(x.s[1], x.s[2]); } else for (const a of [-1, 1]) for (const b of [-1, 1]) dazu(plus(plus(x.k[0], [Math.cos(x.k[2]) * x.k[1][0], Math.sin(x.k[2]) * x.k[1][0], 0], a), [0, 0, x.k[1][2]], b), 1);
  }
  const [l, re, u, o] = grenzen; const e = { breite: (re - l) / 2 + 4, hoehe: (o - u) / 2 + 4, versatz: [(l + re) / 2, (u + o) / 2] };
  rahmen.set(f, e); return e;
}

function male({ ziel, f, t, anteil, sicht, nah }, fenster) {
  const b = ziel.width; const h = ziel.height;
  const k = stand(f, t, anteil); const { teile, becken, brust, kopf, mitten } = k; const dazu = geraete(f, k); const stangen = dazu.filter((x) => x.s).map((x) => x.s); const polster = dazu.filter((x) => x.k).map((x) => x.k);
  const { rechts, tief, hoch, blickhoehe } = kamera(f, sicht); const passend = nah && rahmenVon(f);
  const hoehe = passend ? Math.max(passend.hoehe, passend.breite * h / b) : f.hoehe ?? (f.boden ? 50 : 59);
  gl.uniform4fv(orte.A, teile.flatMap((x) => [...x[0], x[1]])); gl.uniform4fv(orte.B, teile.flatMap((x) => [...x[2], x[3]])); gl.uniform1fv(orte.F, teile.map((x) => x[4]));
  gl.uniform3fv(orte.M, mitten.flat()); gl.uniform3fv(orte.X, [becken, brust, kopf].flatMap((x) => [...x.f, ...x.u, ...x.q]));
  gl.uniform3fv(orte.rechts, rechts); gl.uniform3fv(orte.tief, tief); gl.uniform3fv(orte.hoch, hoch); gl.uniform2f(orte.versatz, ...(passend ? passend.versatz : [0, 0]));
  const punkte = [...teile.flatMap((x) => [x[0], x[2]]), mitten[3], ...stangen.flatMap((x) => [x[0], x[1]]), ...polster.flatMap((x) => [-1, 1].map((n) => plus(x[0], [Math.cos(x[2]) * x[1][0], Math.sin(x[2]) * x[1][0], x[1][2]], n)))]; const m = [0, 1, 2].map((i) => (Math.min(...punkte.map((p) => p[i])) + Math.max(...punkte.map((p) => p[i]))) / 2);
  gl.uniform4f(orte.kugel, ...m, Math.max(...punkte.map((p) => Math.hypot(...plus(p, m, -1)))) + (stangen.length ? 11 : 8));
  gl.uniform2f(orte.masse, hoehe * b / h, hoehe); if (stangen.length) { gl.uniform4fv(orte.S, stangen.flatMap((x) => [...x[0], x[2]])); gl.uniform4fv(orte.T, stangen.flatMap((x) => [...x[1], x[3]])); }
  if (polster.length) { gl.uniform4fv(orte.K, polster.flatMap((x) => [...x[0], x[2]])); gl.uniform4fv(orte.L, polster.flatMap((x) => [...x[1], x[3]])); }
  gl.uniform1f(orte.pixel, hoehe * 2 / h); gl.uniform1f(orte.blickhoehe, blickhoehe);
  gl.uniform3fv(orte.licht, eins([rechts[0] * -0.5 - tief[0] * 0.6, 1 - tief[1] * 0.6, rechts[2] * -0.5 - tief[2] * 0.6]));
  const dreiecke = (anzahl, ab) => { if (anzahl) gl.drawElements(gl.TRIANGLES, anzahl, gl.UNSIGNED_SHORT, ab * 2); }; const abPolster = zahl.koerper + zahl.stange * STANGEN;
  const alles = () => { dreiecke(zahl.koerper + zahl.stange * stangen.length, 0); dreiecke(zahl.polster * polster.length, abPolster); };
  // Erst von der Lampe aus, das ergibt die Schatten, dann aus der Sicht des Betrachters
  gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, licht); gl.viewport(0, 0, SCHATTEN, SCHATTEN); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.uniform1f(orte.ausLicht, 1); alles();
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, karte); gl.viewport(...fenster); gl.uniform1f(orte.ausLicht, 0); alles();
  gl.enable(gl.BLEND); dreiecke(6, abPolster + zahl.polster * POLSTERZAHL); gl.disable(gl.BLEND);
}

export const hatFigur = (name) => Object.hasOwn(FIGUREN, name);

/** Platz für die Figur als HTML. Gezeichnet wird, sobald figurenStarten() läuft. */
export const figur = (name) => hatFigur(name) ? `<canvas class="figur" data-figur="${name}" aria-hidden="true"></canvas>` : '';
export const figurNah = (name) => `<canvas class="figur" data-figur="${name}" data-nah aria-hidden="true"></canvas>`;

const feinheit = { klein: 1.75, gross: 1.75 }; let abstand = 33; // Bildpunkte je Punkt und mittlerer Abstand der Bilder in ms
const GRENZE = 420000; // so viele Bildpunkte hat die große Ansicht höchstens
let laeuft = false; let zuletzt = 0; const zeiten = {}; // wie weit jede Figur ist, damit sie nach einer Eingabe nicht von vorn beginnt
/** Bewegt alle sichtbaren Figuren auf der Seite und hört auf, wenn keine mehr da ist. */
export function figurenStarten(bewegt = true) {
  if (laeuft || !document.querySelector('canvas[data-figur]')) return;
  if (!bereit()) { document.querySelectorAll('canvas[data-figur]').forEach((c) => c.remove()); return; }
  laeuft = true; zuletzt = 0; requestAnimationFrame(bild);
  function bild(jetzt) {
    // Ist die große Ansicht offen, ruhen die Figuren dahinter
    const gross = document.querySelector('canvas[data-nah]'); const alle = gross ? [gross] : document.querySelectorAll('canvas[data-figur]'); const art = gross ? 'gross' : 'klein';
    if (!alle.length || !bereit()) { laeuft = false; return; }
    requestAnimationFrame(bild);
    // Etwa 30 Bilder pro Sekunde reichen und schonen den Akku
    if (jetzt - zuletzt < 30) return;
    // Ruckelt es auf einem langsamen Gerät, wird gröber gezeichnet
    if (zuletzt && jetzt - zuletzt < 500) { abstand += (jetzt - zuletzt - abstand) * 0.1; if (abstand > 55 && feinheit[art] > 1) { feinheit[art] -= 0.25; abstand = 33; } }
    const s = zuletzt ? Math.min(0.1, (jetzt - zuletzt) / 1000) : 0; zuletzt = jetzt; const auftraege = [];
    for (const c of alle) {
      const r = c.getBoundingClientRect(); if (!r.width || r.bottom < 0 || r.top > innerHeight) continue;
      const name = c.dataset.figur; const f = FIGUREN[name]; const neu = c.gezeigt !== name;
      if (neu) { c.gezeigt = name; c.zeit = bewegt ? zeiten[name] ?? 0 : (f.dauer || 0) * 0.45; }
      if (!neu && (!bewegt || c.dataset.halt)) continue;
      const d = Math.min(feinheit[art], devicePixelRatio || 1, gross ? Math.sqrt(GRENZE / (r.width * r.height)) : 9); const b = Math.round(r.width * d); const h = Math.round(r.height * d);
      if (c.width !== b || c.height !== h) { c.width = b; c.height = h; }
      c.zeit += s; if (bewegt) zeiten[name] = c.zeit; auftraege.push({ ziel: c, f, nah: Boolean(gross || c.closest('.figurknopf')), t: c.zeit, anteil: c.dataset.anteil ? Number(c.dataset.anteil) : undefined });
    }
    if (auftraege.length) zeichne(auftraege);
  }
}

/** Ein einzelnes Bild zu einem festen Zeitpunkt, zum Prüfen der Haltungen. */
export function figurBild(c, name, p, teil, sicht, nah) { const f = FIGUREN[name]; if (bereit()) zeichne([{ ziel: c, f, t: teil == null ? f.dauer * p : f.teile[teil][1] * p, anteil: teil == null ? undefined : (teil + 0.5) / f.teile.length, sicht, nah }]); }
