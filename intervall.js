// Ablauf des Intervalltrainings. Reine Funktionen, kein Bezug zur Oberfläche.

/** Übungen ohne Geräte, über den ganzen Körper verteilt. */
export const UEBUNGEN = [
  'Kniebeugen', 'Liegestütze', 'Ausfallschritte im Wechsel', 'Bergsteiger', 'Beckenheben', 'Unterarmstütz',
  'Hampelmänner', 'Rückenstrecker in Bauchlage', 'Burpees', 'Trizepsstütz am Stuhl', 'Kniehebelauf', 'Fahrrad-Crunches',
];

/** Fertige Einheiten zum spontanen Starten. Sie gehören nicht zum Trainingsplan. */
export const EINHEITEN = [
  {
    id: 'hiit', name: 'HIIT Ganzkörper', aktiv: 40, pause: 20, runden: 2, rundenpause: 20,
    uebungen: [
      'Locker laufen, Arme öffnen und schließen', 'Burpees', 'Schattenboxen', 'Skater-Ausfallschritte', 'Kniebeugen, links und rechts verlagern',
      'Gehen in der Hocke', 'Enge Liegestütze', 'Arme vorn öffnen und schließen', 'Arme seitlich heben und senken', 'Bauchlage, Beine im Wechsel heben',
      'Bauchlage, Arme nach vorn und hinten', 'Rückenlage, Hand zum anderen Fuß', 'Klappmesser mit angezogenen Knien', 'Bergsteiger', 'Stütz mit weit gestreckten Armen',
    ],
  },
];

export const VORLAGEN = [[30, 30], [40, 20], [45, 15], [20, 10]];
export const VORLAUF = 10;
export const STANDARD_INTERVALL = { aktiv: 30, pause: 30, runden: 3, rundenpause: 60, uebungen: UEBUNGEN.slice(0, 8), eigene: [] };

const GRENZEN = { aktiv: [5, 600], pause: [0, 600], runden: [1, 50], rundenpause: [0, 600] };

/** Hält einen Wert in seinem erlaubten Bereich. */
export const begrenze = (k, n) => Math.min(GRENZEN[k][1], Math.max(GRENZEN[k][0], Math.round(n)));

export function pruefeIntervall(c) {
  const namen = (x) => Array.isArray(x) && x.length <= 40 && x.every((n) => typeof n === 'string' && n.trim() && n.length <= 80);
  return Boolean(c) && Object.entries(GRENZEN).every(([k, [a, b]]) => Number.isInteger(c[k]) && c[k] >= a && c[k] <= b) && namen(c.uebungen) && namen(c.eigene);
}

/** Alle Abschnitte in Sekunden. Ohne Übungen ist jede Runde ein Intervall. Nach dem letzten Intervall folgt keine Pause. */
export function abschnitte(c) {
  const liste = c.uebungen.length ? c.uebungen : [''];
  const erg = [{ art: 'vor', s: VORLAUF, runde: 1, nr: 1, name: liste[0] }];
  for (let r = 1; r <= c.runden; r++) {
    liste.forEach((name, i) => {
      erg.push({ art: 'aktiv', s: c.aktiv, runde: r, nr: i + 1, name });
      const ende = i === liste.length - 1;
      if (ende && r === c.runden) return;
      const rundenwechsel = ende && liste.length > 1;
      const s = rundenwechsel ? c.rundenpause : c.pause;
      if (s > 0) erg.push({ art: rundenwechsel ? 'rundenpause' : 'pause', s, runde: ende ? r + 1 : r, nr: ende ? 1 : i + 2, name: liste[ende ? 0 : i + 1] });
    });
  }
  return erg;
}

export const gesamt = (a) => a.reduce((n, x) => n + x.s, 0);

/** Abschnitt zu einem Zeitpunkt in ms. null, wenn alles vorbei ist. */
export function stelle(a, ms) {
  let bis = 0;
  for (let i = 0; i < a.length; i++) {
    bis += a[i].s * 1000;
    if (ms < bis) return { i, rest: Math.ceil((bis - ms) / 1000) };
  }
  return null;
}

/** Beginn eines Abschnitts in ms. */
export const beginn = (a, i) => gesamt(a.slice(0, i)) * 1000;

/** Belastungszeit in Sekunden bis zu einem Zeitpunkt. */
export function aktivZeit(a, ms) {
  let von = 0; let n = 0;
  for (const x of a) { if (x.art === 'aktiv') n += Math.max(0, Math.min(x.s * 1000, ms - von)); von += x.s * 1000; }
  return Math.round(n / 1000);
}
