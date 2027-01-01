// Abgleich mit der eigenen Google-Tabelle. Reine Funktionen, dazu der Aufruf des Skripts.
// Jeder Eintrag wird einzeln abgeglichen. „basis“ merkt sich, was beim letzten Abgleich auf beiden Seiten gleich war.

import * as R from './regeln.js';

/** Gilt nur für dieses Gerät und wird nicht übertragen. */
const NUR_HIER = ['design', 'ton', 'lautlos', 'vibration', 'wach', 'letzterExport'];
const ADRESSE = /^https:\/\/script\.google\.com\/(?:a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec$/;

export const neuerSchluessel = () => [...crypto.getRandomValues(new Uint8Array(24))].map((x) => x.toString(16).padStart(2, '0')).join('');

/** Liest Adresse oder Verbindungscode (Adresse#Schlüssel). */
export function leseVerbindung(text, eigener) {
  const [url, schluessel = eigener] = String(text).trim().split('#');
  return ADRESSE.test(url) && /^[0-9a-f]{48}$/.test(schluessel || '') ? { url, schluessel } : null;
}

const sortiert = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
function geteilt(e) { const x = { ...e }; for (const k of NUR_HIER) delete x[k]; return sortiert(x); }

/** Alle Einträge als Kennung → Text. Ein laufendes Training bleibt bis zum Ende auf dem Gerät. */
export function eintraege(S) {
  const m = new Map();
  for (const t of S.trainings) if (t.status !== 'laufend') m.set(`t:${t.id}`, JSON.stringify(t));
  for (const g of S.gewichte) m.set(`g:${g.datum}`, JSON.stringify(g));
  for (const x of S.ziele) m.set(`z:${x.id}`, JSON.stringify(x));
  for (const x of S.planAenderungen) m.set(`p:${x.block}:${x.einheit}`, JSON.stringify(x));
  m.set('programm', JSON.stringify(S.programm));
  m.set('einstellungen', JSON.stringify(geteilt(S.einstellungen)));
  return m;
}

/** Kurze Prüfsumme, damit „basis“ klein bleibt. */
function summe(s) {
  let a = 0xdeadbeef; let b = 0x41c6ce57;
  for (let i = 0; i < s.length; i += 1) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
// Bei Programm und Einstellungen wird Feld für Feld verglichen, deshalb bleibt dort der ganze Text
const merken = (k, v) => (k === 'programm' || k === 'einstellungen' ? v : summe(v));

/** Was sich hier seit dem letzten Abgleich geändert hat. */
export function aenderungen(S, basis) {
  const hier = eintraege(S); const aus = [];
  for (const [k, v] of hier) if (basis[k] !== merken(k, v)) aus.push({ k, v });
  for (const k of Object.keys(basis)) if (!hier.has(k)) aus.push({ k, geloescht: true });
  return aus;
}
export function basisNach(basis, gesendet) {
  const n = { ...basis };
  for (const x of gesendet) if (x.geloescht) delete n[x.k]; else n[x.k] = merken(x.k, x.v);
  return n;
}

const letztes = (S, ohne = new Set()) => Math.max(0, ...S.trainings.filter((t) => t.status === 'fertig' || t.status === 'uebersprungen').filter((t) => !ohne.has(t.id)).map((t) => t.start));

function mischeProgramm(hier, dort, erstes, plan) {
  if (erstes) return erstes.hierZuletzt >= erstes.dortZuletzt && erstes.hierZuletzt ? hier : dort;
  if (hier.wid !== dort.wid) return hier.wid > dort.wid ? hier : dort;
  if (hier.runde !== dort.runde || hier.pos !== dort.pos) return hier;
  let p = hier;
  for (const id of dort.erledigt) if (p.wid === hier.wid && !p.erledigt.includes(id)) p = R.einheitErledigt(plan, p, id);
  return p;
}
function mischeEinstellungen(hier, dort, basis, hatTrainings) {
  if (!basis) {
    if (!hatTrainings) return { ...hier, ...dort };
    const baender = [...hier.baender, ...(dort.baender || []).filter((b) => !hier.baender.some((x) => x.id === b.id))];
    return { ...dort, ...hier, baender, ernaehrung: hier.ernaehrung ?? dort.ernaehrung };
  }
  const alt = JSON.parse(basis); const n = { ...dort };
  for (const k of Object.keys(hier)) if (JSON.stringify(hier[k]) !== JSON.stringify(alt[k]) || !(k in dort)) n[k] = hier[k];
  return n;
}

/**
 * Arbeitet fremde Änderungen ein, ohne S zu verändern.
 * Haben beide Seiten denselben Eintrag geändert, gewinnt die neuere Fassung. Eine Änderung schlägt eine Löschung.
 */
export function einarbeiten(S, basis, neu, originalPlan) {
  if (neu.some((x) => x.format > R.FORMAT)) throw new Error('Ein anderes Gerät nutzt schon eine neuere App-Version. Aktualisiere die App hier auch.');
  const plan = originalPlan; const hier = eintraege(S); const b = { ...basis }; const erstesMal = !Object.keys(basis).length;
  const setzen = new Map(); // Kennung → Objekt oder null für gelöscht
  const fremdeTrainings = neu.filter((x) => x.k.startsWith('t:') && !x.geloescht).map((x) => JSON.parse(x.v));
  const zeiten = erstesMal && { hierZuletzt: letztes(S), dortZuletzt: letztes({ trainings: fremdeTrainings }) };
  for (const x of neu) {
    const mein = hier.get(x.k); const geaendert = mein === undefined ? x.k in basis : basis[x.k] !== merken(x.k, mein);
    if (x.geloescht) {
      const behalten = mein !== undefined && geaendert && !(erstesMal && x.k.startsWith('t:'));
      if (mein !== undefined && !behalten) setzen.set(x.k, null);
      delete b[x.k];
      continue;
    }
    b[x.k] = merken(x.k, x.v);
    if (x.v === mein) continue;
    const dort = JSON.parse(x.v);
    if (mein === undefined || !geaendert) { setzen.set(x.k, dort); continue; }
    const meins = JSON.parse(mein);
    if (x.k === 'programm') setzen.set(x.k, mischeProgramm(meins, dort, zeiten, plan));
    else if (x.k === 'einstellungen') setzen.set(x.k, mischeEinstellungen(meins, dort, basis[x.k], S.trainings.length > 0));
    else if ((dort.geaendert || 0) > (meins.geaendert || 0)) setzen.set(x.k, dort);
  }
  const n = { ...S };
  const liste = (art, feld, kennung) => {
    const m = new Map(S[feld].map((y) => [`${art}:${kennung(y)}`, y])); let anders = false;
    for (const [k, v] of setzen) if (k.startsWith(`${art}:`)) { anders = true; if (v) m.set(k, v); else m.delete(k); }
    if (anders) n[feld] = [...m.values()];
  };
  liste('t', 'trainings', (t) => t.id); liste('g', 'gewichte', (g) => g.datum); liste('z', 'ziele', (y) => y.id); liste('p', 'planAenderungen', (y) => `${y.block}:${y.einheit}`);
  if (setzen.has('programm')) n.programm = setzen.get('programm');
  if (setzen.has('einstellungen')) n.einstellungen = { ...S.einstellungen, ...setzen.get('einstellungen') };
  for (const [k, v] of setzen) if (v && /^[tgz]:/.test(k) && k.slice(2) !== (v.id ?? v.datum)) throw new Error('Die Google-Tabelle enthält einen beschädigten Eintrag.');
  // Gleiche Prüfung wie beim Laden einer Sicherung, auf einer Kopie
  try { R.pruefeImport(structuredClone({ app: 'corniw-training', format: R.FORMAT, ...n, trainings: n.trainings.filter((t) => t.status !== 'laufend') }), originalPlan); } catch { throw new Error('Die Google-Tabelle enthält einen beschädigten Eintrag. Auf diesem Gerät wurde nichts geändert.'); }
  return { S: n, basis: b, anders: setzen.size };
}

const FEHLER = { schluessel: 'Der Schlüssel passt nicht zum Skript in der Google-Tabelle.', besetzt: 'Die Google-Tabelle ist gerade beschäftigt. Versuch es gleich noch einmal.', gross: 'Ein Eintrag ist zu groß für die Google-Tabelle.', skript: 'Das Skript in der Google-Tabelle meldet einen Fehler.' };

export async function rufe(verbindung, daten) {
  let r;
  const stopp = new AbortController(); const uhr = setTimeout(() => stopp.abort(), 45000);
  try {
    // Ohne eigene Kopfzeilen, sonst lehnt Google die Anfrage ab. Der Schlüssel steht nicht in der Adresse.
    r = await fetch(verbindung.url, { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', signal: stopp.signal, body: JSON.stringify({ schluessel: verbindung.schluessel, format: R.FORMAT, ...daten }) });
    const a = JSON.parse(await r.text());
    if (a.fehler) { const f = new Error(FEHLER[a.fehler] || 'Der Abgleich hat nicht geklappt.'); f.klar = true; throw f; }
    if (!Number.isInteger(a.stand) || !Array.isArray(a.neu) || typeof a.tabelle !== 'string') throw new Error('Antwort unvollständig');
    return a;
  } catch (e) {
    if (e.klar) throw e;
    throw new Error('Die Google-Tabelle ist nicht erreichbar. Prüfe die Internetverbindung und ob beim Skript „Jeder“ Zugriff hat.');
  } finally { clearTimeout(uhr); }
}
