// Regeln für Programmablauf und Vorschläge. Reine Funktionen, kein Bezug zur Oberfläche.

import { pruefeIntervall } from './intervall.js';

export const DELOAD_POS = 5;

// ---------- Programm ----------

export function neuesProgramm() {
  return { runde: 0, pos: 1, variante: 'normal', erledigt: [], wid: 1, vorWid: null, blockId: 1, frageVariante: false, letzteAntwortPause: null };
}

/** Fortlaufende Wochennummer, wie sie in der App angezeigt wird. */
export const wochenNummer = (p) => p.runde * 5 + p.pos;

/** Planwoche, aus der die Satzzahlen kommen. */
export function satzWoche(p) {
  if (p.runde === 0) return p.pos;
  if (p.runde >= 2 && p.variante === 'spaet') return [7, 8, 9, 9, 10][p.pos - 1];
  return 5 + p.pos;
}

/** Planwoche, aus der die Zielreserve kommt. */
export const reserveWoche = (p) => (p.runde === 0 ? p.pos : 5 + p.pos);

export const istDeload = (p) => p.pos === DELOAD_POS;

export const planBlock = (plan, p) => plan.bloecke[p.runde === 0 ? 0 : 1];

export function naechsteEinheit(plan, p) {
  return plan.einheiten_reihenfolge.find((id) => !p.erledigt.includes(id));
}

/** Einheit abhaken und bei Bedarf in die nächste Woche oder den nächsten Block wechseln. */
export function einheitErledigt(plan, p, einheitId) {
  const n = structuredClone(p);
  if (!n.erledigt.includes(einheitId)) n.erledigt.push(einheitId);
  if (n.erledigt.length < plan.einheiten_reihenfolge.length) return n;
  n.erledigt = [];
  n.vorWid = n.wid;
  n.wid += 1;
  if (n.pos < DELOAD_POS) { n.pos += 1; return n; }
  n.pos = 1;
  n.runde += 1;
  n.blockId += 1;
  n.variante = 'normal';
  n.frageVariante = n.runde >= 2;
  return n;
}

export function wocheWiederholen(p) {
  return { ...structuredClone(p), erledigt: [], wid: p.wid + 1, vorWid: null };
}

export function blockNeuStarten(p) {
  return { ...structuredClone(p), erledigt: [], pos: 1, wid: p.wid + 1, vorWid: null, blockId: p.blockId + 1 };
}

export function deloadVorziehen(p) {
  return { ...structuredClone(p), erledigt: [], pos: DELOAD_POS, wid: p.wid + 1, vorWid: p.wid };
}

export function programmSetzen(p, runde, pos, erledigt) {
  const n = { ...structuredClone(p), runde, pos, erledigt, wid: p.wid + 1, vorWid: null, blockId: p.blockId + 1, variante: 'normal' };
  n.frageVariante = runde >= 2 && pos === 1;
  return n;
}

// ---------- Hilfen ----------

export const arbeitssaetze = (u) => (u.saetze || []).filter((s) => !s.warm && s.wdh > 0);

export const mittel = (a) => a.reduce((x, y) => x + y, 0) / a.length;

/** Geschätzte Maximalkraft. Nur für Sätze mit Gewicht und ohne Band. */
export function maxkraft(s) {
  if (!(s.kg > 0) || s.band) return null;
  return s.kg * (1 + (s.wdh + (s.res ?? 0)) / 30);
}

export function besteMaxkraft(u) {
  if (u.geraet === 'klimmzug') return null; // Körpergewicht fehlt, Zusatzgewicht allein sagt nichts aus
  const w = arbeitssaetze(u).map(maxkraft).filter((x) => x != null);
  return w.length ? Math.max(...w) : null;
}

export function zielReserve(plan, p, uebung, ablagen) {
  const [a, b] = plan.zielreserve_je_woche[String(reserveWoche(p))];
  if (uebung.braucht_ablagen && !ablagen) return [Math.max(2, a), Math.max(2, b)];
  return [a, b];
}

/** Alle einstellbaren Langhantelgewichte. Ohne Angaben zu Scheiben: Schritte von 2,5 kg. */
export function langhantelGewichte(einst) {
  const st = einst.stange;
  const vorrat = (einst.scheiben || []).filter((s) => s.kg > 0 && s.anzahl >= 2);
  const summen = new Set([0]);
  if (!vorrat.length) {
    for (let i = 1; i <= 160; i++) summen.add(i * 1.25);
  } else {
    for (const s of vorrat) {
      const paare = Math.min(10, Math.floor(s.anzahl / 2));
      for (const x of [...summen]) for (let i = 1; i <= paare; i++) summen.add(Math.round((x + i * s.kg) * 1000) / 1000);
    }
  }
  return [...summen].map((x) => Math.round((st + 2 * x) * 1000) / 1000).sort((a, b) => a - b);
}

function hantelStufen(einst) {
  const s = einst.khSprung > 0 ? einst.khSprung : 2;
  return { ab: (x) => Math.max(s, Math.floor(x / s + 1e-6) * s), hoch: (x) => Math.floor(x / s + 1e-6) * s + s };
}

const abrunden = (liste, x) => liste.filter((g) => g <= x + 1e-6).pop() ?? liste[0];

/** Scheiben je Seite für ein Gewicht, größte zuerst. null, wenn nicht einstellbar. */
export function scheibenJeSeite(kg, einst) {
  let rest = (kg - einst.stange) / 2;
  if (rest < -1e-6) return null;
  const vorrat = (einst.scheiben || []).filter((s) => s.kg > 0 && s.anzahl >= 2).sort((a, b) => b.kg - a.kg);
  if (!vorrat.length) return null;
  const such = (i, r) => {
    if (r < 1e-6) return [];
    if (i >= vorrat.length) return null;
    const max = Math.min(Math.floor(vorrat[i].anzahl / 2), Math.floor(r / vorrat[i].kg + 1e-6));
    for (let n = max; n >= 0; n--) {
      const t = such(i + 1, r - n * vorrat[i].kg);
      if (t) return [...Array(n).fill(vorrat[i].kg), ...t];
    }
    return null;
  };
  return such(0, rest);
}

