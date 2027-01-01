// Speicherung auf diesem Gerät (IndexedDB).
// Eindeutiger Name, weil sich alle Seiten unter corniw.github.io denselben Speicherbereich teilen.
const DB_NAME = 'corniw-training-app';
const LAEDEN = ['trainings', 'gewichte', 'zustand'];
let db;

export function oeffnen() {
  return new Promise((ok, nein) => {
    const r = indexedDB.open(DB_NAME, 2);
    r.onupgradeneeded = (e) => {
      // Nur ergänzen, nie löschen. Neue Versionen hängen weitere "if (e.oldVersion < n)" an.
      if (e.oldVersion < 1) {
        r.result.createObjectStore('trainings', { keyPath: 'id' });
        r.result.createObjectStore('gewichte', { keyPath: 'datum' });
        r.result.createObjectStore('zustand');
      }
      if (e.oldVersion < 2) r.result.createObjectStore('fotos', { keyPath: 'id' });
    };
    r.onsuccess = () => { db = r.result; db.onversionchange = () => db.close(); ok(); };
    r.onerror = () => nein(r.error);
    r.onblocked = () => nein(new Error('Die App ist noch in einem anderen Fenster offen. Schließ es und lade neu.'));
  });
}

function schreiben(fn, laeden = LAEDEN) {
  return new Promise((ok, nein) => {
    const t = db.transaction(laeden, 'readwrite');
    t.oncomplete = () => ok();
    t.onerror = () => nein(t.error);
    t.onabort = () => nein(t.error || new Error('Speichern abgebrochen'));
    try { fn(t); } catch (e) { t.abort(); nein(e); }
  });
}

export function allesLesen() {
  return new Promise((ok, nein) => {
    const t = db.transaction(LAEDEN);
    const a = t.objectStore('trainings').getAll();
    const b = t.objectStore('gewichte').getAll();
    const p = t.objectStore('zustand').get('programm');
    const e = t.objectStore('zustand').get('einstellungen');
    const aenderungen = t.objectStore('zustand').get('planAenderungen');
    const ziele = t.objectStore('zustand').get('ziele');
    const abgleich = t.objectStore('zustand').get('abgleich');
    t.oncomplete = () => ok({ abgleich: abgleich.result || null, ziele: ziele.result || [], planAenderungen: aenderungen.result || [], trainings: a.result, gewichte: b.result, programm: p.result, einstellungen: e.result });
    t.onerror = () => nein(t.error);
  });
}

export const trainingSpeichern = (x) => schreiben((t) => t.objectStore('trainings').put(x));
export const trainingUndProgramm = (x, p) => schreiben((t) => { t.objectStore('trainings').put(x); t.objectStore('zustand').put(p, 'programm'); });
export const trainingLoeschen = (id) => schreiben((t) => t.objectStore('trainings').delete(id));
export const gewichtSpeichern = (x) => schreiben((t) => t.objectStore('gewichte').put(x));
export const gewichtLoeschen = (d) => schreiben((t) => t.objectStore('gewichte').delete(d));
export const zustandSpeichern = (k, v) => schreiben((t) => t.objectStore('zustand').put(v, k));

/** Speichert eine Einheit, ohne parallele Änderungen an anderen Einheiten zu überschreiben. */
export async function planEinheitSpeichern(aenderung) {
  let neu;
  await schreiben((t) => {
    const laden = t.objectStore('zustand');
    const lesen = laden.get('planAenderungen');
    lesen.onsuccess = () => {
      neu = (lesen.result || []).filter((x) => x.block !== aenderung.block || x.einheit !== aenderung.einheit);
      neu.push(aenderung);
      laden.put(neu, 'planAenderungen');
    };
  });
  return neu;
}

export async function zielAendern(id, ziel) {
  let ziele;
  await schreiben((t) => {
    const laden = t.objectStore('zustand');
    const lesen = laden.get('ziele');
    lesen.onsuccess = () => {
      ziele = (lesen.result || []).filter((x) => x.id !== id);
      if (ziel) ziele.push(ziel);
      laden.put(ziele, 'ziele');
    };
  });
  return ziele;
}

export function fotosLesen() {
  return new Promise((ok, nein) => {
    const t = db.transaction('fotos');
    const r = t.objectStore('fotos').getAll();
    t.oncomplete = () => ok(r.result);
    t.onabort = () => nein(t.error);
    t.onerror = () => nein(t.error);
  });
}

export const fotoSpeichern = (foto) => schreiben((t) => t.objectStore('fotos').add(foto), ['fotos']);
export const fotoLoeschen = (id) => schreiben((t) => t.objectStore('fotos').delete(id), ['fotos']);

export function zielVorlageLaden(vorlage) {
  return schreiben((t) => {
    const laden = t.objectStore('zustand');
    const ziele = laden.get('ziele');
    const einst = laden.get('einstellungen');
    ziele.onsuccess = () => {
      const vorhanden = ziele.result || [];
      const ids = new Set(vorhanden.map((x) => x.id));
      laden.put([...vorhanden, ...vorlage.ziele.filter((x) => !ids.has(x.id))], 'ziele');
    };
    einst.onsuccess = () => laden.put({ ...einst.result, ernaehrung: vorlage.einstellungen.ernaehrung }, 'einstellungen');
  }, ['zustand']);
}

/** Ersetzt alles in einem Schritt. Geht etwas schief, bleibt der alte Stand erhalten. */
export const allesErsetzen = (d, fotosLoeschen = false) => schreiben((t) => {
  if (fotosLoeschen) t.objectStore('fotos').clear();
  for (const l of LAEDEN) t.objectStore(l).clear();
  for (const x of d.trainings) t.objectStore('trainings').put(x);
  for (const x of d.gewichte) t.objectStore('gewichte').put(x);
  if (d.ziele?.length) t.objectStore('zustand').put(d.ziele, 'ziele');
  if (d.planAenderungen?.length) t.objectStore('zustand').put(d.planAenderungen, 'planAenderungen');
  if (d.programm) t.objectStore('zustand').put(d.programm, 'programm');
  if (d.einstellungen) t.objectStore('zustand').put(d.einstellungen, 'einstellungen');
}, fotosLoeschen ? [...LAEDEN, 'fotos'] : LAEDEN);

/** Übernimmt fremde Änderungen und den Stand des Abgleichs in einem Schritt. Schreibt nur, was sich geändert hat. */
export const abgleichSpeichern = (alt, neu, abgleich) => schreiben((t) => {
  for (const [feld, kennung] of [['trainings', 'id'], ['gewichte', 'datum']]) {
    if (alt[feld] === neu[feld]) continue;
    const laden = t.objectStore(feld); const vorher = new Map(alt[feld].map((x) => [x[kennung], x]));
    for (const x of neu[feld]) { if (vorher.get(x[kennung]) !== x) laden.put(x); vorher.delete(x[kennung]); }
    for (const k of vorher.keys()) laden.delete(k);
  }
  for (const k of ['ziele', 'planAenderungen', 'programm', 'einstellungen']) if (alt[k] !== neu[k]) t.objectStore('zustand').put(neu[k], k);
  t.objectStore('zustand').put(abgleich, 'abgleich');
});
