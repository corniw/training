// Speicherung nur auf diesem Gerät (IndexedDB).
// Eindeutiger Name, weil sich alle Seiten unter corniw.github.io denselben Speicherbereich teilen.
const DB_NAME = 'corniw-training-app';
const LAEDEN = ['trainings', 'gewichte', 'zustand'];
let db;

export function oeffnen() {
  return new Promise((ok, nein) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = (e) => {
      // Nur ergänzen, nie löschen. Neue Versionen hängen weitere "if (e.oldVersion < n)" an.
      if (e.oldVersion < 1) {
        r.result.createObjectStore('trainings', { keyPath: 'id' });
        r.result.createObjectStore('gewichte', { keyPath: 'datum' });
        r.result.createObjectStore('zustand');
      }
    };
    r.onsuccess = () => { db = r.result; db.onversionchange = () => db.close(); ok(); };
    r.onerror = () => nein(r.error);
    r.onblocked = () => nein(new Error('Die App ist noch in einem anderen Fenster offen. Schließ es und lade neu.'));
  });
}

function schreiben(fn) {
  return new Promise((ok, nein) => {
    const t = db.transaction(LAEDEN, 'readwrite');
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
    t.oncomplete = () => ok({ trainings: a.result, gewichte: b.result, programm: p.result, einstellungen: e.result });
    t.onerror = () => nein(t.error);
  });
}

export const trainingSpeichern = (x) => schreiben((t) => t.objectStore('trainings').put(x));
export const trainingUndProgramm = (x, p) => schreiben((t) => { t.objectStore('trainings').put(x); t.objectStore('zustand').put(p, 'programm'); });
export const trainingLoeschen = (id) => schreiben((t) => t.objectStore('trainings').delete(id));
export const gewichtSpeichern = (x) => schreiben((t) => t.objectStore('gewichte').put(x));
export const gewichtLoeschen = (d) => schreiben((t) => t.objectStore('gewichte').delete(d));
export const zustandSpeichern = (k, v) => schreiben((t) => t.objectStore('zustand').put(v, k));

/** Ersetzt alles in einem Schritt. Geht etwas schief, bleibt der alte Stand erhalten. */
export const allesErsetzen = (d) => schreiben((t) => {
  for (const l of LAEDEN) t.objectStore(l).clear();
  for (const x of d.trainings) t.objectStore('trainings').put(x);
  for (const x of d.gewichte) t.objectStore('gewichte').put(x);
  if (d.programm) t.objectStore('zustand').put(d.programm, 'programm');
  if (d.einstellungen) t.objectStore('zustand').put(d.einstellungen, 'einstellungen');
});