// ---------- Leistung ----------

/**
 * Leistung einer Übung: 'besser' | 'ziel' | 'knapp' | 'schwaecher' | null (keine Einschätzung).
 * letzte = dieselbe Übung aus dem letzten Training, das kein Deload war.
 */
export function leistungUebung(u, letzte) {
  const s = arbeitssaetze(u);
  if (!s.length || !letzte || !arbeitssaetze(letzte).length) return null;
  const e = besteMaxkraft(u);
  const v = besteMaxkraft(letzte);
  if (e != null && v != null) {
    if (e < v * 0.97) return 'schwaecher';
  } else if (e == null && v == null) {
    const gleich = (x) => `${x.band || ''}|${x.kg || 0}`;
    const wert = (liste) => Math.max(...liste.map((x) => x.wdh + (x.res ?? 0)));
    const vergleich = arbeitssaetze(letzte).filter((x) => gleich(x) === gleich(s[0]));
    const jetzt = s.filter((x) => gleich(x) === gleich(s[0]));
    if (vergleich.length && wert(jetzt) < wert(vergleich) * 0.97) return 'schwaecher';
  }
  const [lo, hi] = u.reserve;
  if (s.some((x) => x.wdh < u.wdh[0] || (x.res ?? lo) < lo)) return 'knapp';
  if (mittel(s.map((x) => x.res ?? lo)) >= hi + 1) return 'besser';
  return 'ziel';
}

const RANG = ['besser', 'ziel', 'knapp', 'schwaecher'];
export const schlechtere = (a, b) => (a == null ? b : b == null ? a : RANG[Math.max(RANG.indexOf(a), RANG.indexOf(b))]);

/** Letzte fertige Übung vor einem Zeitpunkt, gleiche Einheit, ohne Deload. */
export function verlaufUebung(trainings, uebungId, einheitId, vor = Infinity) {
  return trainings
    .filter((t) => t.status === 'fertig' && !t.deload && t.start < vor && (!einheitId || t.einheit === einheitId))
    .sort((a, b) => b.start - a.start)
    .map((t) => ({ t, u: t.uebungen.find((x) => x.id === uebungId && arbeitssaetze(x).length) }))
    .filter((x) => x.u);
}

export function leistungenTraining(t, trainings) {
  const erg = {};
  if (t.deload) return erg;
  for (const u of t.uebungen) {
    const letzte = verlaufUebung(trainings.filter((x) => x.id !== t.id), u.id, t.einheit, t.start)[0];
    // Zu Beginn eines Blocks ändern sich Reserve und Wiederholungen, ein Vergleich wäre irreführend
    if (letzte && letzte.t.blockId !== t.blockId) continue;
    const l = leistungUebung(u, letzte?.u);
    if (l) erg[u.muskel] = schlechtere(erg[u.muskel], l);
  }
  return { ...erg, ...(t.leistungManuell || {}) };
}

// ---------- Sätze ----------

/**
 * Entscheidung je Muskel für die nächste Woche: 'plan' | 'plus' | 'gleich'.
 * kater: 'keiner' | 'weg' | 'da' | null
 */
export function satzEntscheidung(kater, leistung) {
  if (leistung === 'schwaecher') return 'plan'; // die halbierte Einheit wird getrennt behandelt
  if (leistung === 'knapp' || kater === 'da') return 'gleich';
  if (kater === 'keiner' && leistung === 'besser') return 'plus';
  return 'plan';
}

const KATER = ['keiner', 'weg', 'da'];
export const schlimmererKater = (a, b) => (a == null ? b : b == null ? a : KATER[Math.max(KATER.indexOf(a), KATER.indexOf(b))]);

const nachZeit = (a, b) => a.start - b.start;
const hatMuskel = (t, m) => t.uebungen.some((u) => u.muskel === m && arbeitssaetze(u).length);

/** Bewertung eines Muskels für die Vorwoche. Kater wird jeweils zu Beginn der folgenden Einheit erfasst. */
export function wochenBewertung(trainings, p, muskel, katerJetzt) {
  if (p.vorWid == null || p.pos === 1) return null;
  const fertig = trainings.filter((t) => t.status === 'fertig').sort(nachZeit);
  const vor = fertig.filter((t) => t.wid === p.vorWid && hatMuskel(t, muskel));
  if (!vor.length) return null;
  const diese = fertig.filter((t) => t.wid === p.wid && t.uebungen.some((u) => u.muskel === muskel));
  let kater = null;
  vor.slice(1).forEach((t) => { kater = schlimmererKater(kater, t.kater?.[muskel]); });
  kater = schlimmererKater(kater, diese.length ? diese[0].kater?.[muskel] : katerJetzt);
  let leistung = null;
  vor.forEach((t) => { leistung = schlechtere(leistung, t.leistung?.[muskel]); });
  return { kater, leistung, entscheidung: satzEntscheidung(kater, leistung) };
}

/** Wochensätze eines Muskels laut Plan. */
export function planSaetzeWoche(plan, p, muskel) {
  const w = String(satzWoche(p));
  return planBlock(plan, p).einheiten.flatMap((e) => e.uebungen).filter((u) => u.muskel === muskel).reduce((n, u) => n + u.saetze[w], 0);
}

function ersteUebung(plan, p, muskel) {
  for (const id of plan.einheiten_reihenfolge) {
    const e = planBlock(plan, p).einheiten.find((x) => x.id === id);
    const u = e.uebungen.find((x) => x.muskel === muskel);
    if (u) return { einheit: id, uebung: u.id };
  }
  return null;
}

/** Sätze für eine Einheit. Ergebnis je Übung: { plan, basis, soll, grund, halb }. */
export function saetzeFuerEinheit(plan, p, einheitId, trainings, kater = {}) {
  const w = String(satzWoche(p));
  const einheit = planBlock(plan, p).einheiten.find((e) => e.id === einheitId);
  const fertig = trainings.filter((t) => t.status === 'fertig').sort(nachZeit);
  const erg = {};
  for (const u of einheit.uebungen) {
    const geplant = u.saetze[w];
    const r = { plan: geplant, basis: geplant, soll: geplant, grund: 'Wie im Plan.', halb: false };
    erg[u.id] = r;
    if (istDeload(p)) { r.grund = 'Erholungswoche: wenige Sätze, viel Reserve.'; continue; }
    const b = wochenBewertung(trainings, p, u.muskel, kater[u.muskel]);
    if (b?.entscheidung === 'plus') {
      const e = ersteUebung(plan, p, u.muskel);
      const max = plan.richtwerte_wochensaetze[u.muskel]?.maximum_bei_2_einheiten ?? Infinity;
      if (e.einheit === einheitId && e.uebung === u.id && planSaetzeWoche(plan, p, u.muskel) + 1 <= max) {
        r.basis = r.soll = geplant + 1;
        r.grund = 'Ein Satz mehr: kein Muskelkater und letzte Woche besser als geplant.';
      }
    } else if (b?.entscheidung === 'gleich') {
      const alt = fertig.filter((t) => t.wid === p.vorWid && t.einheit === einheitId).pop()?.uebungen.find((x) => x.id === u.id);
      if (alt?.basis && alt.basis < geplant) {
        r.basis = r.soll = alt.basis;
        r.grund = b.leistung === 'knapp' ? 'Gleich viele Sätze wie letzte Woche, weil es zuletzt knapp war.' : 'Gleich viele Sätze wie letzte Woche, weil der Muskelkater noch da war.';
      }
    }
    // Nach einem schwächeren Training: genau eine Einheit mit halben Sätzen
    const letzte = fertig.filter((t) => hatMuskel(t, u.muskel)).pop();
    if (letzte && !letzte.deload && letzte.leistung?.[u.muskel] === 'schwaecher' && !(letzte.halb || []).includes(u.muskel)) {
      r.soll = Math.ceil(r.basis / 2);
      r.halb = true;
      r.grund = 'Halbe Sätze: Du warst zuletzt schwächer. Danach geht es normal weiter.';
    }
  }
  return erg;
}

/** Muskeln, die in dieser Programmwoche schwächer waren. Ab drei wird der Deload angeboten. */
export function schwacheMuskeln(trainings, wid) {
  const m = new Set();
  for (const t of trainings) if (t.status === 'fertig' && t.wid === wid) for (const [k, v] of Object.entries(t.leistung || {})) if (v === 'schwaecher') m.add(k);
  return [...m];
}

// ---------- Gewicht ----------

const ERSTES_MAL = 'Wähl ein Gewicht, bei dem du im Bereich landest und die Zielreserve übrig bleibt. Lieber zu leicht.';

function verfehlt(u) {
  const s = arbeitssaetze(u);
  return s.some((x) => x.wdh < u.wdh[0] || (x.res ?? u.reserve[0]) < u.reserve[0]);
}
const arbeitsgewicht = (u) => Math.max(0, ...arbeitssaetze(u).map((s) => s.kg || 0));

/**
 * Vorschlag für Gewicht, Band und Wiederholungen.
 * u: { id, geraet, wdh, reserve }, ctx: { trainings, einheit, deload, blockId, einst, vor }
 * Ergebnis: { kg, band, wdh, grund, schaetzung }
 */
export function gewichtsVorschlag(u, ctx) {
  const { trainings, einst } = ctx;
  const [lo, hi] = u.wdh;
  const stangen = u.geraet === 'langhantel' ? langhantelGewichte(einst) : null;
  const stufen = hantelStufen(einst);
  const ab = (x) => (stangen ? abrunden(stangen, x) : u.geraet === 'kurzhantel' ? stufen.ab(x) : Math.floor(x / 2.5 + 1e-6) * 2.5);
  const verlauf = verlaufUebung(trainings, u.id, ctx.einheit, ctx.vor);
  const leer = { kg: null, band: null, wdh: null, grund: '', schaetzung: false };

  if (ctx.deload) {
    const imBlock = verlauf.filter((x) => x.t.blockId === ctx.blockId).pop() || verlauf[0];
    if (!imBlock) return { ...leer, grund: ERSTES_MAL };
    const s = arbeitssaetze(imBlock.u)[0];
    return { ...leer, kg: s.kg ?? null, band: s.band ?? null, wdh: lo, grund: 'Erholungswoche: Gewicht aus der ersten Woche des Blocks.' };
  }

  if (!verlauf.length) {
    const andere = verlaufUebung(trainings, u.id, null, ctx.vor)[0];
    if (!andere) return { ...leer, grund: u.geraet === 'klimmzug' ? 'Wähl ein Band, mit dem du im Bereich landest und die Zielreserve übrig bleibt.' : u.geraet === 'ohne_oder_zusatzgewicht' ? 'Starte ohne Zusatzgewicht und lass die Zielreserve übrig.' : ERSTES_MAL };
    return neuerBereich(andere.u, 'aus einer anderen Einheit');
  }

  const letzte = verlauf[0].u;
  const s = arbeitssaetze(letzte);
  if (letzte.schmerz) return { ...leer, kg: s[0].kg ?? null, band: s[0].band ?? null, wdh: lo, grund: 'Zuletzt Schmerz: keine Steigerung. Ersetz die Übung lieber und lass anhaltenden Schmerz ärztlich abklären.' };
  if (letzte.wdh[0] !== lo || letzte.wdh[1] !== hi) return neuerBereich(letzte, 'mit dem alten Wiederholungsbereich');

  if (u.reserve[0] > letzte.reserve[1]) return neuerBereich(letzte, 'aus dem letzten Block, mit mehr Reserve');

  const kg = arbeitsgewicht(letzte);
  const minWdh = Math.min(...s.map((x) => x.wdh));
  const resMittel = mittel(s.map((x) => x.res ?? letzte.reserve[0]));
  const vielReserve = resMittel >= letzte.reserve[1] + 2;
  const fehl = verfehlt(letzte);
  const mehrWdh = Math.min(hi, minWdh + (vielReserve ? 2 : 1));

  if (u.geraet === 'klimmzug') {
    const baender = einst.baender || []; // stark -> leicht
    const band = s[s.length - 1].band || null;
    const i = baender.findIndex((b) => b.id === band);
    if (fehl) {
      const fehl2 = verlauf[1] && verfehlt(verlauf[1].u) && (arbeitssaetze(verlauf[1].u).at(-1).band || null) === band;
      const staerker = band ? baender[i - 1] : baender.at(-1);
      if (fehl2 && staerker && !(kg > 0)) return { ...leer, band: staerker.id, wdh: lo, grund: 'Zweimal verfehlt: Nimm mehr Bandhilfe.' };
      return { ...leer, kg: kg || null, band, wdh: Math.max(lo, minWdh), grund: 'Gleiche Hilfe wie zuletzt, weil Bereich oder Reserve nicht gepasst haben.' };
    }
    if (minWdh >= hi) {
      if (band) {
        const leichter = i >= 0 ? baender[i + 1] : undefined;
        return { ...leer, band: leichter?.id ?? null, wdh: lo, grund: `Alle Sätze mit mindestens ${hi} Wiederholungen: ${leichter ? 'Nimm das nächstleichtere Band.' : 'Versuch es ohne Band.'}` };
      }
      return { ...leer, kg: kg + 2.5, wdh: lo, grund: `Alle Sätze mit mindestens ${hi} Wiederholungen: 2,5 kg Zusatzgewicht mehr.` };
    }
    return { ...leer, kg: kg || null, band, wdh: mehrWdh, grund: 'Gleiche Hilfe, ein bis zwei Wiederholungen mehr.' };
  }

  if (fehl) {
    const v = verlauf[1]?.u;
    if (kg > 0 && v && verfehlt(v) && arbeitsgewicht(v) === kg) {
      let neu = ab(kg * 0.95);
      if (neu >= kg) neu = ab(kg - 0.01);
      if (neu < kg) return { ...leer, kg: neu, wdh: lo, grund: 'Zweimal hintereinander verfehlt: etwas weniger Gewicht.' };
    }
    return { ...leer, kg: kg || null, wdh: Math.max(lo, minWdh), grund: 'Gleiches Gewicht, weil Bereich oder Reserve nicht gepasst haben.' };
  }

  if (u.geraet === 'langhantel') {
    if (!(kg > 0)) return { ...leer, grund: ERSTES_MAL };
    const ziel = kg + (vielReserve ? 5 : 2.5);
    let neu = abrunden(stangen, ziel);
    if (neu <= kg) neu = stangen.find((g) => g > kg) ?? kg;
    if (neu <= kg) return { ...leer, kg, wdh: mehrWdh, grund: 'Mehr Gewicht lässt sich mit deinen Scheiben nicht einstellen. Mach ein bis zwei Wiederholungen mehr.' };
    if (neu - kg > 5) return { ...leer, kg, wdh: mehrWdh, grund: 'Der nächste Scheibensprung wäre zu groß. Mach ein bis zwei Wiederholungen mehr.' };
    return { ...leer, kg: neu, wdh: Math.max(lo, minWdh), grund: vielReserve ? 'Viel Reserve übrig: größerer Sprung nach oben.' : 'Alle Sätze haben gepasst: etwas mehr Gewicht.' };
  }

  if (u.geraet === 'kurzhantel') {
    if (!(kg > 0)) return { ...leer, wdh: mehrWdh, grund: 'Trag beim nächsten Mal auch das Gewicht ein.' };
    if (minWdh >= hi) {
      const wochen = new Set(verlauf.filter((x) => arbeitsgewicht(x.u) === kg).map((x) => x.t.wid)).size;
      if (wochen >= 2) return { ...leer, kg: stufen.hoch(kg), wdh: lo, grund: 'Oberes Ende in allen Sätzen erreicht: nächste Hantelstufe.' };
      return { ...leer, kg, wdh: hi, grund: 'Oberes Ende erreicht. Bestätige das Gewicht noch eine Woche, dann kommt die nächste Stufe.' };
    }
    return { ...leer, kg, wdh: mehrWdh, grund: 'Gleiches Gewicht, ein bis zwei Wiederholungen mehr.' };
  }

  if (minWdh >= hi) return { ...leer, kg: kg + 2.5, wdh: lo, grund: 'Oberes Ende in allen Sätzen erreicht: 2,5 kg mehr Zusatzgewicht.' };
  return { ...leer, kg: kg || null, wdh: mehrWdh, grund: 'Ein bis zwei Wiederholungen mehr.' };

  function neuerBereich(alt, woher) {
    const e = besteMaxkraft(alt);
    if (e == null) {
      const x = arbeitssaetze(alt).at(-1);
      const gleich = alt.wdh[0] === lo && alt.wdh[1] === hi;
      const w = gleich ? Math.max(lo, Math.min(hi, x.wdh + (x.res ?? 0) - u.reserve[1])) : lo;
      return { ...leer, kg: x.kg || null, band: x.band ?? null, wdh: w, grund: `Start mit den Werten ${woher}.` };
    }
    const mitte = Math.round((lo + hi) / 2);
    return { ...leer, kg: ab(e / (1 + (mitte + u.reserve[1]) / 30)), wdh: mitte, schaetzung: true, grund: `Geschätzt aus deinen Werten ${woher}. Passt es nicht, ändere es.` };
  }
}

// ---------- Körpergewicht ----------

export function montag(datum) {
  const d = new Date(`${datum}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return isoTag(d);
}
export const isoTag = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function wochenMittel(gewichte) {
  const m = new Map();
  for (const g of gewichte) { const k = montag(g.datum); if (!m.has(k)) m.set(k, []); m.get(k).push(g.kg); }
  return [...m].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([woche, w]) => ({ woche, kg: mittel(w), n: w.length }));
}

/**
 * Das laufende Ziel einer Art mit seinen Zwischenzielen, nach Termin sortiert. Gibt es kein laufendes, kommt das letzte beendete.
 * Tests gelten für alle Stufen. ids nennt auch Einträge mit gleichem Termin, von denen nur der neueste zählt.
 */
export function zielStufen(ziele, art, heute) {
  const alle = ziele.filter((x) => x.art === art).sort((a, b) => a.bis.localeCompare(b.bis) || (a.geaendert ?? 0) - (b.geaendert ?? 0));
  const offen = alle.filter((x) => x.bis >= heute);
  const starts = new Set((offen.length ? offen : alle.slice(-1)).map((x) => x.von));
  const gruppe = alle.filter((x) => starts.has(x.von));
  const tests = [...new Map([...gruppe].sort((a, b) => (a.geaendert ?? 0) - (b.geaendert ?? 0)).flatMap((x) => x.tests).map((t) => [t.tag, t])).values()].sort((a, b) => a.tag.localeCompare(b.tag));
  return [...new Map(gruppe.map((x) => [x.bis, x])).values()].map((x) => ({ ...x, tests, ids: gruppe.filter((y) => y.bis === x.bis).map((y) => y.id) }));
}

const wochenZwischen = (a, b) => (Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 6048e5;
/** Abnahme in kg pro Woche vom Start bis zum Ziel. Negativ beim Zunehmen. */
export const stufenTempo = (stufen) => (stufen[0].start - stufen.at(-1).ziel) / wochenZwischen(stufen[0].von, stufen.at(-1).bis);
/** Tempo des laufenden Gewichtsziels oder null. */
export function zielTempo(ziele, heute) {
  const stufen = zielStufen(ziele, 'gewicht', heute);
  return stufen.length && stufen.at(-1).bis >= heute ? stufenTempo(stufen) : null;
}
/** Gespeichert wird weiter 3 oder 6 Monate, damit ältere Sicherungen und Geräte das Ziel lesen können. */
export const zielMonate = (von, bis) => (zielDatum(von) && bis > zielTermin(von, 4) ? 6 : 3);

/** Prüft ein Ziel mit Zwischenzielen. Ergebnis: Hinweis für das Formular oder ''. */
export function pruefeStufen(stufen) {
  if (!stufen.every(pruefeZiel)) return 'Prüf deine Werte und Daten. Jedes Datum muss nach dem Start liegen und jedes Ziel vom Startwert abweichen.';
  const punkte = [{ bis: stufen[0].von, ziel: stufen[0].start }, ...stufen];
  const richtung = Math.sign(stufen.at(-1).ziel - stufen[0].start);
  for (let i = 1; i < punkte.length; i++) {
    const a = punkte[i - 1], b = punkte[i];
    if (b.bis <= a.bis || Math.sign(b.ziel - a.ziel) !== richtung) return 'Das Zwischenziel muss zwischen Start und Ziel liegen, beim Wert und beim Datum.';
    const tempo = (a.ziel - b.ziel) / wochenZwischen(a.bis, b.bis);
    if (stufen[0].art === 'gewicht' && tempo > 0.75) return `Von ${a.ziel.toLocaleString('de-DE')} auf ${b.ziel.toLocaleString('de-DE')} kg wären es ${tempo.toLocaleString('de-DE', { maximumFractionDigits: 2 })} kg pro Woche. Nimm ein späteres Datum oder ein höheres Gewicht, höchstens 0,75 kg pro Woche.`;
  }
  return '';
}

/** Gewichtspfad vom Start über die Zwischenziele bis zum Ziel. */
export function gewichtSoll(ziele, heute) {
  const stufen = zielStufen(ziele, 'gewicht', heute);
  if (!stufen.length) return { punkte: [], heute: null };
  const { von } = stufen[0];
  const punkte = [{ datum: von, kg: stufen[0].start }, ...stufen.map((x) => ({ datum: x.bis, kg: x.ziel }))];
  const i = punkte.findIndex((p) => p.datum >= heute);
  if (i < 0 || heute < von) return { punkte, heute: null };
  if (punkte[i].datum === heute) return { punkte, heute: punkte[i].kg };
  const a = punkte[i - 1], b = punkte[i];
  const zeit = (tag) => Date.parse(`${tag}T12:00:00Z`);
  const anteil = (zeit(heute) - zeit(a.datum)) / (zeit(b.datum) - zeit(a.datum));
  return { punkte, heute: a.kg + (b.kg - a.kg) * anteil };
}

/** Veränderung pro Woche in kg und Prozent. null, solange zu wenig gemessen wurde. */
export function gewichtsTrend(gewichte) {
  const w = wochenMittel(gewichte).filter((x) => x.n >= 3).slice(-2);
  if (w.length < 2) return null;
  const wochen = Math.round((new Date(`${w[1].woche}T12:00:00`) - new Date(`${w[0].woche}T12:00:00`)) / 6048e5);
  const kg = (w[1].kg - w[0].kg) / wochen;
  return { kg, prozent: (kg / w[0].kg) * 100 };
}

// ---------- Daten prüfen und zusammenführen ----------

export function pruefeErnaehrung(p) {
  return p && ['m', 'w'].includes(p.formel) && Number.isInteger(p.alter) && zahl(p.alter, 18, 100)
    && zahl(p.groesse, 120, 230) && zahl(p.gewicht, 40, 350) && [1.4, 1.55, 1.7, 1.9].includes(p.aktivitaet)
    && zahl(p.kgProWoche, 0, 0.75) && zielDatum(p.seit)
    && (p.kcal == null || zahl(p.kcal, 1500, 6000)) && (p.eiweiss == null || zahl(p.eiweiss, 30, 300));
}

export function ernaehrungsZiele(profil, kg) {
  if (!kg || !profil) return null;
  const grundumsatz = 10 * kg + 6.25 * profil.groesse - 5 * profil.alter + (profil.formel === 'm' ? 5 : -161);
  const energie = grundumsatz * profil.aktivitaet - profil.kgProWoche * 1100;
  return { kcal: Math.max(1500, Math.round(energie / 50) * 50), eiweiss: Math.round(kg * 1.6 / 5) * 5 };
}

export function kalorienAnpassung(profil, gewichte, kcal, heute = isoTag(new Date())) {
  if (!profil || !kcal || !profil.kgProWoche) return null;
  const aktuelleWoche = montag(heute);
  const wochen = wochenMittel(gewichte)
    .filter((w) => w.woche < aktuelleWoche && w.woche >= profil.seit && w.n >= 3).slice(-3);
  if (wochen.length < 3) return null;
  const d = (w) => Date.parse(`${w.woche}T12:00:00Z`);
  if (Math.round((d(wochen[2]) - d(wochen[0])) / 6048e5) !== 2
    || Math.round((Date.parse(`${aktuelleWoche}T12:00:00Z`) - d(wochen[2])) / 6048e5) !== 1) return null;
  const tempo = (wochen[0].kg - wochen[2].kg) / 2;
  const delta = tempo - profil.kgProWoche;
  if (Math.abs(delta) < 0.25) return null;
  const neu = Math.max(1500, kcal + Math.sign(delta) * 100);
  return neu === kcal ? null : { kcal: neu, tempo };
}

export const FORMAT = 4;
const MIGRATIONEN = {
  1: (d) => ({ ...d, format: 2, planAenderungen: [] }),
  2: (d) => ({ ...d, format: 3, ziele: [] }),
  3: (d) => ({ ...d, format: 4 }), // neu: Einträge mit Status 'intervall'
};

export const ZIEL_ARTEN = {
  gewicht: 'Körpergewicht',
  trainings: 'Abgeschlossene Trainings',
  klimmzuege: 'Klimmzüge ohne Band und Zusatzgewicht',
  liegestuetze: 'Liegestütze',
};

const zielDatum = (tag) => {
  if (typeof tag !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(tag)) return false;
  const d = new Date(`${tag}T12:00:00`);
  return Number.isFinite(+d) && isoTag(d) === tag;
};

export function pruefeZiel(ziel) {
  if (!ziel || !text(ziel.id, 80) || !ziel.id || ![3, 6].includes(ziel.monate)
    || !Object.hasOwn(ZIEL_ARTEN, ziel.art) || !zielDatum(ziel.von) || !zielDatum(ziel.bis) || ziel.bis <= ziel.von) return false;
  const gewicht = ziel.art === 'gewicht';
  const wert = (x) => gewicht ? zahl(x, 20, 400) : Number.isInteger(x) && zahl(x, 0, 1000);
  return wert(ziel.start) && wert(ziel.ziel) && (gewicht ? ziel.ziel !== ziel.start : ziel.ziel > ziel.start)
    && (ziel.art !== 'trainings' || ziel.start === 0)
    && Array.isArray(ziel.tests) && ziel.tests.every((t) => t && zielDatum(t.tag) && wert(t.wert));
}

export function zielTermin(von, monate) {
  const d = new Date(`${von}T12:00:00`);
  const tag = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + monate);
  d.setDate(Math.min(tag, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return isoTag(d);
}

export function zielFortschritt(ziel, trainings, gewichte, heute = isoTag(new Date())) {
  const imZeitraum = (tag) => tag >= ziel.von && tag <= ziel.bis && tag <= heute;
  let stand;
  if (ziel.art === 'gewicht') {
    stand = wochenMittel(gewichte.filter((g) => imZeitraum(g.datum))).filter((w) => w.n >= 3).at(-1)?.kg ?? null;
  } else {
    const fertig = trainings.filter((t) => t.status === 'fertig' && imZeitraum(isoTag(new Date(t.ende ?? t.start))));
    if (ziel.art === 'trainings') {
      stand = fertig.length;
    } else {
      const tests = ziel.tests.filter((t) => imZeitraum(t.tag)).map((t) => t.wert);
      if (ziel.art === 'klimmzuege') {
        for (const t of fertig) for (const u of t.uebungen) {
          if (u.geraet !== 'klimmzug') continue;
          for (const s of arbeitssaetze(u)) if (!s.band && !s.kg) tests.push(s.wdh);
        }
      }
      stand = tests.length ? Math.max(...tests) : null;
    }
  }
  const anteil = stand == null ? 0 : (stand - ziel.start) / (ziel.ziel - ziel.start);
  return { stand, prozent: Math.floor(Math.max(0, Math.min(1, anteil)) * 100), erreicht: anteil >= 1 };
}


export const PLAN_GERAETE = {
  langhantel: 'Langhantel', kurzhantel: 'Kurzhantel', klimmzug: 'Klimmzug mit Bandoption',
  ohne_oder_zusatzgewicht: 'Körpergewicht oder Zusatzgewicht',
};

export function mitPlanAenderungen(original, aenderungen) {
  const plan = structuredClone(original);
  for (const { block, einheit, uebungen } of aenderungen) {
    plan.bloecke[block - 1].einheiten.find((e) => e.id === einheit).uebungen = structuredClone(uebungen);
  }
  return plan;
}

export function pruefePlanAenderungen(aenderungen, original) {
  const schluessel = new Set();
  const ganz = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
  const spanne = (x, min, max) => Array.isArray(x) && x.length === 2
    && x.every((n) => ganz(n, min, max)) && x[0] <= x[1];
  const muskeln = new Set(original.bloecke.flatMap((b) => b.einheiten.flatMap((e) => e.uebungen.map((u) => u.muskel))));
  if (!Array.isArray(aenderungen)) return false;
  return aenderungen.every((x) => {
    const block = original.bloecke.find((b) => b.nr === x?.block);
    if (!block?.einheiten.some((e) => e.id === x.einheit)) return false;
    const k = `${x.block}:${x.einheit}`;
    if (schluessel.has(k)) return false;
    schluessel.add(k);
    const ids = new Set();
    return Array.isArray(x.uebungen) && x.uebungen.length > 0 && x.uebungen.every((u) => {
      if (!u || !/^[a-z0-9_:-]{1,120}$/.test(u.id) || ids.has(u.id)) return false;
      ids.add(u.id);
      return text(u.name, 120) && u.name.trim() && muskeln.has(u.muskel) && Object.hasOwn(PLAN_GERAETE, u.geraet)
        && spanne(u.wdh, 1, 1000) && spanne(u.pause_sekunden, 0, 3600)
        && typeof u.je_seite === 'boolean' && typeof u.braucht_ablagen === 'boolean'
        && text(u.hinweis, 1000) && block.wochen.every((w) => ganz(u.saetze?.[w], 1, 49));
    });
  });
}


export function migrieren(d) {
  let x = d;
  while (x.format < FORMAT) x = MIGRATIONEN[x.format](x);
  return x;
}

const zahl = (x, min, max) => typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max;
const text = (x, max = 300) => typeof x === 'string' && x.length <= max;
const intervallOk = (x) => x && zahl(x.aktiv, 1, 600) && zahl(x.pause, 0, 600) && zahl(x.runden, 1, 50) && zahl(x.aktivZeit, 0, 1e6) && Array.isArray(x.uebungen) && x.uebungen.every((n) => text(n, 80));
const paar = (x) => Array.isArray(x) && x.length === 2 && x.every((n) => zahl(n, 0, 10000));

/** Prüft eine Importdatei. Wirft einen Fehler mit verständlichem Text. */
export function pruefeImport(roh, originalPlan) {
  const nein = (t) => { throw new Error(t); };
  if (!roh || typeof roh !== 'object' || roh.app !== 'corniw-training') nein('Das ist keine Sicherung dieser App.');
  if (!Number.isInteger(roh.format) || roh.format < 1) nein('Die Version der Sicherung fehlt.');
  if (roh.format > FORMAT) nein('Die Sicherung stammt aus einer neueren App-Version. Aktualisiere zuerst die App.');
  const d = migrieren(roh);
  if (!Array.isArray(d.trainings) || !Array.isArray(d.gewichte)) nein('Die Sicherung ist unvollständig.');
  if (!pruefePlanAenderungen(d.planAenderungen, originalPlan)) nein('Der angepasste Plan in der Sicherung ist beschädigt. Es wurde nichts geändert.');
  if (!Array.isArray(d.ziele) || !d.ziele.every(pruefeZiel) || new Set(d.ziele.map((z) => z.id)).size !== d.ziele.length) {
    nein('Die Ziele in der Sicherung sind beschädigt. Es wurde nichts geändert.');
  }
  const ids = new Set();
  for (const t of d.trainings) {
    const ok = t && text(t.id, 80) && !ids.has(t.id) && zahl(t.start, 0, 9e15) && (t.ende == null || zahl(t.ende, 0, 9e15)) && text(t.einheit, 40) && text(t.einheitName, 80)
      && ['laufend', 'fertig', 'uebersprungen', 'intervall'].includes(t.status) && (t.status !== 'intervall' || intervallOk(t.intervall)) && zahl(t.wid, 0, 1e6) && zahl(t.blockId, 0, 1e6) && zahl(t.woche, 1, 1e4) && Array.isArray(t.uebungen)
      && t.uebungen.every((u) => u && text(u.id, 120) && text(u.name, 120) && text(u.muskel, 60) && text(u.geraet, 40) && paar(u.wdh) && paar(u.reserve) && paar(u.pause) && zahl(u.soll, 0, 50)
        && (u.notiz == null || text(u.notiz, 2000)) && Array.isArray(u.saetze)
        && u.saetze.every((s) => s && zahl(s.wdh, 0, 1000) && (s.kg == null || zahl(s.kg, 0, 1000)) && (s.res == null || zahl(s.res, 0, 50)) && (s.band == null || text(s.band, 80))));
    const planSaetzeOk = t?.planSaetze == null || (Array.isArray(t.planSaetze)
      && t.planSaetze.every((u) => u && text(u.muskel, 60) && zahl(u.saetze, 1, 49)));
    if (!ok || !planSaetzeOk) nein('Ein Training in der Sicherung ist beschädigt. Es wurde nichts geändert.');
    ids.add(t.id);
  }
  for (const g of d.gewichte) if (!g || !/^\d{4}-\d\d-\d\d$/.test(g.datum) || !zahl(g.kg, 20, 400)) nein('Ein Gewichtseintrag in der Sicherung ist beschädigt. Es wurde nichts geändert.');
  const p = d.programm;
  if (!p || !zahl(p.runde, 0, 500) || !zahl(p.pos, 1, 5) || !zahl(p.wid, 1, 1e6) || !zahl(p.blockId, 1, 1e6) || !Array.isArray(p.erledigt) || !p.erledigt.every((x) => text(x, 40))) nein('Der Programmstand in der Sicherung ist beschädigt. Es wurde nichts geändert.');
  const e = d.einstellungen;
  if (!e || typeof e !== 'object' || !zahl(e.stange, 0, 100) || !Array.isArray(e.scheiben) || !e.scheiben.every((s) => s && zahl(s.kg, 0, 100) && zahl(s.anzahl, 0, 100))
    || !Array.isArray(e.baender) || !e.baender.every((b) => b && text(b.id, 80) && text(b.name, 80))) nein('Die Einstellungen in der Sicherung sind beschädigt. Es wurde nichts geändert.');
  if (e.intervall != null && !pruefeIntervall(e.intervall)) nein('Die Einstellungen für das Intervalltraining in der Sicherung sind beschädigt.');
  if (e.ernaehrung != null && !pruefeErnaehrung(e.ernaehrung)) nein('Die Ernährungseinstellungen in der Sicherung sind beschädigt.');
  return d;
}

/** Führt zwei Datenstände zusammen, ohne Doppelte. Bei gleicher Kennung gewinnt die neuere Fassung. */
export function zusammenfuehren(hier, neu) {
  const misch = (a, b, schluessel) => {
    const m = new Map(a.map((x) => [x[schluessel], x]));
    for (const x of b) { const alt = m.get(x[schluessel]); if (!alt || (x.geaendert || 0) > (alt.geaendert || 0)) m.set(x[schluessel], x); }
    return [...m.values()];
  };
  let trainings = misch(hier.trainings, neu.trainings, 'id');
  const laufend = trainings.filter((t) => t.status === 'laufend').sort((a, b) => b.start - a.start);
  // Höchstens ein offenes Training behalten: das auf diesem Gerät, sonst das neueste
  const bleibt = laufend.find((t) => hier.trainings.some((x) => x.id === t.id)) || laufend[0];
  trainings = trainings.filter((t) => t.status !== 'laufend' || t === bleibt);
  const letzter = (d) => Math.max(0, ...d.trainings.filter((t) => t.status !== 'intervall').map((t) => t.start));
  const neuer = letzter(neu) > letzter(hier) ? neu : hier;
  const baender = [...hier.einstellungen.baender];
  for (const b of neu.einstellungen.baender) if (!baender.some((x) => x.id === b.id)) baender.push(b);
  const planAenderungen = new Map((neu.planAenderungen || []).map((x) => [`${x.block}:${x.einheit}`, x]));
  for (const x of hier.planAenderungen || []) planAenderungen.set(`${x.block}:${x.einheit}`, x);
  return { trainings, ziele: misch(hier.ziele || [], neu.ziele || [], 'id'), planAenderungen: [...planAenderungen.values()], gewichte: misch(hier.gewichte, neu.gewichte, 'datum'), programm: neuer.programm, einstellungen: hier.trainings.length ? { ...hier.einstellungen, baender, ernaehrung: hier.einstellungen.ernaehrung ?? neu.einstellungen.ernaehrung } : { ...hier.einstellungen, ...neu.einstellungen } };
}

export function csv(trainings, baender) {
  const f = (x) => {
    if (x == null) return '';
    if (typeof x === 'number') return String(x).replace('.', ',');
    let t = String(x);
    if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`; // Formeln in Excel verhindern
    return /[";\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
  };
  const z = [['Datum', 'Woche', 'Einheit', 'Übung', 'Muskel', 'Satz', 'Aufwärmsatz', 'Gewicht kg', 'Band', 'Wiederholungen', 'Reserve', 'Notiz']];
  for (const t of trainings.filter((x) => x.status === 'fertig').sort(nachZeit)) for (const u of t.uebungen) u.saetze.forEach((s, i) => z.push([isoTag(new Date(t.start)), t.woche, t.einheitName, u.name, u.muskel, i + 1, s.warm ? 'ja' : 'nein', s.kg, baender.find((b) => b.id === s.band)?.name ?? s.band, s.wdh, s.res, i ? '' : u.notiz]));
  return '\ufeff' + z.map((r) => r.map(f).join(';')).join('\r\n');
}

// ---------- Gewichtsdiagramm ----------

const TAG_MS = 864e5;
/** Gezeigter Zeitraum. Am Anfang beginnt er mit dem ersten Wert, später läuft er mit und lässt rechts etwas Platz nach vorn. */
export function zeitfenster(art, erster, letzter, bezug) {
  const tage = { monat: 30, quartal: 91 }[art];
  if (!tage) return erster === letzter ? { x0: erster - TAG_MS, x1: letzter + TAG_MS } : { x0: erster, x1: letzter };
  const x0 = Math.max(erster, bezug - tage * 0.87 * TAG_MS);
  return { x0, x1: x0 + tage * TAG_MS };
}

/** Punkte im Zeitraum. Bei einer Linie kommen die Schnittstellen am Rand dazu, damit sie nicht abreißt. */
export function zuschneiden(punkte, x0, x1, linie) {
  const aus = [];
  punkte.forEach((p, i) => {
    const q = punkte[i - 1];
    if (linie && q) for (const x of [x0, x1]) if (q.x < x && p.x > x) aus.push({ x, y: q.y + (p.y - q.y) * (x - q.x) / (p.x - q.x), rand: true });
    if (p.x >= x0 && p.x <= x1) aus.push(p);
  });
  return aus;
}

/** Glatte Werte für die senkrechte Achse, höchstens sieben. */
export function achse(y0, y1) {
  const luft = Math.max((y1 - y0) * 0.06, 0.2);
  for (const s of [0.5, 1, 2, 5, 10, 20, 50]) {
    const a = Math.floor((y0 - luft) / s); const b = Math.ceil((y1 + luft) / s);
    if (b - a <= 6) return Array.from({ length: b - a + 1 }, (_, i) => (a + i) * s);
  }
  return [y0 - luft, y1 + luft];
}
