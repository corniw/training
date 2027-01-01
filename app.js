import * as R from './regeln.js';
import * as DB from './speicher.js';
import * as I from './intervall.js';
import * as A from './abgleich.js';

const VERSION = '1.6.2';
const STANDARD = { ablagen: false, stange: 20, scheiben: [], khSprung: 2, baender: [], ton: true, lautlos: true, vibration: true, wach: true, design: 'dunkel', groesse: null, startgewicht: null, eiweiss: null, letzterExport: null };
const TAG = 864e5;

let originalPlan;
let plan;
let S; // { trainings, gewichte, programm, einstellungen }
let ansicht = { tab: 'heute' };
let offen = null; // Index der aufgeklappten Übung
let bearbeiteSatz = null; // Index des Satzes in Bearbeitung
let dauerhaft = null;
let fotos = [];
const fotoURLs = [];

const $ = (s) => document.querySelector(s);
const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const z = (n, st = 2) => (n == null ? '–' : n.toLocaleString('de-DE', { maximumFractionDigits: st, useGrouping: false }));
const bereich = ([a, b]) => (a === b ? `${z(a)}` : `${z(a)}–${z(b)}`);
const datum = (t, o = { weekday: 'short', day: 'numeric', month: 'short' }) => new Date(t).toLocaleDateString('de-DE', o);
const leseZahl = (x) => { const t = String(x).trim().replace(',', '.'); if (t === '') return null; const n = Number(t); return Number.isFinite(n) && n >= 0 ? n : NaN; };
const neueId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
const minuten = (ms) => Math.max(1, Math.round(ms / 6e4));
const laufend = () => S?.trainings.find((t) => t.status === 'laufend');
const fertige = () => S.trainings.filter((t) => t.status === 'fertig').sort((a, b) => b.start - a.start);
const einheitPlan = (id, p = S.programm) => R.planBlock(plan, p).einheiten.find((e) => e.id === id);
const planSaetzeEinheit = (e, p) => e.uebungen.map((u) => ({ muskel: u.muskel, saetze: u.saetze[R.satzWoche(p)] }));
const einst = () => S.einstellungen;
const bandName = (id) => einst().baender.find((b) => b.id === id)?.name ?? 'Band';
const pauseMittel = (u) => { const [a, b] = u.pause || u.pause_sekunden; return Math.round((a + b) / 2); };
const pauseText = (u) => (u.pause[0] < 60 ? `${bereich(u.pause)} s` : `${bereich(u.pause.map((x) => x / 60))} min`);

let meldungUhr;
function melde(t) { $('#meldung').textContent = t; clearTimeout(meldungUhr); meldungUhr = setTimeout(() => { $('#meldung').textContent = ''; }, 3500); }
async function sicher(p) {
  try { await p; abgleichBald(); return true; } catch (e) { console.error(e); frage('Speichern fehlgeschlagen', '<p>Dein letzter Eintrag ist nicht gesichert. Prüfe den freien Speicher auf dem Gerät und versuch es noch einmal.</p>', [['ok', 'Verstanden', 'haupt']]); return false; }
}

/** Dialog mit Knöpfen. Ergebnis: Wert des Knopfs oder null. */
function frage(titel, html, knoepfe) {
  return new Promise((ok) => {
    const d = $('#dialog');
    if (d.open) d.close();
    d.innerHTML = `<h2 id="dt">${esc(titel)}</h2>${html}<div class="knoepfe">${knoepfe.map(([w, t, k]) => `<button data-w="${esc(w)}" class="${k || ''}">${esc(t)}</button>`).join('')}</div>`;
    d.setAttribute('aria-labelledby', 'dt');
    let wert = null;
    d.onclick = (e) => { const b = e.target.closest('[data-w]'); if (b) { wert = b.dataset.w; d.close(); } };
    d.onclose = () => { d.onclose = null; ok(wert); };
    d.showModal();
  });
}

// ---------- Abgleich zwischen Geräten ----------

let ab = null; // { url, schluessel, tabelle, stand, basis, zuletzt } oder null. Ohne url ist die Einrichtung noch offen.
let abUhr; let abLaeuft = false; let abFehler = ''; let skript = '';
const verbunden = () => Boolean(ab?.url);
const abStoert = () => iv || ansicht.bearbeiten || ansicht.abschluss || ansicht.kater || $('#dialog').open || document.activeElement?.matches('#main input:not([type=checkbox]), #main textarea, #main select');

function abgleichBald(ms = 3000) { if (!verbunden()) return; clearTimeout(abUhr); abUhr = setTimeout(() => abgleichen(), ms); }

/** Holt fremde Änderungen und schickt die eigenen. Die App funktioniert auch ohne Verbindung weiter. */
async function abgleichen(vonHand = false) {
  if (!verbunden() || abLaeuft || !S) return false;
  if (!navigator.onLine && !vonHand) return false;
  if (!vonHand && abStoert()) { abgleichBald(20000); return false; }
  clearTimeout(abUhr);
  abLaeuft = true; abZeigen(); const mit = ab; let ok = false; let anders = 0; let spaeter = false;
  try {
    for (let i = 0; i < 6 && !ok; i += 1) {
      const gesendet = A.aenderungen(S, ab.basis);
      const a = await A.rufe(ab, { tabelle: ab.tabelle, stand: ab.stand, aenderungen: gesendet });
      if (ab !== mit) return false; // inzwischen getrennt
      if (!vonHand && a.neu.length && abStoert()) { spaeter = true; break; }
      const vorher = S; let neu = S; let basis;
      if (a.gespeichert) { basis = A.basisNach(ab.basis, gesendet); ok = true; } else {
        const e = A.einarbeiten(S, a.tabelle === ab.tabelle && a.stand >= ab.stand ? ab.basis : {}, a.neu, originalPlan);
        basis = e.basis; neu = e.S; anders += e.anders;
      }
      const stand = { ...ab, tabelle: a.tabelle, stand: a.stand, basis, ...(ok ? { zuletzt: Date.now() } : {}) };
      // Zuerst im Arbeitsspeicher, damit Eingaben während des Speicherns auf dem neuen Stand landen
      if (neu !== vorher) { S = neu; plan = R.mitPlanAenderungen(originalPlan, S.planAenderungen); }
      await DB.abgleichSpeichern(vorher, neu, stand);
      if (ab !== mit) return false;
      Object.assign(ab, stand);
    }
    abFehler = ok || spaeter ? '' : 'Gerade ändern mehrere Geräte gleichzeitig. Versuch es gleich noch einmal.';
  } catch (e) { console.warn(e); abFehler = e.message; } finally { abLaeuft = false; }
  if (anders && !ansicht.training && !abStoert()) zeige(); else abZeigen();
  if (spaeter) abgleichBald(20000); else if (ok && A.aenderungen(S, ab.basis).length) abgleichBald();
  return ok;
}

function abStatus() {
  if (abLaeuft) return 'Gleicht ab …';
  if (abFehler) return `<span class="fehler">${esc(abFehler)}</span>`;
  return ab?.zuletzt ? `Zuletzt abgeglichen: ${esc(new Date(ab.zuletzt).toLocaleString('de-DE', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }))}` : 'Noch nicht abgeglichen.';
}
function abZeigen() { const el = $('#abstatus'); if (el) el.innerHTML = abStatus(); }

function abAnsicht() {
  if (verbunden()) return `<h2>Geräte abgleichen</h2><p>Dieses Gerät ist mit deiner Google-Tabelle verbunden.</p><p class="klein leise" id="abstatus" role="status">${abStatus()}</p>
    <div class="reihe"><button data-a="abJetzt">Jetzt abgleichen</button><button data-a="abCode">Weiteres Gerät verbinden</button></div><button class="text gefahr" data-a="abTrennen">Dieses Gerät trennen</button>`;
  return `<h2>Geräte abgleichen</h2><p>Mehrere Geräte nutzen dieselben Einträge. Sie liegen dann zusätzlich in einer Google-Tabelle in deinem Konto. Fotos bleiben auf dem Gerät.</p>
    <div class="reihe"><button data-a="abEinrichten">Google-Tabelle einrichten</button><button data-a="abVerbinden">Mit Code verbinden</button></div>`;
}
const skriptLaden = async () => { skript ||= await fetch('abgleich-skript.txt').then((r) => (r.ok ? r.text() : '')).catch(() => ''); };
async function kopiere(text, fertig) { try { await navigator.clipboard.writeText(text); melde(fertig); return true; } catch {
  // Manche Browser sperren das Kopieren per Knopf. Dann lässt sich der Text von Hand kopieren.
  const fenster = frage('Bitte von Hand kopieren', '<p>Dieser Browser erlaubt das Kopieren per Knopf nicht. Markiere den ganzen Text und kopiere ihn, am Mac mit Cmd+A und Cmd+C.</p><textarea id="kopie" rows="5" readonly aria-label="Text zum Kopieren"></textarea>', [['ok', 'Fertig', 'haupt']]);
  $('#kopie').value = text; $('#kopie').focus(); $('#kopie').select(); await fenster; return false;
} }

async function abEinrichten() {
  await skriptLaden();
  if (!skript) { melde('Das Skript lässt sich gerade nicht laden.'); return; }
  if (!ab) { const n = { url: null, schluessel: A.neuerSchluessel(), tabelle: null, stand: 0, basis: {} }; if (!await sicher(DB.zustandSpeichern('abgleich', n))) return; ab = n; }
  const w = await frage('Google-Tabelle einrichten', `<p>Das geht am Computer am einfachsten. Nimm dein privates Google-Konto.</p>
    <ol class="schritte"><li>Leg eine leere Google-Tabelle an, zum Beispiel „Training“.</li><li>Öffne dort „Erweiterungen“, dann „Apps Script“.</li><li>Lösch den vorhandenen Text, füg das kopierte Skript ein und speichere.</li><li>Klick auf „Bereitstellen“, dann „Neue Bereitstellung“. Wähle als Typ „Web-App“.</li><li>Stell „Ausführen als“ auf dich selbst und „Zugriff“ auf „Jeder“. Der Schlüssel im Skript schützt deine Daten.</li><li>Klick auf „Bereitstellen“ und erlaube den Zugriff. Warnt Google vor einer nicht überprüften App, ist dein eigenes Skript gemeint: „Erweitert“, dann „Öffnen“. Kopiere zum Schluss die Adresse der Web-App.</li></ol>`, [['skript', 'Skript kopieren', 'haupt'], ['adresse', 'Adresse eintragen'], ['nein', 'Schließen']]);
  if (w === 'skript') { await kopiere(skript.replace('__SCHLUESSEL__', ab.schluessel), 'Skript kopiert'); return abEinrichten(); }
  if (w === 'adresse') return abVerbinden();
}
async function abVerbinden() {
  const w = await frage('Verbinden', `<label class="feld"><span>Adresse der Web-App oder Verbindungscode</span><input id="abText" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://script.google.com/…"></label><p class="klein leise">Danach werden die Einträge von diesem Gerät und aus der Tabelle zusammengeführt. Speichere vorher eine Sicherung.</p>`, [['ja', 'Verbinden', 'haupt'], ['nein', 'Abbrechen']]);
  if (w !== 'ja') return;
  const v = A.leseVerbindung($('#abText').value, ab?.schluessel);
  if (!v) { await frage('Das passt nicht', '<p>Die Adresse beginnt mit https://script.google.com/ und endet mit /exec. Auf einem weiteren Gerät brauchst du den ganzen Verbindungscode.</p>', [['ok', 'Verstanden', 'haupt']]); return; }
  const vorher = ab;
  ab = { ...v, tabelle: null, stand: 0, basis: {} }; abFehler = '';
  melde('Verbindet …');
  if (await abgleichen(true)) { melde('Verbunden'); zeige(); return; }
  // Ohne ersten Erfolg bleibt das Gerät getrennt. Der Schlüssel zum kopierten Skript bleibt erhalten.
  const text = abFehler || 'Der Abgleich hat nicht geklappt.'; const zurueck = vorher || null;
  if (!ab.tabelle) { ab = zurueck; abFehler = ''; } zeige();
  await frage('Nicht verbunden', `<p>${esc(text)}</p>`, [['ok', 'Verstanden', 'haupt']]);
}
async function abCode() {
  const w = await frage('Weiteres Gerät verbinden', '<p>Kopiere den Code und öffne die Trainings-App auf dem anderen Gerät. Dort unter Einstellungen „Mit Code verbinden“ antippen und ihn einfügen.</p><p class="klein leise">Wer den Code hat, kann deine Einträge lesen und ändern. Schick ihn nur an dich selbst.</p>', [['ja', 'Code kopieren', 'haupt'], ['nein', 'Schließen']]);
  if (w === 'ja') await kopiere(`${ab.url}#${ab.schluessel}`, 'Code kopiert');
}
async function abTrennen() {
  if (await frage('Gerät trennen?', '<p>Die Einträge bleiben auf diesem Gerät und in der Google-Tabelle. Neue Änderungen werden nicht mehr übertragen.</p>', [['nein', 'Abbrechen', 'haupt'], ['ja', 'Trennen', 'gefahr']]) !== 'ja') return;
  ab = null; abFehler = ''; clearTimeout(abUhr); await sicher(DB.zustandSpeichern('abgleich', null)); zeige();
}

// ---------- Heute ----------

const satzVorschau = (id) => R.saetzeFuerEinheit(plan, S.programm, id, S.trainings, {});
function dauer(id) {
  const v = satzVorschau(id); const e = einheitPlan(id);
  return Math.round((10 + e.uebungen.length + e.uebungen.reduce((n, u) => n + v[u.id].soll * (45 + pauseMittel(u)), 0) / 60) / 5) * 5;
}
const blockName = (p) => `Block ${p.runde + 1}`;

/** Fortschritt als Balken: 'da', 'jetzt' oder '' je Abschnitt. */
const balken = (teile, text) => `<div class="balken" role="img" aria-label="${esc(text)}">${teile.map((x) => `<i class="${x}"></i>`).join('')}</div>`;

/** Zwei Angaben in einer Zeile, eine links und eine rechts. */
const zeile2 = (links, rechts) => `<p class="zeile2"><span>${links}</span>${rechts ? `<span>${rechts}</span>` : ''}</p>`;
/** Beschriftete Werte nebeneinander. Leere Einträge fallen weg. */
const werte = (liste) => `<dl class="werte">${liste.filter(Boolean).map(([name, wert]) => `<div><dt>${name}</dt><dd>${wert}</dd></div>`).join('')}</dl>`;

function heute() {
  const t = laufend(); const p = S.programm;
  if (t) {
    const n = t.uebungen.reduce((a, u) => a + R.arbeitssaetze(u).length, 0); const g = t.uebungen.reduce((a, u) => a + (u.ausgelassen ? 0 : u.soll), 0);
    return `<header class="held"><p>Angefangen ${esc(datum(t.start))}</p>${balken(t.uebungen.map((u) => (uebungFertig(u) ? 'da' : '')), `${t.uebungen.filter(uebungFertig).length} von ${t.uebungen.length} Übungen fertig`)}<h1>${esc(t.einheitName)}</h1><p>${n} von ${g} Sätzen erledigt</p><button class="haupt" data-a="fortsetzen">Fortsetzen</button></header>
    <ul class="liste">${t.uebungen.map((u) => `<li><span>${esc(u.name)}</span><span class="rechts">${uebungStand(u)}</span></li>`).join('')}</ul><button class="text gefahr" data-a="verwerfen">Training verwerfen</button>`;
  }
  const id = ansicht.einheit && !p.erledigt.includes(ansicht.einheit) ? ansicht.einheit : R.naechsteEinheit(plan, p);
  const e = einheitPlan(id); const v = satzVorschau(id); const alle = plan.einheiten_reihenfolge;
  const res = plan.zielreserve_je_woche[R.reserveWoche(p)];
  const saetze = Object.values(v).reduce((n, x) => n + x.soll, 0);
  const heuteFertig = fertige()[0] && R.isoTag(new Date(fertige()[0].start)) === R.isoTag(new Date());
  const woche = `${p.erledigt.length} von ${alle.length} erledigt`;
  return `<header class="held">${zeile2(`Woche ${R.wochenNummer(p)}${R.istDeload(p) ? ', Erholung' : ''}`, woche)}
  ${balken(alle.map((x) => (p.erledigt.includes(x) ? 'da' : x === id ? 'jetzt' : '')), woche)}
  <h1>${esc(e.name)}</h1>${werte([['Sätze', saetze], ['Dauer', `etwa ${dauer(id)} min`], ['Reserve', bereich(res)]])}
  <button class="haupt" data-a="start" data-v="${id}">Training starten</button></header>
  ${hinweise()}
  ${heuteFertig ? '<p class="leise">Du hast heute schon trainiert. Das ist die nächste Einheit.</p>' : ''}
  <h2>Übungen</h2><ul class="liste">${e.uebungen.map((u) => `<li><span>${esc(u.name)}</span><span class="rechts">${v[u.id].soll} × ${bereich(u.wdh)}</span></li>`).join('')}</ul>
  <div class="duo"><button data-a="intervall">Intervalle<small>Ohne Geräte</small></button>${ernaehrungKurz()}</div>
  <h2>Diese Woche</h2>
  <div class="duo">${alle.map((x) => { const da = p.erledigt.includes(x); return `<button data-a="einheit" data-v="${x}" aria-pressed="${x === id}" ${da ? 'disabled' : ''}>${esc(einheitPlan(x).name)}<small class="${da ? 'gut' : ''}">${da ? '✓ erledigt' : x === R.naechsteEinheit(plan, p) ? 'als Nächstes' : 'offen'}</small></button>`; }).join('')}</div>
  <button class="text" data-a="ueberspringen" data-v="${id}">${esc(e.name)} überspringen</button>`;
}

function hinweise() {
  const p = S.programm; const f = fertige(); let h = '';
  const box = (t, k = '') => `<div class="hinweis">${t}${k}</div>`;
  if (p.frageVariante) h += box(`<p><b>${blockName(p)} beginnt</b></p><p>Er wiederholt Block 2. Hast du die härteste Woche zuletzt gut verkraftet, startest du mit mehr Sätzen. Sonst beginnst du wie beim letzten Mal.</p>`, '<div class="reihe"><button data-a="variante" data-v="spaet">Mit mehr Sätzen</button><button data-a="variante" data-v="normal">Wie Block 2</button></div>');
  if (f[0] && Date.now() - f[0].start > 14 * TAG && p.letzteAntwortPause !== f[0].id) h += box(`<p><b>${Math.floor((Date.now() - f[0].start) / TAG)} Tage Pause</b></p><p>Wie möchtest du weitermachen?</p>`, '<div class="reihe"><button data-a="pause" data-v="weiter">Einfach weiter</button><button data-a="pause" data-v="woche">Woche neu beginnen</button><button data-a="pause" data-v="block">Block neu beginnen</button></div>');
  const schwach = R.schwacheMuskeln(S.trainings, p.wid);
  if (schwach.length >= 3 && !R.istDeload(p) && ansicht.deloadNein !== p.wid) h += box(`<p><b>Zeit für Erholung?</b></p><p>Du warst diese Woche bei ${schwach.length} Muskeln schwächer: ${esc(schwach.join(', '))}. Du kannst die Erholungswoche vorziehen.</p>`, '<div class="reihe"><button data-a="deload" data-v="ja">Vorziehen</button><button data-a="deload" data-v="nein">Weiter wie geplant</button></div>');
  const seit = einst().letzterExport ?? f.at(-1)?.start;
  if (f[0] && Date.now() - seit > 14 * TAG && f[0].start > (einst().letzterExport ?? 0)) h += box('<p><b>Sicherung fällig</b></p><p>Deine Einträge liegen nur auf diesem Gerät. Speichere eine Sicherung.</p>', '<button data-a="export">Jetzt sichern</button>');
  return h;
}

// ---------- Start ----------

async function starten(id) {
  if (S.programm.frageVariante) { melde('Wähl zuerst, wie der neue Block beginnt.'); scrollTo(0, 0); return; }
  const muskeln = [...new Set(einheitPlan(id).uebungen.map((u) => u.muskel))].filter((m) => fertige().some((t) => t.uebungen.some((u) => u.muskel === m && R.arbeitssaetze(u).length)));
  if (!muskeln.length) return anlegen(id, {});
  ansicht = { tab: 'heute', kater: Object.fromEntries(muskeln.map((m) => [m, 'weg'])), fuer: id };
  zeige(true);
}
const waehler = (aktion, schluessel, wert, werte) => `<div class="wahl" role="group" aria-label="${esc(schluessel)}">${werte.map(([w, t]) => `<button data-a="${aktion}" data-k="${esc(schluessel)}" data-v="${w}" aria-pressed="${w === wert}">${t}</button>`).join('')}</div>`;

const katerAnsicht = () => `<header class="held"><p>${esc(einheitPlan(ansicht.fuer).name)}</p><h1>Muskelkater?</h1><p>Vom letzten Training dieses Muskels. Danach richtet sich, wie viele Sätze du machst.</p></header>
  ${Object.entries(ansicht.kater).map(([m, w]) => `<h3>${esc(m)}</h3>${waehler('kater', m, w, [['keiner', 'Keiner'], ['weg', 'Rechtzeitig weg'], ['da', 'Noch da']])}`).join('')}
  <button class="haupt" data-a="los">Weiter zum Training</button><button class="text" data-a="abbrechen">Zurück</button>`;

async function anlegen(id, kater) {
  const p = S.programm; const e = einheitPlan(id); const start = Date.now();
  const saetze = R.saetzeFuerEinheit(plan, p, id, S.trainings, kater);
  const deload = R.istDeload(p);
  const uebungen = e.uebungen.map((x) => {
    const u = { id: x.id, name: x.name, muskel: x.muskel, geraet: x.geraet, wdh: x.wdh, pause: x.pause_sekunden, reserve: R.zielReserve(plan, p, x, einst().ablagen), jeSeite: x.je_seite, hinweis: x.hinweis, soll: saetze[x.id].soll, basis: saetze[x.id].basis, satzGrund: saetze[x.id].grund, saetze: [], notiz: '', schmerz: false, ausgelassen: false };
    u.vorschlag = R.gewichtsVorschlag(u, { trainings: S.trainings, einst: einst(), einheit: id, deload, blockId: p.blockId, vor: start });
    return u;
  });
  const t = { id: neueId(), start, ende: null, status: 'laufend', einheit: id, einheitName: e.name, planSaetze: planSaetzeEinheit(e, p), woche: R.wochenNummer(p), wid: p.wid, blockId: p.blockId, runde: p.runde, variante: p.variante, deload, kater, leistung: {}, leistungManuell: {}, halb: [...new Set(e.uebungen.filter((x) => saetze[x.id].halb).map((x) => x.muskel))], uebungen, geaendert: start };
  if (!await sicher(DB.trainingSpeichern(t))) return;
  S.trainings.push(t);
  oeffneTraining(t);
}
function oeffneTraining(t, bearbeiten = false) {
  ansicht = { tab: bearbeiten ? 'verlauf' : 'heute', training: t.id, bearbeiten };
  offen = bearbeiten ? null : t.uebungen.findIndex((u) => !uebungFertig(u)); if (offen === -1) offen = null;
  bearbeiteSatz = null; wachHalten(); zeige(true);
}
const aktuell = () => S.trainings.find((t) => t.id === ansicht.training);
const uebungFertig = (u) => u.ausgelassen || u.schmerz || R.arbeitssaetze(u).length >= u.soll;

// ---------- Training ----------

/** Zum Beispiel „65 kg × 7“, „Grünes Band + 2,5 kg × 5“ oder „12 Wdh.“ */
function satzText(s, u) {
  const kg = s.kg != null && (s.kg || u.geraet !== 'klimmzug') ? `${z(s.kg)} kg` : '';
  const last = u.geraet === 'klimmzug' ? [s.band ? bandName(s.band) : 'ohne Band', kg].filter(Boolean).join(' + ') : kg && u.geraet === 'ohne_oder_zusatzgewicht' ? `+${kg}` : kg;
  return !s.wdh ? last : last ? `${last} × ${z(s.wdh)}` : `${z(s.wdh)} Wdh.`;
}
function letztesMal(u, t) {
  const alle = S.trainings.filter((x) => x.status === 'fertig' && x.start < t.start).sort((a, b) => b.start - a.start);
  // Gleiche Einheit zuerst, weil dort Wiederholungen und Reihenfolge vergleichbar sind
  const v = [...alle.filter((x) => x.einheit === t.einheit), ...alle.filter((x) => x.einheit !== t.einheit)];
  for (const x of v) { const a = x.uebungen.find((y) => y.id === u.id && R.arbeitssaetze(y).length); if (a) return { t: x, u: a }; }
  return null;
}
/** Der Satz vom letzten Mal, der zum nächsten Satz gehört. */
function satzVomLetztenMal(alt, nr) {
  const s = R.arbeitssaetze(alt.u); const i = Math.min(nr, s.length) - 1;
  return { nr: i + 1, s: s[i] };
}
function letztesMalKasten(alt, nr, t) {
  if (!alt) return '<p class="klein leise">Letztes Mal: noch keine Werte für diese Übung.</p>';
  const { nr: n, s } = satzVomLetztenMal(alt, nr);
  const wo = alt.t.einheit === t.einheit ? '' : `, ${esc(alt.t.einheitName)}`;
  return `<div class="letztes"><div><small>Letztes Mal, Satz ${n} (${esc(datum(alt.t.start, { day: 'numeric', month: 'numeric' }))}${wo})</small><b>${esc(satzText(s, alt.u))}</b><small>Reserve ${z(s.res)}</small></div><button data-a="wielm" aria-label="Werte vom letzten Mal übernehmen">Übernehmen</button></div>`;
}
function entwurf(u) {
  if (u.entwurf) return u.entwurf;
  const v = u.saetze.filter((s) => !s.warm).at(-1);
  const g = u.vorschlag || {};
  return v ? { ...v, warm: false } : { kg: g.kg ?? null, band: g.band ?? null, wdh: g.wdh ?? u.wdh[0], res: u.reserve[0], warm: false };
}
function vorschlagText(u) {
  const g = u.vorschlag; if (!g) return '';
  const w = g.kg || g.wdh ? satzText({ kg: g.kg || null, band: g.band, wdh: g.wdh }, u) : '';
  return `${w ? `Vorschlag: <b>${esc(w)}</b>${g.schaetzung ? ' (Schätzung)' : ''}<br>` : ''}${esc(g.grund)}`;
}
function scheibenText(kg, u) {
  if (u.geraet !== 'langhantel' || kg == null) return '';
  if (kg < einst().stange) return 'Leichter als die Stange';
  const s = R.scheibenJeSeite(kg, einst());
  if (s) return s.length ? `Je Seite ${s.map((x) => z(x)).join(' + ')}` : 'Nur die Stange';
  return einst().scheiben.length ? 'Mit deinen Scheiben nicht einstellbar' : kg === einst().stange ? 'Nur die Stange' : `Je Seite ${z((kg - einst().stange) / 2, 3)} kg`;
}

const uebungStand = (u) => (u.schmerz ? 'Schmerz' : u.ausgelassen ? 'ausgelassen' : `${R.arbeitssaetze(u).length} von ${u.soll}${uebungFertig(u) ? ' ✓' : ''}`);

function trainingAnsicht(t) {
  const b = ansicht.bearbeiten; const u = offen == null ? null : t.uebungen[offen];
  const tag = b ? esc(datum(t.start, { day: 'numeric', month: 'long', year: 'numeric' })) : `Woche ${t.woche}${t.deload ? ', Erholung' : ''}`;
  const fertig = t.uebungen.filter(uebungFertig).length;
  return `<header class="held">${u ? zeile2(esc(t.einheitName), `Übung ${offen + 1} von ${t.uebungen.length}`) : zeile2(tag)}
  ${balken(t.uebungen.map((x) => (uebungFertig(x) ? 'da' : x === u ? 'jetzt' : '')), `${fertig} von ${t.uebungen.length} Übungen fertig`)}
  ${u ? `<h1 class="mittel">${esc(u.name)}</h1>${werte([['Sätze', u.soll], [u.jeSeite ? 'Wdh. je Seite' : 'Wdh.', bereich(u.wdh)], ['Reserve', bereich(u.reserve)], ['Pause', pauseText(u)]])}` : `<h1>${esc(t.einheitName)}</h1><p>${fertig} von ${t.uebungen.length} Übungen fertig</p>`}</header>
  ${u ? uebungAnsicht(u, t) : ''}
  <h2>${u ? 'Alle Übungen' : 'Übungen'}</h2><div class="uebungen">${t.uebungen.map((x, i) => `<button data-a="oeffne" data-v="${i}" ${x === u ? 'aria-current="true"' : ''}><span>${esc(x.name)}</span><span class="${uebungFertig(x) && !x.ausgelassen && !x.schmerz ? 'gut' : 'leise'}">${uebungStand(x)}</span></button>`).join('')}</div>
  ${b ? `<label class="feld"><span>Datum</span><input type="date" data-i="tdatum" value="${R.isoTag(new Date(t.start))}" max="${R.isoTag(new Date())}"></label><button class="haupt" data-a="editfertig">Fertig</button><button class="text gefahr" data-a="loeschen">Training löschen</button>` : `<button class="${t.uebungen.every(uebungFertig) ? 'haupt' : 'breit'}" data-a="beenden">Training beenden</button>`}`;
}

function uebungAnsicht(u, t) {
  const n = R.arbeitssaetze(u).length;
  const alt = letztesMal(u, t); const edit = bearbeiteSatz != null; const e = edit ? u.saetze[bearbeiteSatz] : entwurf(u);
  let nr = 0; const satzNr = Math.min(n + 1, 99);
  const zeigeEingabe = edit || (n < u.soll && !u.ausgelassen && !u.schmerz) || u.entwurf;
  const offeneSaetze = u.ausgelassen || u.schmerz ? 0 : Math.max(0, u.soll - n);
  const zeile = (kreis, art, text, rechts) => `<i class="kreis ${art}">${kreis}</i><span>${text}</span><span class="leise klein">${rechts}</span>`;
  return `<section class="offen">
  ${u.schmerz ? '<p class="fehler">Schmerz markiert. Ersetz die Übung. Bleibt der Schmerz, lass ihn ärztlich abklären.</p>' : ''}
  <ol class="saetze">${u.saetze.map((s, k) => { if (!s.warm) nr += 1; return `<li><button data-a="satz" data-v="${k}" aria-pressed="${bearbeiteSatz === k}" aria-label="${s.warm ? 'Aufwärmsatz' : `Satz ${nr}`} ändern: ${esc(satzText(s, u))}">${zeile(bearbeiteSatz === k ? '✎' : s.warm ? 'A' : '✓', bearbeiteSatz === k ? 'jetzt' : s.warm ? '' : 'da', esc(satzText(s, u)), s.warm ? 'Aufwärmen' : `Reserve ${z(s.res)}`)}</button></li>`; }).join('')}${Array.from({ length: offeneSaetze }, (_, i) => `<li><div>${zeile(n + i + 1, !i && !edit ? 'jetzt' : '', !i && !edit ? 'Jetzt' : '<span class="leise">Offen</span>', '')}</div></li>`).join('')}</ol>
  ${zeigeEingabe ? `<div class="eingabe">${edit || e.warm ? '' : letztesMalKasten(alt, satzNr, t)}${eingabe(e, u)}
    <label class="schalter"><span>Aufwärmsatz, zählt nicht mit</span><input type="checkbox" data-i="warm" ${e.warm ? 'checked' : ''}></label>
    ${edit ? '<button class="haupt" data-a="satzok">Änderung übernehmen</button><button class="text gefahr" data-a="satzweg">Satz löschen</button>' : `<button class="haupt" data-a="fertig">${e.warm ? 'Aufwärmsatz' : `Satz ${satzNr}`} fertig</button>`}</div>`
    : `<button class="breit" ${u.ausgelassen || u.schmerz ? 'data-a="wieder">Doch machen' : 'data-a="mehr">Satz hinzufügen'}</button>`}
  ${vorschlagText(u) ? `<p class="klein leise">${vorschlagText(u)}</p>` : ''}
  ${u.satzGrund && u.satzGrund !== 'Wie im Plan.' ? `<p class="klein leise">${esc(u.satzGrund)}</p>` : ''}
  ${alt?.u.notiz ? `<p class="klein leise">Notiz vom letzten Mal: ${esc(alt.u.notiz)}</p>` : ''}
  <details><summary>Hinweise, Notiz und mehr</summary>
    ${u.hinweis ? `<p>${esc(u.hinweis)}</p>` : ''}
    ${alt ? `<p class="klein leise">Letztes Mal (${esc(datum(alt.t.start, { day: 'numeric', month: 'numeric' }))}): ${esc(R.arbeitssaetze(alt.u).map((s) => satzText(s, alt.u)).join(' / '))}</p>` : ''}
    <label class="feld"><span>Notiz</span><textarea data-i="notiz" rows="2" maxlength="1000">${esc(u.notiz)}</textarea></label>
    <div class="reihe">${n > 0 && !zeigeEingabe ? '' : '<button data-a="weglassen">Auslassen</button>'}<button data-a="ersetzen">Ersetzen</button><button class="gefahr" data-a="schmerz">${u.schmerz ? 'Schmerz aufheben' : 'Schmerz'}</button></div>
  </details></section>`;
}

function eingabe(e, u) {
  const stufe = (k, name, klein, w) => `<div class="stufe"><label for="f-${k}">${name}${klein ? `<small>${klein}</small>` : ''}</label><button data-a="minus" data-v="${k}" aria-label="${name} weniger">−</button><input id="f-${k}" data-i="${k}" inputmode="decimal" autocomplete="off" value="${w == null ? '' : z(w)}" placeholder="–"><button data-a="plus" data-v="${k}" aria-label="${name} mehr">+</button></div>`;
  const zug = u.geraet === 'klimmzug';
  const klein = zug || u.geraet === 'ohne_oder_zusatzgewicht' ? 'zusätzlich, kg' : u.geraet === 'kurzhantel' ? 'kg, eine Hantel' : 'kg gesamt';
  return `${zug ? `<label class="feld"><span>Bandhilfe</span><select data-i="band"><option value="">ohne Band</option>${einst().baender.map((b) => `<option value="${esc(b.id)}" ${b.id === e.band ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>${einst().baender.length ? '' : '<p class="klein leise">Leg deine Bänder unter Einstellungen an, dann kannst du sie hier wählen.</p>'}` : ''}
  ${stufe('kg', 'Gewicht', klein, e.kg)}<div class="scheiben" id="scheiben">${esc(scheibenText(e.kg, u))}</div>
  <div class="paar">${stufe('wdh', 'Wiederholungen', u.jeSeite ? 'je Seite' : '', e.wdh)}${stufe('res', 'Reserve', '', e.res)}</div>`;
}

function setzeWert(k, w) {
  const t = aktuell(); const u = t.uebungen[offen];
  if (bearbeiteSatz != null) u.saetze[bearbeiteSatz][k] = w; else u.entwurf = { ...entwurf(u), [k]: w };
  speichereTraining(t);
}
const ziel = () => { const u = aktuell().uebungen[offen]; return bearbeiteSatz != null ? u.saetze[bearbeiteSatz] : entwurf(u); };
function speichereTraining(t) { t.geaendert = Date.now(); return sicher(DB.trainingSpeichern(t)); }

function schritt(k, r) {
  const u = aktuell().uebungen[offen]; const w = ziel()[k]; let n;
  if (k !== 'kg') n = Math.max(k === 'wdh' ? 1 : 0, (w ?? (k === 'wdh' ? u.wdh[0] : u.reserve[0])) + r);
  else if (u.geraet === 'langhantel') { const l = R.langhantelGewichte(einst()); n = w == null ? l[0] : r > 0 ? l.find((x) => x > w) ?? w : l.filter((x) => x < w).pop() ?? w; } else {
    const s = u.geraet === 'kurzhantel' ? einst().khSprung : 2.5; n = w == null ? s : Math.round((w + r * s) * 100) / 100; if (n <= 0) n = u.geraet === 'kurzhantel' ? w : null;
  }
  setzeWert(k, n);
  $(`#f-${k}`).value = n == null ? '' : z(n);
  if (k === 'kg') $('#scheiben').textContent = scheibenText(n, u);
}

function pruefeSatz(s, u) {
  if (!Number.isInteger(s.wdh) || s.wdh < 1 || s.wdh > 1000) return 'Trag die Wiederholungen als ganze Zahl ein.';
  if (s.kg != null && !(s.kg >= 0 && s.kg <= 1000)) return 'Das Gewicht ist keine gültige Zahl.';
  if (!(s.kg > 0) && (u.geraet === 'langhantel' || u.geraet === 'kurzhantel')) return 'Trag noch das Gewicht ein.';
  if (s.res == null || !(s.res >= 0 && s.res <= 50)) return 'Trag die Reserve ein.';
  return null;
}

/** Besser als jeder frühere Satz dieser Übung, auch aus dem laufenden Training. */
function istBestwert(s, u, t) {
  const e = R.maxkraft(s); if (s.warm || e == null || u.geraet === 'klimmzug') return false;
  const alt = S.trainings.filter((x) => x.status === 'fertig' && x.start < t.start).flatMap((x) => x.uebungen.filter((y) => y.id === u.id).map(R.besteMaxkraft)).filter((x) => x != null);
  return alt.length > 0 && e > Math.max(...alt, R.besteMaxkraft(u) ?? 0) + 0.01;
}

async function satzFertig() {
  const t = aktuell(); const u = t.uebungen[offen]; const s = { ...entwurf(u), zeit: Date.now() };
  const f = pruefeSatz(s, u); if (f) { melde(f); return; }
  tonFrei();
  const vorherOffen = offen;
  const bestwert = !ansicht.bearbeiten && istBestwert(s, u, t);
  const vorher = u.entwurf; u.saetze.push(s); delete u.entwurf;
  if (!ansicht.bearbeiten) t.timer = s.warm ? null : { bis: Date.now() + pauseMittel(u) * 1000 };
  if (!await speichereTraining(t)) { u.saetze.pop(); u.entwurf = vorher; zeige(); return; }
  if (!s.warm && uebungFertig(u) && !ansicht.bearbeiten) { const n = t.uebungen.findIndex((x) => !uebungFertig(x)); offen = n === -1 ? null : n; if (n === -1) t.timer = null; }
  zeige(offen !== vorherOffen);
  if (bestwert) melde(`Neuer Bestwert: ${u.name}, ${satzText(s, u)}`);
}

async function ersetzen(u) {
  const w = await frage('Übung ersetzen', `<p>Gilt nur für dieses Training. Der Muskel bleibt ${esc(u.muskel)}.</p><label class="feld"><span>Neue Übung</span><input id="en" maxlength="80"></label><label class="feld"><span>Gerät</span><select id="eg"><option value="kurzhantel">Kurzhantel</option><option value="langhantel">Langhantel</option><option value="ohne_oder_zusatzgewicht">Körpergewicht oder Band</option></select></label>`, [['ja', 'Ersetzen', 'haupt'], ['nein', 'Abbrechen']]);
  const name = $('#en')?.value.trim(); const geraet = $('#eg')?.value;
  if (w !== 'ja') return; if (!name) { melde('Gib einen Namen ein.'); return; }
  const t = aktuell(); const neu = { ...u, id: `eigen:${name.toLowerCase()}`, name, geraet, saetze: [], hinweis: '', notiz: u.schmerz ? '' : u.notiz, jeSeite: false, schmerz: false, ausgelassen: false, ersetzt: u.name };
  delete neu.entwurf;
  neu.vorschlag = R.gewichtsVorschlag(neu, { trainings: S.trainings, einst: einst(), einheit: t.einheit, deload: t.deload, blockId: t.blockId, vor: t.start });
  if (u.saetze.length || u.schmerz) { neu.soll = Math.max(1, u.soll - R.arbeitssaetze(u).length); if (!u.schmerz) u.soll = R.arbeitssaetze(u).length; t.uebungen.splice(offen + 1, 0, neu); offen += 1; } else t.uebungen[offen] = neu;
  bearbeiteSatz = null; await speichereTraining(t); zeige();
}

// ---------- Abschluss ----------

async function beenden() {
  const t = aktuell(); const n = t.uebungen.reduce((a, u) => a + R.arbeitssaetze(u).length, 0);
  if (!n) { const w = await frage('Noch keine Sätze', '<p>Du hast nichts eingetragen. Willst du das Training verwerfen?</p>', [['nein', 'Weiter trainieren', 'haupt'], ['ja', 'Verwerfen', 'gefahr']]); if (w === 'ja') verwerfen(true); return; }
  const rest = t.uebungen.filter((u) => !uebungFertig(u)).length;
  if (rest && await frage('Training beenden?', `<p>${rest === 1 ? 'Eine Übung ist' : `${rest} Übungen sind`} noch nicht fertig.</p>`, [['nein', 'Weiter trainieren', 'haupt'], ['ja', 'Trotzdem beenden']]) !== 'ja') return;
  t.ende = t.ende || Math.max(...t.uebungen.flatMap((u) => u.saetze.map((s) => s.zeit || t.start))); t.timer = null; await speichereTraining(t);
  ansicht = { ...ansicht, abschluss: true }; zeige(true);
}
function bestwerte(t) {
  return t.uebungen.map((u) => { const e = R.besteMaxkraft(u); if (e == null) return null; const alt = S.trainings.filter((x) => x.status === 'fertig' && x.id !== t.id && x.start < t.start).flatMap((x) => x.uebungen.filter((y) => y.id === u.id).map(R.besteMaxkraft)).filter((x) => x != null); return alt.length && e > Math.max(...alt) + 0.01 ? { n: u.name, e } : null; }).filter(Boolean);
}
const LEISTUNG = [['besser', 'Besser'], ['ziel', 'Erreicht'], ['knapp', 'Knapp'], ['schwaecher', 'Schwächer']];
function abschlussAnsicht(t) {
  const l = R.leistungenTraining(t, S.trainings); const n = t.uebungen.reduce((a, u) => a + R.arbeitssaetze(u).length, 0); const best = bestwerte(t);
  return `<header class="held"><p>Geschafft</p><h1>${esc(t.einheitName)}</h1>${werte([['Dauer', `${minuten(t.ende - t.start)} min`], ['Sätze', n], ['Bestwerte', best.length]])}</header>
  ${best.length ? `<ul class="liste">${best.map((b) => `<li><span>${esc(b.n)}</span><span class="rechts">${z(b.e, 1)} kg geschätzt</span></li>`).join('')}</ul>` : ''}
  ${Object.keys(l).length ? `<h2>Wie war deine Leistung?</h2><p class="leise">Aus deinen Sätzen berechnet. Ändere es, wenn es nicht stimmt.</p>${Object.entries(l).map(([m, w]) => `<h3>${esc(m)}</h3>${waehler('leistung', m, w, LEISTUNG)}`).join('')}` : `<p class="leise">${t.deload ? 'In der Erholungswoche wird die Leistung nicht bewertet.' : 'Beim ersten Mal gibt es noch keinen Vergleich.'}</p>`}
  <button class="haupt" data-a="speichern">Training speichern</button><button class="text" data-a="zurueck">Zurück zum Training</button>`;
}
async function abschliessen() {
  const t = structuredClone(aktuell()); t.leistung = R.leistungenTraining(t, S.trainings); t.status = 'fertig'; delete t.timer; t.uebungen.forEach((u) => delete u.entwurf); t.geaendert = Date.now();
  // Nur weiterschalten, wenn das Training noch zur aktuellen Woche gehört
  const p = t.wid === S.programm.wid ? R.einheitErledigt(plan, S.programm, t.einheit) : S.programm;
  if (!await sicher(DB.trainingUndProgramm(t, p))) return;
  S.trainings[S.trainings.findIndex((x) => x.id === t.id)] = t; S.programm = p;
  ansicht = { tab: 'heute', danach: t.id }; wachHalten(); zeige(true);
}
function danachAnsicht() {
  const t = S.trainings.find((x) => x.id === ansicht.danach); let p = S.programm;
  if (!p.erledigt.length && p.wid !== t.wid) { /* neue Woche hat schon begonnen */ } else { p = structuredClone(p); for (const id of plan.einheiten_reihenfolge) if (p.wid === t.wid) p = R.einheitErledigt(plan, p, id); }
  const e = einheitPlan(t.einheit, p);
  return `<header class="held"><p>Gespeichert</p><h1>Nächstes Mal</h1><p>Vorschlag für ${esc(t.einheitName)} in Woche ${R.wochenNummer(p)}. Die Satzzahl steht fest, sobald du deinen Muskelkater angegeben hast.</p></header><ul class="liste block">${e.uebungen.map((x) => { const u = { ...x, reserve: R.zielReserve(plan, p, x, einst().ablagen) }; u.vorschlag = R.gewichtsVorschlag(u, { trainings: S.trainings, einst: einst(), einheit: t.einheit, deload: R.istDeload(p), blockId: p.blockId }); return `<li><div><b>${esc(x.name)}</b><p class="klein">${vorschlagText(u)}</p></div></li>`; }).join('')}</ul><button class="haupt" data-a="tab" data-v="heute">Fertig</button>`;
}
async function verwerfen(ohneFrage) {
  const t = laufend(); if (!t) return;
  if (!ohneFrage && await frage('Training verwerfen?', '<p>Alle Sätze dieses Trainings gehen verloren.</p>', [['nein', 'Behalten', 'haupt'], ['ja', 'Verwerfen', 'gefahr']]) !== 'ja') return;
  if (!await sicher(DB.trainingLoeschen(t.id))) return; S.trainings = S.trainings.filter((x) => x.id !== t.id); ansicht = { tab: 'heute' }; wachHalten(); zeige(true);
}

// ---------- Verlauf ----------

function verlauf() {
  const s = ansicht.sub || 'trainings';
  return `<h1>Verlauf</h1><div class="verlauf-wahl">${waehler('sub', 'Ansicht', s, [['trainings', 'Trainings'], ['kraft', 'Kraft'], ['saetze', 'Sätze'], ['gewicht', 'Gewicht'], ['ziele', 'Ziele'], ['fotos', 'Fotos']])}</div>${{ trainings: vTrainings, kraft: vKraft, saetze: vSaetze, gewicht: vGewicht, ziele: vZiele, fotos: vFotos }[s]()}`;
}
function vTrainings() {
  const m = ansicht.monat ? new Date(`${ansicht.monat}-01T12:00:00`) : new Date(new Date().getFullYear(), new Date().getMonth(), 1, 12);
  const f = S.trainings.filter((t) => t.status === 'fertig' || t.status === 'intervall').sort((a, b) => b.start - a.start);
  // Gibt es an einem Tag beides, öffnet der Kalender das Krafttraining
  const tage = new Map([...f].sort((a, b) => (a.status === 'fertig') - (b.status === 'fertig')).map((t) => [R.isoTag(new Date(t.start)), t]));
  const leer = (m.getDay() + 6) % 7; const n = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate(); const heuteTag = R.isoTag(new Date());
  return `<div class="monatkopf"><button data-a="monat" data-v="-1" aria-label="Voriger Monat">‹</button><b>${m.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })}</b><button data-a="monat" data-v="1" aria-label="Nächster Monat">›</button></div>
  <div class="monat">${['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((x) => `<span class="wt">${x}</span>`).join('')}${'<span></span>'.repeat(leer)}${Array.from({ length: n }, (_, i) => { const k = R.isoTag(new Date(m.getFullYear(), m.getMonth(), i + 1)); const t = tage.get(k); return t ? `<button data-a="ansehen" data-v="${esc(t.id)}" aria-label="${i + 1}., ${esc(t.einheitName)}">${i + 1}</button>` : `<span class="${k === heuteTag ? 'heute' : ''}">${i + 1}</span>`; }).join('')}</div>
  ${f.length ? `<ul class="liste">${f.slice(0, ansicht.alle ? undefined : 20).map((t) => `<li><button class="eintrag" data-a="ansehen" data-v="${esc(t.id)}"><span>${esc(t.einheitName)}<small class="leise">${esc(datum(t.start))}</small></span><span class="rechts">${t.status === 'intervall' ? `${minuten(t.ende - t.start)} min` : `Woche ${t.woche}`}<i class="pfeil"></i></span></button></li>`).join('')}</ul>${f.length > 20 && !ansicht.alle ? '<button data-a="alle">Alle zeigen</button>' : ''}` : '<p class="leise">Nach dem ersten Training siehst du es hier.</p>'}`;
}

function diagramm(linie, punkte = [], einheit = 'kg', soll = []) {
  const alle = [...linie, ...punkte, ...soll]; const B = 380, H = 220, L = 42, Rr = 14, O = 14, U = 30;
  const xs = alle.map((p) => p.x), ys = alle.map((p) => p.y); let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (x0 === x1) { x0 -= TAG; x1 += TAG; } const rand = Math.max((y1 - y0) * 0.12, y1 * 0.01, 0.5); y0 -= rand; y1 += rand;
  const X = (x) => L + (x - x0) / (x1 - x0) * (B - L - Rr), Y = (y) => H - U - (y - y0) / (y1 - y0) * (H - O - U);
  const beschreibung = soll.length ? 'Gewichtsverlauf mit Ist-Werten und geplantem Soll-Gewicht' : `Verlauf von ${z(linie[0]?.y, 1)} bis ${z(linie.at(-1)?.y, 1)} ${einheit}`;
  return `<svg class="diagramm" viewBox="0 0 ${B} ${H}" role="img" aria-label="${beschreibung}">${[0, 1, 2, 3].map((i) => { const y = y0 + (y1 - y0) * i / 3; return `<line class="gitter" x1="${L}" x2="${B - Rr}" y1="${Y(y)}" y2="${Y(y)}"/><text x="${L - 6}" y="${Y(y) + 4}" text-anchor="end">${z(y, 1)}</text>`; }).join('')}<text x="${L}" y="${H - 8}">${esc(datum(Math.min(...xs), { day: 'numeric', month: 'short' }))}</text><text x="${B - Rr}" y="${H - 8}" text-anchor="end">${esc(datum(Math.max(...xs), { day: 'numeric', month: 'short' }))}</text>${soll.length ? `<polyline class="soll-linie" points="${soll.map((p) => `${X(p.x)},${Y(p.y)}`).join(' ')}"/>${soll.map((p) => `<circle class="soll-punkt" cx="${X(p.x)}" cy="${Y(p.y)}" r="3"><title>${esc(datum(p.x))}: Soll ${z(p.y, 1)} kg</title></circle>`).join('')}` : ''}${punkte.map((p) => `<circle class="tag" cx="${X(p.x)}" cy="${Y(p.y)}" r="3"/>`).join('')}<polyline class="linie" points="${linie.map((p) => `${X(p.x)},${Y(p.y)}`).join(' ')}"/>${linie.map((p) => `<circle class="punkt" cx="${X(p.x)}" cy="${Y(p.y)}" r="4.5"><title>${esc(datum(p.x))}: ${z(p.y, 1)} ${einheit}</title></circle>`).join('')}</svg>`;
}
function vKraft() {
  const f = fertige().reverse(); const namen = new Map(); f.forEach((t) => t.uebungen.forEach((u) => { if (R.arbeitssaetze(u).length) namen.set(u.id, u.name); }));
  if (!namen.size) return '<p class="leise">Sobald du Sätze eingetragen hast, siehst du hier deine Kraft je Übung.</p>';
  const id = namen.has(ansicht.uebung) ? ansicht.uebung : [...namen.keys()][0];
  const w = f.flatMap((t) => t.uebungen.filter((u) => u.id === id && R.arbeitssaetze(u).length).map((u) => ({ t, u })));
  const linie = w.map(({ t, u }) => ({ x: t.start, y: R.besteMaxkraft(u) })).filter((p) => p.y != null);
  const wdh = !linie.length; const l2 = wdh ? w.map(({ t, u }) => ({ x: t.start, y: Math.max(...R.arbeitssaetze(u).map((s) => s.wdh)) })) : linie;
  return `<label class="feld"><span>Übung</span><select data-i="uebung">${[...namen].map(([k, n]) => `<option value="${esc(k)}" ${k === id ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
  <h2>${wdh ? 'Beste Wiederholungen' : 'Geschätzte Maximalkraft'}</h2>${diagramm(l2, [], wdh ? 'Wdh.' : 'kg')}<p class="klein leise">${wdh ? 'Höchste Wiederholungszahl je Training. Achte auf Band und Zusatzgewicht in der Liste.' : 'Schätzung aus Gewicht, Wiederholungen und Reserve. Erholungswochen liegen niedriger.'}</p>
  <ul class="liste">${w.reverse().slice(0, 30).map(({ t, u }) => `<li><span>${esc(datum(t.start))}</span><span class="rechts">${R.arbeitssaetze(u).map((s) => esc(satzText(s, u))).join('<br>')}</span></li>`).join('')}</ul>`;
}
function vSaetze() {
  const wochen = [...new Map(fertige().map((t) => [t.wid, t])).values()]; const p = S.programm;
  if (!wochen.some((t) => t.wid === p.wid)) wochen.unshift({ wid: p.wid, woche: R.wochenNummer(p) });
  const wid = wochen.some((t) => t.wid === ansicht.wid) ? ansicht.wid : wochen[0].wid; const ts = S.trainings.filter((t) => t.wid === wid && t.status === 'fertig'); const woche = wochen.find((t) => t.wid === wid).woche;
  const wp = wid === p.wid ? p : { runde: Math.floor((woche - 1) / 5), pos: ((woche - 1) % 5) + 1, variante: ts[0]?.variante || 'normal' };
  const einheiten = R.planBlock(wid === p.wid ? plan : originalPlan, wp).einheiten;
  const alleEintraege = S.trainings.filter((t) => t.wid === wid && t.status !== 'laufend');
  const urspruenglicheEinheiten = R.planBlock(originalPlan, wp).einheiten;
  const geplant = einheiten.flatMap((e) => {
    const t = alleEintraege.find((t) => t.einheit === e.id);
    const quelle = t ? urspruenglicheEinheiten.find((x) => x.id === e.id) : e;
    return t?.planSaetze ?? planSaetzeEinheit(quelle, wp);
  });
  const gemacht = ts.flatMap((t) => t.uebungen);
  const muskeln = [...new Set([...geplant, ...gemacht].map((u) => u.muskel))];
  return `<label class="feld"><span>Woche</span><select data-i="wid">${wochen.map((t) => `<option value="${t.wid}" ${t.wid === wid ? 'selected' : ''}>Woche ${t.woche}${t.wid === p.wid ? ' (aktuell)' : ''}</option>`).join('')}</select></label>
  <div class="tabelle"><table><thead><tr><th>Muskel</th><th>Plan</th><th>Gemacht</th><th>Min.</th><th>Max.</th></tr></thead><tbody>${muskeln.map((m) => { const r = plan.richtwerte_wochensaetze[m]; const g = ts.flatMap((t) => t.uebungen).filter((u) => u.muskel === m).reduce((n, u) => n + R.arbeitssaetze(u).length, 0); return `<tr><td>${esc(m)}</td><td>${geplant.filter((u) => u.muskel === m).reduce((n, u) => n + u.saetze, 0)}</td><td><b>${g}</b></td><td>${r?.minimum ?? ''}</td><td>${r?.maximum_bei_2_einheiten ?? ''}</td></tr>`; }).join('')}</tbody></table></div>
  <p class="klein leise">Min. und Max. sind Richtwerte von RP Strength für mittlere bis erfahrene Sportler. In Block 1 und in Erholungswochen liegst du absichtlich darunter.</p>`;
}
function vGewicht() {
  const g = [...S.gewichte].sort((a, b) => b.datum.localeCompare(a.datum));
  const heuteTag = R.isoTag(new Date());
  const mittag = (d) => +new Date(`${d}T12:00:00`);
  const tr = R.gewichtsTrend(g);
  const mittel = R.wochenMittel(g);
  const ist = mittel.map((w) => ({ x: Math.min(mittag(w.woche) + 3 * TAG, mittag(heuteTag)), y: w.kg }));
  const soll = R.gewichtSoll(S.ziele, heuteTag);
  const sollLinie = soll.punkte.map((p) => ({ x: mittag(p.datum), y: p.kg }));
  const stand = mittel.at(-1);
  return `<div class="gewicht-form"><label class="feld"><span>Datum</span><input type="date" id="gd" value="${heuteTag}" max="${heuteTag}"></label><label class="feld"><span>Gewicht in kg</span><input id="gk" inputmode="decimal" autocomplete="off"></label><button class="haupt" data-a="gewicht">Gewicht speichern</button></div>
  ${g.length || sollLinie.length ? `<h2>Gewichtstrend</h2>
  ${sollLinie.length ? `<div class="gewicht-legende klein"><span><i></i>Wochenmittel</span><span><i class="soll"></i>Soll aus deinen Zielen</span></div>` : ''}
  ${diagramm(ist, g.map((x) => ({ x: mittag(x.datum), y: x.kg })), 'kg', sollLinie)}
  ${stand || soll.heute != null ? `${werte([stand && ['Letztes Wochenmittel', `${z(stand.kg, 1)} kg`], soll.heute != null && ['Soll heute', `${z(soll.heute, 1)} kg`]])}` : ''}
  <p class="klein leise">${tr ? `Trend <b>${tr.kg > 0 ? '+' : ''}${z(tr.kg, 1)} kg pro Woche</b> (${z(tr.prozent, 1)} %)` : 'Für einen Trend braucht es zwei Wochen mit je mindestens drei Messungen.'}</p>` : '<p class="leise">Wieg dich morgens. Aus mehreren Messungen wird ein Wochenmittel.</p>'}
  ${g.length ? `<ul class="liste">${g.slice(0, 40).map((x) => `<li><span>${esc(datum(mittag(x.datum)))}</span><span class="rechts">${z(x.kg, 1)} kg</span><button class="weg" data-a="gweg" data-v="${esc(x.datum)}" aria-label="Eintrag vom ${esc(datum(mittag(x.datum)))} löschen">×</button></li>`).join('')}</ul>` : ''}`;
}

// ---------- Fortschrittsfotos ----------

const fotoDatum = (tag) => datum(`${tag}T12:00:00`, { day: 'numeric', month: 'long', year: 'numeric' });

function fotoURL(blob) {
  const url = URL.createObjectURL(blob);
  fotoURLs.push(url);
  return url;
}

function vFotos() {
  const foto = fotos.find((x) => x.id === ansicht.foto);
  if (foto) return `<button class="text zurueck" data-a="fotoZurueck">Zurück zu den Fotos</button>
    <h2>${esc(fotoDatum(foto.tag))}</h2><img class="fortschrittsfoto" src="${fotoURL(foto.blob)}" alt="Fortschrittsfoto vom ${esc(fotoDatum(foto.tag))}">
    <div class="reihe"><button data-a="fotoExport">Foto sichern</button><button class="gefahr" data-a="fotoWeg">Foto löschen</button></div>`;
  return `<h2>Fortschrittsfotos</h2><p class="leise">Die Fotos bleiben auf diesem Gerät. Über „Foto sichern“ kannst du einzelne Bilder exportieren. Die JSON-Sicherung enthält keine Fotos.</p>
    <button class="haupt" data-a="fotoWaehlen">Foto hinzufügen</button><input id="fotoDatei" type="file" accept="image/jpeg,image/png,.jpg,.jpeg,.png" hidden>
    ${fotos.length ? `<div class="fotogalerie">${fotos.map((x) => `<button data-a="fotoAnsehen" data-v="${esc(x.id)}"><img src="${fotoURL(x.blob)}" alt="" loading="lazy"><span>${esc(fotoDatum(x.tag))}</span></button>`).join('')}</div>` : '<p class="leise">Noch keine Fotos gespeichert.</p>'}`;
}

async function fotoLesen(datei) {
  // Die Datei aus der Fotoauswahl einlesen, solange der Picker sie noch bereitstellt.
  const bytes = await datei.arrayBuffer();
  if (!bytes.byteLength) throw new Error('Das Foto ist leer.');
  const typ = datei.type || (/\.png$/i.test(datei.name) ? 'image/png' : 'image/jpeg');
  const url = URL.createObjectURL(new Blob([bytes], { type: typ }));
  try {
    const bild = new Image();
    await new Promise((ok, nein) => {
      bild.onload = ok;
      bild.onerror = () => nein(new Error('Das Bildformat konnte nicht geöffnet werden.'));
      bild.src = url;
    });
    if (!bild.naturalWidth || !bild.naturalHeight) throw new Error('Das Foto hat keine gültige Größe.');
    const faktor = Math.min(1, 1600 / Math.max(bild.naturalWidth, bild.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bild.naturalWidth * faktor));
    canvas.height = Math.max(1, Math.round(bild.naturalHeight * faktor));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bild, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.88));
    if (!blob) throw new Error('Das Foto lässt sich nicht speichern.');
    return blob;
  } finally { URL.revokeObjectURL(url); }
}

let fotoSpeichert = false;
async function fotoHinzufuegen(datei) {
  if (fotoSpeichert) return;
  fotoSpeichert = true;
  try {
    let blob;
    try { blob = await fotoLesen(datei); } catch {
      await frage('Foto nicht lesbar', '<p>Das gewählte Bild konnte nicht geöffnet werden. Versuch es mit einem JPEG oder PNG aus „Dateien“.</p>', [['ok', 'Verstanden', 'haupt']]);
      return;
    }
    const heute = R.isoTag(new Date());
    const wahl = await frage('Fortschrittsfoto hinzufügen', zielFeld('fotoTag', 'Aufnahmedatum', heute, `type="date" max="${heute}"`), [['ja', 'Speichern', 'haupt'], ['nein', 'Abbrechen']]);
    if (wahl !== 'ja') return;
    const tag = $('#fotoTag').value;
    if (!tag || tag > heute) { melde('Wähl ein gültiges Aufnahmedatum.'); return; }
    const foto = { id: neueId(), tag, zeit: Date.now(), blob };
    if (await sicher(DB.fotoSpeichern(foto))) {
      fotos = await DB.fotosLesen();
      fotos.sort((a, b) => b.tag.localeCompare(a.tag) || b.zeit - a.zeit);
      ansicht = { tab: 'verlauf', sub: 'fotos', foto: foto.id };
      zeige(true);
    }
  } finally { fotoSpeichert = false; }
}

async function fotoWeg() {
  const id = ansicht.foto;
  if (await frage('Foto löschen?', '<p>Das Foto wird von diesem Gerät gelöscht.</p>', [['nein', 'Behalten', 'haupt'], ['ja', 'Löschen', 'gefahr']]) !== 'ja') return;
  if (await sicher(DB.fotoLoeschen(id))) {
    fotos = fotos.filter((f) => f.id !== id);
    delete ansicht.foto;
    zeige(true);
  }
}

// ---------- Ziele ----------

function vZiele() {
  const monate = ansicht.zielMonate || '3';
  const wahl = waehler('zielMonate', 'Ziele', monate, [['3', '3 Monate'], ['6', '6 Monate'], ['ernaehrung', 'Ernährung']]);
  if (monate === 'ernaehrung') return `<h2>Ziele</h2>${wahl}${ernaehrungAnsicht()}`;
  const liste = S.ziele.filter((x) => String(x.monate) === monate).sort((a, b) => a.bis.localeCompare(b.bis));
  return `<h2>Ziele</h2>${wahl}
  ${liste.length ? `<ul class="karten">${liste.map(zielKarte).join('')}</ul>` : '<p class="leise">Für diesen Zeitraum hast du noch kein Ziel.</p>'}
  <button class="haupt" data-a="zielNeu">Ziel hinzufügen</button>`;
}

function ernaehrungsGewicht(p) {
  const heute = R.isoTag(new Date());
  const fertig = R.wochenMittel(S.gewichte.filter((g) => g.datum <= heute))
    .filter((w) => w.n >= 3 && w.woche >= R.isoTag(new Date(Date.now() - 28 * TAG)));
  return fertig.at(-1)?.kg ?? p.gewicht;
}

function ernaehrungTageswerte(p) {
  const kg = ernaehrungsGewicht(p);
  const werte = R.ernaehrungsZiele(p, kg);
  return { kg, kcal: p.kcal ?? werte.kcal, eiweiss: p.eiweiss ?? werte.eiweiss };
}

function ernaehrungKurz() {
  const p = einst().ernaehrung;
  if (!p) return '<button data-a="ernaehrungOeffnen">Ernährung<small>Einrichten</small></button>';
  const { kcal, eiweiss } = ernaehrungTageswerte(p);
  return `<button data-a="ernaehrungOeffnen">Ernährung<small>${z(kcal, 0)} kcal</small><small>${z(eiweiss, 0)} g Eiweiß</small></button>`;
}

function ernaehrungAnsicht() {
  const p = einst().ernaehrung;
  if (!p) return '<h3>Ernährung</h3><p>Berechne einen Startwert für Kalorien und Eiweiß. Deine Angaben bleiben auf diesem Gerät.</p><button class="haupt" data-a="ernaehrungEdit">Ernährung einrichten</button>';
  const { kg, kcal, eiweiss } = ernaehrungTageswerte(p);
  const trend = R.kalorienAnpassung(p, S.gewichte, kcal);
  return `<h3>Ernährung</h3><p><b>${z(kcal, 0)} kcal</b> und <b>${z(eiweiss, 0)} g Eiweiß</b> pro Tag</p>
    <p class="klein leise">Berechnet mit ${z(kg, 1)} kg Körpergewicht und einer Abnahme von ${z(p.kgProWoche)} kg pro Woche. Eigene Zielwerte haben Vorrang.</p>
    <button data-a="ernaehrungEdit">Angaben und Ziele ändern</button>
    ${trend ? `<p>Gewichtstrend: ${z(trend.tempo, 2)} kg Abnahme pro Woche. Neuer Vorschlag: <b>${z(trend.kcal, 0)} kcal</b> pro Tag.</p><button data-a="ernaehrungUebernehmen">Vorschlag übernehmen</button>` : '<p class="klein leise">Für einen Anpassungsvorschlag braucht die App drei abgeschlossene Wochen in Folge mit je mindestens drei Gewichtseinträgen.</p>'}`;
}

let ernaehrungSpeichert = false;
async function ernaehrungSpeichern(neu) {
  if (ernaehrungSpeichert) return;
  ernaehrungSpeichert = true;
  try {
    const daten = { ...einst(), ernaehrung: neu };
    if (await sicher(DB.zustandSpeichern('einstellungen', daten))) {
      S.einstellungen = daten;
      zeige();
      melde('Ernährungsziele gespeichert');
    }
  } finally { ernaehrungSpeichert = false; }
}

async function ernaehrungEdit() {
  if (ernaehrungSpeichert) return;
  const alt = einst().ernaehrung;
  let p = alt || { formel: 'm', alter: '', groesse: einst().groesse ?? '', gewicht: [...S.gewichte].sort((a,b) => a.datum.localeCompare(b.datum)).at(-1)?.kg ?? einst().startgewicht ?? '', aktivitaet: 1.4, kgProWoche: 0.5, kcal: null, eiweiss: einst().eiweiss };
  let fehler = '';
  for (;;) {
    const wahl = await frage('Ernährungsziele', `
      ${fehler ? `<p role="alert">${fehler}</p>` : ''}
      <label class="feld"><span>Formel für den Energiebedarf</span><select id="ef"><option value="m" ${p.formel === 'm' ? 'selected' : ''}>Männlich</option><option value="w" ${p.formel === 'w' ? 'selected' : ''}>Weiblich</option></select></label>
      ${zielFeld('ea', 'Alter', p.alter, 'inputmode="numeric"')}
      ${zielFeld('eh', 'Größe in cm', p.groesse, 'inputmode="decimal"')}
      ${zielFeld('ew', 'Aktuelles Gewicht in kg', p.gewicht, 'inputmode="decimal"')}
      <label class="feld"><span>Aktivität inklusive Training</span><select id="eaktiv">${[[1.4, 'Wenig Bewegung im Alltag'], [1.55, 'Regelmäßig auf den Beinen'], [1.7, 'Viel Bewegung'], [1.9, 'Sehr aktiv']].map(([v,n]) => `<option value="${v}" ${v === p.aktivitaet ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      ${zielFeld('etempo', 'Angestrebte Abnahme in kg pro Woche', p.kgProWoche, 'inputmode="decimal"')}
      ${zielFeld('ekcal', 'Eigenes Kalorienziel in kcal (optional)', p.kcal, 'inputmode="numeric"')}
      ${zielFeld('eeiw', 'Eigenes Eiweißziel in g (optional)', p.eiweiss, 'inputmode="numeric"')}
    `, [['ja', 'Speichern', 'haupt'], ['nein', 'Abbrechen']]);
    if (wahl !== 'ja') return;
    const n = (id) => leseZahl($(`#${id}`).value);
    p = {
      formel: $('#ef').value, alter: n('ea'), groesse: n('eh'), gewicht: n('ew'),
      aktivitaet: n('eaktiv'), kgProWoche: n('etempo'), kcal: n('ekcal'), eiweiss: n('eeiw'),
      seit: R.isoTag(new Date()),
    };
    if (R.pruefeErnaehrung(p)) return ernaehrungSpeichern(p);
    fehler = 'Prüf Alter, Größe und Gewicht. Gib eine Abnahme zwischen 0 und 0,75 kg pro Woche ein. Eigene Ziele müssen zwischen 1.500 und 6.000 kcal beziehungsweise 30 und 300 g Eiweiß liegen.';
  }
}

async function ernaehrungUebernehmen() {
  const p = einst().ernaehrung;
  if (!p) return;
  const kg = ernaehrungsGewicht(p);
  const trend = R.kalorienAnpassung(p, S.gewichte, p.kcal ?? R.ernaehrungsZiele(p, kg).kcal);
  if (trend) await ernaehrungSpeichern({ ...p, kcal: trend.kcal, seit: R.isoTag(new Date()) });
}

function zielKarte(ziel) {
  const heute = R.isoTag(new Date());
  const f = R.zielFortschritt(ziel, S.trainings, S.gewichte, heute);
  const name = R.ZIEL_ARTEN[ziel.art];
  const id = esc(ziel.id);
  const tag = (x) => datum(`${x}T12:00:00`, { day: 'numeric', month: 'short', year: 'numeric' });
  const wert = (x) => x == null ? '–' : `${z(x, 1)}${ziel.art === 'gewicht' ? ' kg' : ''}`;
  const wiederholungen = ['klimmzuege', 'liegestuetze'].includes(ziel.art);
  const standInfo = {
    gewicht: 'Letztes Wochenmittel mit mindestens drei Messungen im Zielzeitraum.',
    trainings: 'Abgeschlossene Trainings im Zielzeitraum.',
    klimmzuege: 'Bester Satz ohne Band und Zusatzgewicht oder eingetragener Test.',
    liegestuetze: 'Bester eingetragener Test im Zielzeitraum.',
  }[ziel.art];
  return `<li><div class="ziel-karte"><div class="titelzeile"><h3>${name}</h3><button class="weg" data-a="zielWeg" data-v="${id}" aria-label="Ziel ${name} entfernen">×</button></div>
    <p class="klein leise">${tag(ziel.von)} – ${tag(ziel.bis)}</p>${f.erreicht ? '<p class="klein gut">✓ Ziel erreicht</p>' : heute > ziel.bis ? '<p class="klein leise">Zeitraum beendet</p>' : ''}
    ${werte([['Start', wert(ziel.start)], ['Stand', wert(f.stand)], ['Ziel', wert(ziel.ziel)]])}
    ${f.stand == null ? '<p class="klein leise">Noch kein Messwert für dieses Ziel.</p>' : `<progress value="${f.prozent}" max="100" aria-label="Fortschritt: ${name}">${f.prozent} %</progress>`}
    <p class="klein leise">${standInfo}</p>
    <div class="reihe">${wiederholungen ? `<button data-a="zielTest" data-v="${id}">Test eintragen</button>` : ''}
      <button data-a="zielEdit" data-v="${id}">Bearbeiten</button></div>
  </div></li>`;
}

let zielSpeichert = false;
async function zielSpeichern(ziel, id = ziel.id) {
  if (zielSpeichert) return;
  zielSpeichert = true;
  try {
    await sicher(DB.zielAendern(id, ziel).then((ziele) => { S.ziele = ziele; }));
    zeige();
  } finally { zielSpeichert = false; }
}

const zielFinden = (id) => S.ziele.find((x) => x.id === id);
const zielFeld = (id, label, value, attrs = '') => `<label class="feld"><span>${label}</span><input id="${id}" value="${esc(value)}" ${attrs}></label>`;

async function zielNeu() {
  if (zielSpeichert) return;
  const monate = Number(ansicht.zielMonate || 3);
  const art = await frage('Was möchtest du erreichen?', '', [
    ...Object.entries(R.ZIEL_ARTEN).map(([id, name]) => [id, name]),
    ['abbruch', 'Abbrechen'],
  ]);
  if (!Object.hasOwn(R.ZIEL_ARTEN, art)) return;
  const von = R.isoTag(new Date());
  const letztesGewicht = [...S.gewichte].sort((a, b) => a.datum.localeCompare(b.datum)).at(-1)?.kg;
  const start = art === 'trainings' ? 0 : art === 'gewicht' ? letztesGewicht ?? '' : '';
  await zielForm({ id: neueId(), art, monate, von, bis: R.zielTermin(von, monate), start, ziel: '', tests: [] });
}

async function zielForm(eintrag) {
  let ziel = { ...eintrag };
  let fehler = '';
  for (;;) {
    const gewicht = ziel.art === 'gewicht';
    const einheit = gewicht ? ' (kg)' : ziel.art === 'trainings' ? ' (Einheiten)' : ' (Wdh.)';
    const input = gewicht ? 'inputmode="decimal"' : 'inputmode="numeric"';
    const antwort = frage(R.ZIEL_ARTEN[ziel.art], `
      ${fehler ? `<p role="alert">${fehler}</p>` : ''}
      <p class="leise">Zeitraum: ${ziel.monate} Monate. Der vorgeschlagene Zieltermin ist änderbar.</p>
      ${zielFeld('zielVon', 'Startdatum', ziel.von, 'type="date"')}
      ${zielFeld('zielBis', 'Zieldatum', ziel.bis, 'type="date"')}
      ${ziel.art === 'trainings' ? '' : zielFeld('zielStart', `Startwert${einheit}`, ziel.start, input)}
      ${zielFeld('zielWert', `Zielwert${einheit}`, ziel.ziel, input)}
    `, [['ja', 'Speichern', 'haupt'], ['nein', 'Abbrechen']]);
    const vonFeld = $('#zielVon');
    const bisFeld = $('#zielBis');
    let empfohlen = vonFeld.value ? R.zielTermin(vonFeld.value, ziel.monate) : '';
    vonFeld.addEventListener('change', () => {
      if (!vonFeld.value) return;
      const neu = R.zielTermin(vonFeld.value, ziel.monate);
      if (!bisFeld.value || bisFeld.value === empfohlen) bisFeld.value = neu;
      empfohlen = neu;
    });
    if (await antwort !== 'ja') return;
    const start = ziel.art === 'trainings' ? 0 : leseZahl($('#zielStart').value);
    const wert = leseZahl($('#zielWert').value);
    ziel = { ...ziel, von: $('#zielVon').value, bis: $('#zielBis').value, start, ziel: wert, geaendert: Date.now() };
    if (R.pruefeZiel(ziel)) return zielSpeichern(ziel);
    fehler = 'Prüf deine Werte und Daten. Das Zieldatum muss nach dem Start liegen und der Zielwert muss sich vom Startwert unterscheiden.';
  }
}

async function zielTest(id) {
  const ziel = zielFinden(id);
  if (!ziel || zielSpeichert) return;
  const heute = R.isoTag(new Date());
  if (heute < ziel.von) { melde('Der Zielzeitraum hat noch nicht begonnen.'); return; }
  const max = heute < ziel.bis ? heute : ziel.bis;
  let tag = max;
  let wert = '';
  let fehler = '';
  for (;;) {
    const wahl = await frage('Test eintragen', `
      ${fehler ? `<p role="alert">${fehler}</p>` : ''}
      <p>${R.ZIEL_ARTEN[ziel.art]}</p>
      ${zielFeld('testTag', 'Datum', tag, `type="date" min="${esc(ziel.von)}" max="${esc(max)}"`)}
      ${zielFeld('testWert', 'Saubere Wiederholungen am Stück', wert, 'inputmode="numeric"')}
      <p class="klein leise">Ein neuer Test am selben Datum ersetzt den bisherigen.</p>
    `, [['ja', 'Speichern', 'haupt'], ['nein', 'Abbrechen']]);
    if (wahl !== 'ja') return;
    tag = $('#testTag').value;
    wert = leseZahl($('#testWert').value);
    const neu = { ...ziel, tests: [...ziel.tests.filter((t) => t.tag !== tag), { tag, wert }], geaendert: Date.now() };
    if (tag >= ziel.von && tag <= max && R.pruefeZiel(neu)) return zielSpeichern(neu);
    fehler = 'Wähle ein Datum im Zielzeitraum und gib eine ganze Wiederholungszahl ein.';
  }
}

async function zielWeg(id) {
  if (!zielFinden(id) || zielSpeichert) return;
  if (await frage('Ziel entfernen?', '<p>Das Ziel und die dazu eingetragenen Tests werden gelöscht.</p>', [['nein', 'Behalten', 'haupt'], ['ja', 'Entfernen', 'gefahr']]) === 'ja') await zielSpeichern(null, id);
}

// ---------- Plan ----------

function planAnsicht() {
  const nr = ansicht.block ?? (S.programm.runde ? 2 : 1); const b = plan.bloecke[nr - 1]; const sw = R.satzWoche(S.programm);
  if (ansicht.planEinheit) return planEinheitAnsicht(b, b.einheiten.find((e) => e.id === ansicht.planEinheit));
  const kopf = (w) => `<th class="${w === sw ? 'jetzt' : ''}">W${w}</th>`;
  return `<h1>Plan</h1>${waehler('block', 'Block', String(nr), [['1', 'Block 1'], ['2', 'Block 2']])}
  <p>${nr === 1 ? 'Wiedereinstieg: wenige Sätze, viel Reserve. Halte dein Körpergewicht.' : 'Aufbau beim Abnehmen: mehr Sätze und gemischte Wiederholungen.'} W${b.wochen[4]} ist die Erholungswoche.</p>
  <div class="tabelle"><table><thead><tr><th>Woche</th>${b.wochen.map(kopf).join('')}</tr></thead><tbody><tr><td>Reserve</td>${b.wochen.map((w) => `<td class="${w === sw ? 'jetzt' : ''}">${bereich(plan.zielreserve_je_woche[w])}</td>`).join('')}</tr></tbody></table></div>
  ${b.einheiten.map((e) => `<div class="titelzeile"><h2>${esc(e.name)}</h2><button data-a="planEinheit" data-v="${esc(e.id)}" aria-label="${esc(e.name)} bearbeiten">Bearbeiten</button></div><div class="tabelle"><table><thead><tr><th>Übung</th>${b.wochen.map(kopf).join('')}</tr></thead><tbody>${e.uebungen.map((u) => `<tr><td>${esc(u.name)}<small>${bereich(u.wdh)} Wdh., ${pauseText({ pause: u.pause_sekunden })} Pause</small></td>${b.wochen.map((w) => `<td class="${w === sw ? 'jetzt' : ''}">${u.saetze[w]}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`).join('')}
  <h2>Nachlesen</h2>
  <details><summary>So steigerst du dich</summary><p>Reserve heißt: so viele saubere Wiederholungen hättest du noch geschafft.</p><p>Langhantel: etwa 2,5 kg mehr, wenn alles gepasst hat. Kurzhantel: erst mehr Wiederholungen, dann die nächste Stufe. Passt die Reserve nicht, bleibt das Gewicht gleich.</p><p>Kein Muskelkater und besser als geplant: ein Satz mehr. Noch Muskelkater oder knapp: gleich viele Sätze. Schwächer: einmal halbe Sätze.</p></details>
  <details><summary>Ernährung</summary><p>Block 1: Gewicht halten. Ab Block 2: 0,5 bis 1 % pro Woche abnehmen, 6 bis 16 Wochen lang, dann Pause vom Defizit.</p><p>Eiweiß: etwa 1,5 bis 2,2 g pro kg Körpergewicht. Der untere Bereich reicht, wenn du Fett zu verlieren hast. Mehr gehen hilft mehr als zusätzliche Sätze.</p></details>
  <details><summary>Herkunft und Quellen</summary><p>Der Plan beruht auf Texten von Mike Israetel und seiner Firma RP Strength. Israetel hat ihn weder geschrieben noch geprüft. Aufteilung, Übungen, genaue Satzzahlen und die Rechenregeln der App sind Anpassungen.</p><p>Die Satzgrenzen sind Durchschnittswerte. Eine Studie von 2024 fand durch eine Deload-Woche keinen Vorteil beim Muskelaufbau. Die Woche dient hier der Erholung.</p><ul>${[['https://rpstrength.com/expert-advice/gym-return-guide', 'Israetel: Gym-Return Guide, 2020'], ['https://doi.org/10.1519/ssc.0000000000000518', 'Israetel und andere: Mesocycle Progression, 2019'], ['https://pmc.ncbi.nlm.nih.gov/articles/PMC10809978/', 'Coleman und andere: Deload-Studie, 2024'], ['https://rpstrength.com/training-volume-landmarks-muscle-growth/', 'RP Strength: Training Volume Landmarks'], ['https://rpstrength.com/blogs/articles/progressing-for-hypertrophy', 'RP Strength: Progressing for Hypertrophy'], ['https://help.rpstrength.com/hc/en-us/sections/32432459907863-Hypertrophy-Hub', 'RP Help Center: Seiten je Muskel']].map(([u, n]) => `<li><a href="${u}" target="_blank" rel="noopener noreferrer">${n}</a></li>`).join('')}</ul></details>`;
}

function planEinheitAnsicht(b, e) {
  return `<button class="text zurueck" data-a="planZurueck">Zurück zum Plan</button><p class="kopfzeile">Block ${b.nr}</p>
  <h1>${esc(e.name)} bearbeiten</h1>
  <p class="leise">Änderungen gelten für neue Trainings in diesem Block. Die Satzzahlen sind die Grundlage für deine Trainingsvorschläge.</p>
  <ul class="liste block">${e.uebungen.map((u, i) => `<li><div><b>${esc(u.name)}</b>
    ${werte(b.wochen.map((w) => [`W${w}`, u.saetze[w]]))}
    <div class="reihe"><button data-a="planUebung" data-v="${i}" aria-label="${esc(u.name)} bearbeiten">Bearbeiten</button>
    <button class="weg" data-a="planEntfernen" data-v="${i}" aria-label="${esc(u.name)} aus dem Plan entfernen" ${e.uebungen.length === 1 ? 'disabled' : ''}>×</button></div>
  </div></li>`).join('')}</ul><button class="haupt" data-a="planUebung">Übung hinzufügen</button>`;
}

function planKontext() {
  const b = plan.bloecke[ansicht.block - 1];
  return { b, e: b.einheiten.find((e) => e.id === ansicht.planEinheit) };
}

let planSpeichert = false;
async function planSpeichern(b, e, uebungen) {
  if (planSpeichert) return false;
  planSpeichert = true;
  try {
    let aenderungen;
    const speichern = DB.planEinheitSpeichern({ block: b.nr, einheit: e.id, uebungen });
    if (!await sicher(speichern.then((x) => { aenderungen = x; }))) return false;
    S.planAenderungen = aenderungen;
    plan = R.mitPlanAenderungen(originalPlan, aenderungen);
    zeige();
    melde('Plan gespeichert');
    return true;
  } finally { planSpeichert = false; }
}

async function planUebung(index) {
  if (planSpeichert) return;
  const { b, e } = planKontext();
  const alt = index == null ? null : e.uebungen[Number(index)];
  const muskeln = [...new Set(originalPlan.bloecke.flatMap((x) => x.einheiten.flatMap((y) => y.uebungen.map((u) => u.muskel))))];
  const optionen = (liste, wert) => liste.map(([id, label]) => `<option value="${esc(id)}" ${id === wert ? 'selected' : ''}>${esc(label)}</option>`).join('');
  const nummer = (id, label, wert, min, max) => `<label class="feld"><span>${label}</span><input id="${id}" type="number" inputmode="numeric" min="${min}" max="${max}" step="1" value="${wert}"></label>`;
  let u = alt || { name: '', muskel: muskeln[0], geraet: 'kurzhantel', wdh: [8, 12], pause_sekunden: [90, 90], je_seite: false, braucht_ablagen: false, hinweis: '', saetze: Object.fromEntries(b.wochen.map((w) => [w, 2])) };
  let fehler = '';
  for (;;) {
    const wahl = await frage(alt ? 'Übung bearbeiten' : 'Übung hinzufügen', `
      ${fehler ? `<p role="alert">${fehler}</p>` : ''}
      <label class="feld"><span>Name</span><input id="planName" maxlength="120" value="${esc(u.name)}"></label>
      <label class="feld"><span>Muskelgruppe</span><select id="planMuskel">${optionen(muskeln.map((m) => [m, m]), u.muskel)}</select></label>
      <label class="feld"><span>Gerät</span><select id="planGeraet">${optionen(Object.entries(R.PLAN_GERAETE), u.geraet)}</select></label>
      <div class="reihe">${nummer('planWdhMin', 'Wdh. von', u.wdh[0] ?? '', 1, 1000)}${nummer('planWdhMax', 'Wdh. bis', u.wdh[1] ?? '', 1, 1000)}</div>
      <div class="reihe">${nummer('planPauseMin', 'Pause von (s)', u.pause_sekunden[0] ?? '', 0, 3600)}${nummer('planPauseMax', 'Pause bis (s)', u.pause_sekunden[1] ?? '', 0, 3600)}</div>
      <label class="schalter"><span>Gewicht und Wiederholungen je Seite</span><input id="planSeite" type="checkbox" ${u.je_seite ? 'checked' : ''}></label>
      <label class="schalter"><span>Ohne Sicherheitsablagen mindestens 2 Reserve</span><input id="planAblage" type="checkbox" ${u.braucht_ablagen ? 'checked' : ''}></label>
      <label class="feld"><span>Ausführungshinweis</span><input id="planHinweis" maxlength="1000" value="${esc(u.hinweis)}"></label>
      <h3>Sätze je Woche</h3><div class="reihe">${b.wochen.map((w) => nummer(`planW${w}`, `Woche ${w}`, u.saetze[w] ?? '', 1, 49)).join('')}</div>
      ${alt ? '<p class="klein leise">Ein anderer Name oder ein anderes Gerät beginnt einen neuen Übungsverlauf. Alte Einträge bleiben im Verlauf.</p>' : ''}
      `, [['ja', 'Speichern', 'haupt'], ['nein', 'Abbrechen']]);
    if (wahl !== 'ja') return;
    const n = (id) => leseZahl($(`#${id}`).value);
    const name = $('#planName').value.trim();
    const geraet = $('#planGeraet').value;
    u = {
      id: alt?.name === name && alt.geraet === geraet ? alt.id : `eigen:${neueId()}`,
      name, geraet, muskel: $('#planMuskel').value,
      wdh: [n('planWdhMin'), n('planWdhMax')], pause_sekunden: [n('planPauseMin'), n('planPauseMax')],
      je_seite: $('#planSeite').checked, braucht_ablagen: $('#planAblage').checked,
      hinweis: $('#planHinweis').value.trim(), saetze: Object.fromEntries(b.wochen.map((w) => [w, n(`planW${w}`)])),
    };
    const uebungen = alt ? e.uebungen.map((x) => x === alt ? u : x) : [...e.uebungen, u];
    if (R.pruefePlanAenderungen([{ block: b.nr, einheit: e.id, uebungen }], originalPlan)) {
      await planSpeichern(b, e, uebungen);
      return;
    }
    fehler = 'Gib der Übung einen Namen und prüfe Wiederholungen, Pausen und Satzzahlen. Pro Woche sind 1 bis 49 ganze Sätze möglich.';
  }
}

async function planEntfernen(index) {
  if (planSpeichert) return;
  const { b, e } = planKontext();
  const u = e.uebungen[Number(index)];
  if (e.uebungen.length < 2) return;
  if (await frage(`${u.name} entfernen?`, '<p>Die Übung entfällt in zukünftigen Trainings dieser Einheit. Deine Einträge bleiben im Verlauf.</p>', [['nein', 'Behalten', 'haupt'], ['ja', 'Entfernen', 'gefahr']]) === 'ja') {
    await planSpeichern(b, e, e.uebungen.filter((x) => x !== u));
  }
}

// ---------- Einstellungen ----------

const GROESSEN = [25, 20, 15, 10, 5, 2.5, 2, 1.25, 1, 0.5];
function einstAnsicht() {
  const e = einst(); const p = S.programm; const feld = (k, n, w) => `<label class="feld"><span>${n}</span><input data-i="e-${k}" inputmode="decimal" autocomplete="off" value="${w == null ? '' : z(w)}"></label>`; const sch = (k, n) => `<label class="schalter"><span>${n}</span><input type="checkbox" data-i="s-${k}" ${e[k] ? 'checked' : ''}></label>`;
  return `<h1>Einstellungen</h1>
  <h2>Ausstattung</h2>${sch('ablagen', 'Mein Rack hat Sicherheitsablagen')}<p class="klein leise">Ohne Ablagen bleiben bei Bankdrücken und Kniebeugen immer mindestens 2 Wiederholungen Reserve.</p>
  ${feld('stange', 'Gewicht der Langhantelstange in kg', e.stange)}
  <h3>Anzahl deiner Scheiben für die Langhantel</h3><p class="klein leise">Lässt du alles leer, rechnet die App mit Schritten von 2,5 kg.</p><div class="scheibenliste">${GROESSEN.map((g) => `<label><span>${z(g)} kg</span><input data-i="scheibe" data-v="${g}" inputmode="numeric" value="${e.scheiben.find((s) => s.kg === g)?.anzahl ?? ''}" placeholder="0"></label>`).join('')}</div>
  ${feld('khSprung', 'Kleinster Gewichtssprung einer Kurzhantel in kg', e.khSprung)}
  <h3>Bänder, stärkste Hilfe zuerst</h3>${e.baender.map((b, i) => `<div class="band"><input data-i="bandname" data-v="${i}" value="${esc(b.name)}" maxlength="40" aria-label="Name des Bands ${i + 1}"><button data-a="bandhoch" data-v="${i}" aria-label="${esc(b.name)} nach oben" ${i ? '' : 'disabled'}>↑</button><button data-a="bandrunter" data-v="${i}" aria-label="${esc(b.name)} nach unten" ${i < e.baender.length - 1 ? '' : 'disabled'}>↓</button><button class="weg" data-a="bandweg" data-v="${i}" aria-label="${esc(b.name)} löschen">×</button></div>`).join('')}<button data-a="bandneu">Band hinzufügen</button>
  <h2>Training</h2>${sch('ton', 'Ton am Ende der Pause')}${sch('lautlos', 'Ton auch im Lautlos-Modus')}<button data-a="tontest">Ton testen</button><p class="klein leise">„Auch im Lautlos-Modus“ betrifft das iPhone. Laufende Musik kann dadurch anhalten. Ohne diese Einstellung bleibt der Ton stumm, solange das iPhone auf lautlos steht.</p>${sch('vibration', 'Vibration am Ende der Pause')}${sch('wach', 'Bildschirm beim Training anlassen')}<p class="klein leise">Bei gesperrtem Bildschirm kommt kein Signal. Die Restzeit stimmt trotzdem, wenn du zurückkehrst. Auf dem iPhone gibt es keine Vibration.</p>
  <h3>Design</h3>${waehler('design', 'Design', e.design, [['dunkel', 'Dunkel'], ['hell', 'Hell']])}
  <h2>Körper</h2><p class="klein leise">Freiwillig.</p>${feld('groesse', 'Größe in cm', e.groesse)}${feld('startgewicht', 'Startgewicht in kg', e.startgewicht)}${feld('eiweiss', 'Eiweißziel in g pro Tag', e.eiweiss)}${e.startgewicht ? `<p class="klein leise">Orientierung aus dem Plan: ${z(e.startgewicht * 1.54, 0)} bis ${z(e.startgewicht * 2.2, 0)} g.</p>` : ''}
  ${abAnsicht()}
  <h2>Sicherung</h2><p>${e.letzterExport ? `Letzte Sicherung: ${esc(datum(e.letzterExport, { day: 'numeric', month: 'long', year: 'numeric' }))}.` : 'Noch keine Sicherung.'} ${dauerhaft === true ? 'Der Browser hat dauerhaften Speicher zugesagt.' : 'Der Browser sichert den Speicher nicht dauerhaft zu. Sichere regelmäßig.'}</p><div class="reihe"><button data-a="export">Sicherung speichern</button><button data-a="import">Sicherung laden</button><button data-a="csv">Tabelle für Excel</button></div><input type="file" id="datei" accept=".json,application/json" hidden>
  <h2>Programm</h2><p>Du bist in Woche ${R.wochenNummer(p)}.</p><div class="reihe"><button data-a="setzen">Woche und Einheit ändern</button><button data-a="neustart">Programm neu beginnen</button></div>
  <h2>Daten löschen</h2><button class="gefahr" data-a="alles">Alles löschen</button><p class="klein leise">Version ${VERSION}</p>`;
}
const speichereEinst = () => sicher(DB.zustandSpeichern('einstellungen', S.einstellungen));
const speichereProg = (p) => { S.programm = p; return sicher(DB.zustandSpeichern('programm', p)); };

async function teile(name, inhalt, typ) {
  const datei = new File([inhalt], name, { type: typ });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [datei] })) {
    try { await navigator.share({ files: [datei] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(datei); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); return true;
}
async function exportieren() {
  const jetzt = Date.now(); const d = { app: 'corniw-training', format: R.FORMAT, ziele: S.ziele, planAenderungen: S.planAenderungen, exportiert: new Date().toISOString(), trainings: S.trainings, gewichte: S.gewichte, programm: S.programm, einstellungen: { ...einst(), letzterExport: jetzt } };
  if (await teile(`training-sicherung-${R.isoTag(new Date())}.json`, JSON.stringify(d), 'application/json')) { einst().letzterExport = jetzt; await speichereEinst(); melde('Sicherung erstellt'); zeige(); }
}
async function importieren(datei) {
  let d;
  let vorlage = false;
  try {
    let roh;
    try { roh = JSON.parse(await datei.text()); }
    catch { throw new Error('Die Datei lässt sich nicht lesen. Es wurde nichts geändert.'); }
    vorlage = roh?.app === 'corniw-training-vorlage';
    d = R.pruefeImport(vorlage ? { ...roh, app: 'corniw-training' } : roh, originalPlan);
    if (vorlage && !d.einstellungen.ernaehrung) throw new Error('Die Ernährungsangaben in der Vorlage fehlen.');
  } catch (e) {
    await frage('Import nicht möglich', `<p>${esc(e.message)}</p>`, [['ok', 'Verstanden', 'haupt']]);
    return;
  }
  if (vorlage) {
    const w = await frage('Ziele und Ernährung übernehmen', '<p>Fügt die vorbereiteten Ziele hinzu und übernimmt die Ernährungsangaben. Trainings und Gewichtseinträge bleiben erhalten.</p>', [['ja', 'Übernehmen', 'haupt'], ['nein', 'Abbrechen']]);
    if (w === 'ja' && await sicher(DB.zielVorlageLaden(d))) {
      const daten = await DB.allesLesen();
      S.ziele = daten.ziele;
      S.einstellungen = { ...STANDARD, ...daten.einstellungen };
      ansicht = { tab: 'verlauf', sub: 'ziele' };
      zeige(true);
      melde('Ziele und Ernährung übernommen');
    }
    return;
  }
  const f = d.trainings.filter((t) => t.status === 'fertig').sort((a, b) => a.start - b.start);
  const w = await frage('Sicherung laden', `<p>${f.length} Trainings${f.length ? ` von ${esc(datum(f[0].start, { day: 'numeric', month: 'short', year: 'numeric' }))} bis ${esc(datum(f.at(-1).start, { day: 'numeric', month: 'short', year: 'numeric' }))}` : ''} und ${d.gewichte.length} Gewichtseinträge.</p><p>Auf diesem Gerät: ${fertige().length} Trainings und ${S.gewichte.length} Gewichtseinträge.</p>${verbunden() ? '<p>Beim Ersetzen wird dieses Gerät vom Abgleich getrennt.</p>' : ''}`, [['misch', 'Zusammenführen', 'haupt'], ['ersetz', 'Alles hier ersetzen', 'gefahr'], ['nein', 'Abbrechen']]);
  if (w !== 'misch' && w !== 'ersetz') return;
  const neu = w === 'misch' ? R.zusammenfuehren(S, d) : { trainings: d.trainings, gewichte: d.gewichte, programm: d.programm, ziele: d.ziele, planAenderungen: d.planAenderungen, einstellungen: { ...STANDARD, ...d.einstellungen } };
  const weiter = w === 'misch' ? ab : null; // Beim Ersetzen bleiben Tabelle und andere Geräte unberührt
  if (await sicher(DB.allesErsetzen(neu))) { ab = weiter; if (weiter) await sicher(DB.zustandSpeichern('abgleich', weiter)); S = neu; plan = R.mitPlanAenderungen(originalPlan, S.planAenderungen); design(); melde('Sicherung geladen'); ansicht = { tab: 'heute' }; zeige(true); }
}
async function programmSetzen() {
  if (laufend()) { melde('Beende zuerst das laufende Training.'); return; }
  const p = S.programm;
  const w = await frage('Woche und Einheit ändern', `<label class="feld"><span>Woche</span><select id="pw">${Array.from({ length: Math.max(15, R.wochenNummer(p) + 5) }, (_, i) => `<option value="${i + 1}" ${i + 1 === R.wochenNummer(p) ? 'selected' : ''}>Woche ${i + 1}</option>`).join('')}</select></label><label class="feld"><span>Nächste Einheit</span><select id="pe">${plan.einheiten_reihenfolge.map((id) => `<option value="${id}" ${id === R.naechsteEinheit(plan, p) ? 'selected' : ''}>${esc(einheitPlan(id).name)}</option>`).join('')}</select></label>`, [['ja', 'Übernehmen', 'haupt'], ['nein', 'Abbrechen']]);
  const woche = Number($('#pw')?.value); const e = $('#pe')?.value; if (w !== 'ja') return;
  await speichereProg(R.programmSetzen(p, Math.floor((woche - 1) / 5), ((woche - 1) % 5) + 1, plan.einheiten_reihenfolge.slice(0, plan.einheiten_reihenfolge.indexOf(e)))); ansicht = { tab: 'heute' }; zeige(true);
}

// ---------- Pausentimer, Ton, Bildschirm ----------

let audio; let sperre; let gemeldet = null;
let audioAlt = false; // Die App war im Hintergrund. iOS gibt danach oft keinen Ton mehr aus.
/** Muss aus einer Berührung heraus laufen, sonst lässt der Browser keinen Ton zu. */
function tonFrei() {
  if (!einst().ton) return;
  try {
    // Ohne „playback“ schaltet das iPhone den Ton im Lautlos-Modus stumm
    if (navigator.audioSession) navigator.audioSession.type = einst().lautlos ? 'playback' : 'transient';
    if (audio && (audioAlt || audio.state === 'closed')) { audio.close().catch(() => {}); audio = null; }
    audioAlt = false;
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    audio.resume().catch(() => {});
  } catch { /* kein Ton verfügbar */ }
}
/** Spielt Töne aus [Abstand in s, Höhe in Hz, Dauer in s]. */
async function toene(liste) {
  if (!einst().ton || !audio) return;
  try {
    if (audio.state !== 'running') await Promise.race([audio.resume(), new Promise((ok) => setTimeout(ok, 500))]);
    if (audio.state !== 'running') return;
    for (const [v, hz, s] of liste) {
      const o = audio.createOscillator(); const g = audio.createGain(); const an = audio.currentTime + v;
      o.frequency.value = hz; g.gain.setValueAtTime(0.5, an); g.gain.setValueAtTime(0.5, an + s * 0.6); g.gain.exponentialRampToValueAtTime(0.001, an + s);
      o.connect(g).connect(audio.destination); o.start(an); o.stop(an + s + 0.02);
    }
  } catch { /* kein Ton verfügbar */ }
}
function signal() {
  if (einst().vibration) navigator.vibrate?.([200, 100, 200]);
  toene([[0, 880, 0.18], [0.25, 880, 0.18], [0.5, 1175, 0.4]]);
}
function timerZeigen() {
  const t = laufend(); const el = $('#timer'); const an = Boolean(t?.timer && ansicht.training === t.id && !ansicht.abschluss);
  const rest = t?.timer ? Math.ceil((t.timer.bis - Date.now()) / 1000) : null;
  // Das Signal kommt auch, wenn gerade ein anderer Bereich offen ist
  if (rest != null && rest <= 0 && gemeldet !== t.timer.bis) { gemeldet = t.timer.bis; if (rest > -5) signal(); }
  el.hidden = !an; $('#main').classList.toggle('mit-timer', an); if (!an) return;
  const vorbei = rest <= 0; const art = vorbei ? 'v' : 'l';
  if (el.dataset.art !== art || !el.firstChild) { el.dataset.art = art; el.classList.toggle('vorbei', vorbei); el.innerHTML = vorbei ? '<div><b role="status">Pause vorbei</b><button data-a="tweg">OK</button></div>' : '<div><b role="timer" aria-label="Restliche Pause"></b><button data-a="tzeit" data-v="-15">−15 s</button><button data-a="tzeit" data-v="15">+15 s</button><button data-a="tweg">Weiter</button></div>'; }
  if (!vorbei) el.querySelector('b').textContent = `${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, '0')}`;
}
async function wachHalten() {
  const soll = Boolean((iv || (laufend() && ansicht.training && !ansicht.bearbeiten)) && einst().wach && document.visibilityState === 'visible');
  try { if (soll && (!sperre || sperre.released)) sperre = await navigator.wakeLock?.request('screen'); else if (!soll && sperre) { await sperre.release(); sperre = null; } } catch { /* nicht unterstützt oder Akku schwach */ }
}

// ---------- Intervalltraining ----------

let iv = null; // { teile, conf, start, vorbei, seit, ton }
const ivConf = () => einst().intervall || I.STANDARD_INTERVALL;
const ivAbgelaufen = () => iv.vorbei + (iv.seit ? Date.now() - iv.seit : 0);
const uhr = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
async function ivSetzen(neu) { einst().intervall = { ...structuredClone(ivConf()), ...neu }; await speichereEinst(); zeige(); }

function ivEinstellen() {
  const c = ivConf(); const alle = [...I.UEBUNGEN, ...c.eigene];
  const stufe = (k, name, klein) => `<div class="stufe"><label for="iv-${k}">${name}<small>${klein}</small></label><button data-a="ivMinus" data-v="${k}" aria-label="${name} weniger">−</button><input id="iv-${k}" data-i="ivz" data-v="${k}" inputmode="numeric" autocomplete="off" value="${c[k]}"><button data-a="ivPlus" data-v="${k}" aria-label="${name} mehr">+</button></div>`;
  return `<header class="held"><button class="text zurueck" data-a="tab" data-v="heute">Zurück</button><h1>Intervalltraining</h1>${werte([['Runden', c.runden], ['Dauer', `${uhr(I.gesamt(I.abschnitte(c)))} min`]])}<button class="haupt" data-a="ivStart">Starten</button></header>
  <h2>Aktiv / Pause in Sekunden</h2>
  ${waehler('ivVorlage', 'Sekunden Belastung und Pause', `${c.aktiv}-${c.pause}`, I.VORLAGEN.map(([a, p]) => [`${a}-${p}`, `${a} / ${p}`]))}
  <div class="paar">${stufe('aktiv', 'Aktiv', 's')}${stufe('pause', 'Pause', 's')}${stufe('runden', 'Runden', '')}${c.uebungen.length > 1 ? stufe('rundenpause', 'Rundenpause', 's') : ''}</div>
  <h2>Übungen je Runde</h2><p class="klein leise">Ohne Auswahl läuft nur der Timer. Dann ist jede Runde ein Intervall.</p>
  ${alle.map((n, i) => `<div class="ivzeile"><label class="schalter"><span>${esc(n)}</span><input type="checkbox" data-i="ivu" data-v="${esc(n)}" ${c.uebungen.includes(n) ? 'checked' : ''}></label>${i >= I.UEBUNGEN.length ? `<button class="weg" data-a="ivEigenWeg" data-v="${i - I.UEBUNGEN.length}" aria-label="${esc(n)} löschen">×</button>` : ''}</div>`).join('')}
  <button data-a="ivNeu">Eigene Übung hinzufügen</button>`;
}
async function ivNeu() {
  const w = await frage('Eigene Übung', '<label class="feld"><span>Name</span><input id="ivn" maxlength="80"></label>', [['ja', 'Hinzufügen', 'haupt'], ['nein', 'Abbrechen']]);
  const n = $('#ivn')?.value.trim(); if (w !== 'ja' || !n) return;
  const c = ivConf(); if ([...I.UEBUNGEN, ...c.eigene].includes(n)) { melde('Diese Übung gibt es schon.'); return; }
  if (c.eigene.length >= 20) { melde('Mehr als 20 eigene Übungen gehen nicht.'); return; }
  await ivSetzen({ eigene: [...c.eigene, n], uebungen: [...c.uebungen, n] });
}

function ivStart() {
  if (laufend()) { melde('Beende zuerst das laufende Training.'); return; }
  const c = structuredClone(ivConf()); tonFrei();
  // Reihenfolge wie in der Liste, nicht wie angetippt
  c.uebungen = [...I.UEBUNGEN, ...c.eigene].filter((n) => c.uebungen.includes(n));
  iv = { teile: I.abschnitte(c), conf: c, start: Date.now(), vorbei: 0, seit: Date.now(), ton: null };
  ansicht = { tab: 'heute' }; wachHalten(); zeige(true);
}
const ivLaufAnsicht = () => `<div class="iv" id="iv"><p class="kopfzeile zeile2"><span id="ivrunde"></span><span id="ivnr"></span></p><h1 id="ivart"></h1><p class="ivuhr" id="ivuhr" role="timer"></p><p class="ivname" id="ivname"></p><p class="leise" id="ivdanach"></p><progress id="ivfort" max="100" value="0" aria-label="Fortschritt"></progress><p class="klein leise" id="ivrest"></p>
  <button class="haupt" data-a="ivPause" id="ivpause"></button><div class="reihe"><button data-a="ivZurueck">Zurück</button><button data-a="ivVor">Weiter</button></div><button class="text gefahr" data-a="ivEnde">Beenden</button></div>`;
const IV_ART = { vor: 'Mach dich bereit', aktiv: 'Los', pause: 'Pause', rundenpause: 'Rundenpause' };

function ivTakt() {
  if (!iv || !$('#iv')) return;
  const ms = ivAbgelaufen(); const st = I.stelle(iv.teile, ms);
  if (!st) { ivFertig(); return; }
  const a = iv.teile[st.i]; const naechster = iv.teile.slice(st.i + 1).find((x) => x.art === 'aktiv');
  const setze = (id, t) => { const el = $(id); if (el.textContent !== t) el.textContent = t; };
  if ($('#iv').dataset.art !== a.art) { $('#iv').dataset.art = a.art; randfarbe(); }
  setze('#ivrunde', `Runde ${a.runde} von ${iv.conf.runden}`);
  setze('#ivnr', iv.conf.uebungen.length > 1 ? `Übung ${a.nr} von ${iv.conf.uebungen.length}` : '');
  setze('#ivart', iv.seit ? IV_ART[a.art] : 'Angehalten');
  setze('#ivuhr', uhr(st.rest));
  setze('#ivname', a.art === 'aktiv' ? a.name : a.name ? `Gleich: ${a.name}` : '');
  setze('#ivdanach', a.art === 'aktiv' ? (naechster ? (naechster.name ? `Danach: ${naechster.name}` : '') : 'Letztes Intervall') : '');
  $('#ivfort').value = Math.round(ms / (I.gesamt(iv.teile) * 10));
  setze('#ivrest', `Noch ${uhr(Math.ceil(I.gesamt(iv.teile) - ms / 1000))} min`);
  setze('#ivpause', iv.seit ? 'Anhalten' : 'Fortsetzen');
  if (!iv.seit) return;
  // Jeder Ton genau einmal: Beginn eines Abschnitts und die letzten drei Sekunden
  const neu = iv.abschnitt !== st.i; const marke = `${st.i}:${st.rest}`;
  if (neu) {
    iv.abschnitt = st.i;
    if (a.art === 'aktiv') { toene([[0, 1175, 0.5]]); if (einst().vibration) navigator.vibrate?.(400); } else if (a.art !== 'vor') { toene([[0, 590, 0.5]]); if (einst().vibration) navigator.vibrate?.([150, 100, 150]); }
  } else if (st.rest <= 3 && iv.ton !== marke) toene([[0, 880, 0.12]]);
  iv.ton = marke;
}
function ivAnhalten() { iv.vorbei = ivAbgelaufen(); iv.seit = null; ivTakt(); }
function ivSprung(r) {
  const ms = ivAbgelaufen(); const i = I.stelle(iv.teile, ms)?.i ?? 0;
  // „Zurück“ springt zuerst an den Anfang des Abschnitts, in den ersten zwei Sekunden zum vorigen
  const ziel = r > 0 ? i + 1 : ms - I.beginn(iv.teile, i) > 2000 ? i : Math.max(0, i - 1);
  iv.vorbei = I.beginn(iv.teile, ziel); if (iv.seit) iv.seit = Date.now(); iv.abschnitt = null; ivTakt();
}
function ivEintrag(ms) {
  const p = S.programm; const j = Date.now(); const { aktiv, pause, runden, rundenpause, uebungen } = iv.conf;
  return { id: neueId(), start: iv.start, ende: j, status: 'intervall', einheit: 'intervall', einheitName: 'Intervalltraining', woche: R.wochenNummer(p), wid: p.wid, blockId: p.blockId, uebungen: [], intervall: { aktiv, pause, runden, rundenpause, uebungen, aktivZeit: I.aktivZeit(iv.teile, ms) }, geaendert: j };
}
async function ivSpeichern(ms) {
  const t = ivEintrag(ms); iv = null; wachHalten();
  if (await sicher(DB.trainingSpeichern(t))) { S.trainings.push(t); ansicht = { tab: 'heute', ivFertig: true, ivEintrag: t.id }; } else ansicht = { tab: 'heute' };
  zeige(true);
}
function ivFertig() { const ms = I.gesamt(iv.teile) * 1000; toene([[0, 880, 0.18], [0.25, 1047, 0.18], [0.5, 1319, 0.6]]); if (einst().vibration) navigator.vibrate?.([200, 100, 200, 100, 400]); return ivSpeichern(ms); }
async function ivEnde() {
  if (iv.seit) ivAnhalten();
  const ms = iv.vorbei; const etwas = I.aktivZeit(iv.teile, ms) > 0;
  const w = await frage('Intervalltraining beenden?', etwas ? '<p>Du kannst den Stand bis hierher speichern.</p>' : '', [['nein', 'Weiter trainieren', 'haupt'], ...(etwas ? [['speichern', 'Beenden und speichern']] : []), ['weg', etwas ? 'Verwerfen' : 'Beenden', 'gefahr']]);
  if (w === 'speichern') return ivSpeichern(ms);
  if (w === 'weg') { iv = null; ansicht = { tab: 'heute' }; wachHalten(); zeige(true); }
}
function ivEintragAnsicht() {
  const t = S.trainings.find((x) => x.id === ansicht.ivEintrag); const x = t.intervall;
  return `<header class="held"><p>${ansicht.ivFertig ? 'Gespeichert' : esc(datum(t.start, { day: 'numeric', month: 'long', year: 'numeric' }))}</p><h1>Intervalltraining</h1>${werte([['Dauer', `${minuten(t.ende - t.start)} min`], ['Belastung', `${uhr(x.aktivZeit)} min`]])}</header>
  <p class="leise">Eingestellt: ${x.runden} ${x.runden === 1 ? 'Runde' : 'Runden'} mit ${x.aktiv} s aktiv und ${x.pause} s Pause. Dein Trainingsplan bleibt davon unberührt.</p>
  ${x.uebungen.length ? `<ul class="liste">${x.uebungen.map((n) => `<li><span>${esc(n)}</span></li>`).join('')}</ul>` : ''}
  ${ansicht.ivFertig ? '<button class="haupt" data-a="tab" data-v="heute">Fertig</button>' : '<button class="haupt" data-a="tab" data-v="verlauf">Zurück</button><button class="text gefahr" data-a="ivLoeschen">Eintrag löschen</button>'}`;
}

// ---------- Anzeige und Ereignisse ----------

const design = () => { document.documentElement.dataset.design = einst().design === 'hell' ? 'hell' : 'dunkel'; randfarbe(); };
/** Die Statusleiste des Handys bekommt die Farbe des oberen Bildschirmrands. */
function randfarbe() { const gelb = $('.held') || $('#iv')?.dataset.art === 'aktiv'; $('meta[name=theme-color]').content = gelb ? '#f4c430' : einst().design === 'hell' ? '#f4f4f1' : '#121418'; }
function zeige(oben = false) {
  fotoURLs.splice(0).forEach((url) => URL.revokeObjectURL(url));
  const t = ansicht.training && aktuell(); let h;
  if (t && ansicht.abschluss) h = abschlussAnsicht(t); else if (t) h = trainingAnsicht(t); else if (ansicht.kater) h = katerAnsicht(); else if (ansicht.danach) h = danachAnsicht(); else if (iv) h = ivLaufAnsicht(); else if (ansicht.ivFertig || ansicht.ivEintrag) h = ivEintragAnsicht(); else if (ansicht.intervall) h = ivEinstellen(); else h = { heute, verlauf, plan: planAnsicht, einst: einstAnsicht }[ansicht.tab]();
  const y = scrollY; $('#main').innerHTML = h; $('#nav').hidden = Boolean(iv);
  document.querySelectorAll('nav button').forEach((b) => { if (b.dataset.v === ansicht.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  timerZeigen(); ivTakt(); randfarbe(); scrollTo(0, oben ? 0 : y); if (oben) $('#main').focus({ preventScroll: true });
}

const aktionen = {
  abEinrichten, abVerbinden, abCode, abTrennen, async abJetzt() { if (await abgleichen(true)) melde('Abgeglichen'); },
  intervall() { ansicht = { tab: 'heute', intervall: true }; zeige(true); },
  ivVorlage(v) { const [aktiv, pause] = v.split('-').map(Number); return ivSetzen({ aktiv, pause }); },
  ivPlus: (k) => ivSetzen({ [k]: I.begrenze(k, ivConf()[k] + (k === 'runden' ? 1 : 5)) }),
  ivMinus: (k) => ivSetzen({ [k]: I.begrenze(k, ivConf()[k] - (k === 'runden' ? 1 : 5)) }),
  ivNeu, ivStart,
  ivEigenWeg: (v) => { const n = ivConf().eigene[Number(v)]; return ivSetzen({ eigene: ivConf().eigene.filter((x) => x !== n), uebungen: ivConf().uebungen.filter((x) => x !== n) }); },
  ivPause() { if (iv.seit) ivAnhalten(); else { tonFrei(); iv.seit = Date.now(); iv.ton = null; } ivTakt(); },
  ivVor: () => ivSprung(1), ivZurueck: () => ivSprung(-1), ivEnde,
  async tontest() { if (!einst().ton) { melde('Der Ton ist ausgeschaltet.'); return; } tonFrei(); await toene([[0, 880, 0.18], [0.25, 880, 0.18], [0.5, 1175, 0.4]]); },
  async wielm() {
    const t = aktuell(); const u = t.uebungen[offen]; const alt = letztesMal(u, t); if (!alt) return;
    const { s } = satzVomLetztenMal(alt, R.arbeitssaetze(u).length + 1);
    u.entwurf = { kg: s.kg ?? null, band: s.band ?? null, wdh: s.wdh, res: s.res ?? u.reserve[0], warm: false };
    await speichereTraining(t); zeige();
  },
  async tab(v) { if (ansicht.bearbeiten && ansicht.training) await editFertig(); ansicht = { tab: v }; wachHalten(); zeige(true); },
  start: (v) => starten(v),
  einheit(v) { ansicht.einheit = v; zeige(); },
  async ueberspringen(v) {
    if (S.programm.frageVariante) { melde('Wähl zuerst, wie der neue Block beginnt.'); return; }
    const e = einheitPlan(v); if (await frage(`${e.name} überspringen?`, '<p>Die Einheit zählt als erledigt, mit null Sätzen. Wenn du nur heute nicht kannst, lass sie einfach stehen.</p>', [['nein', 'Stehen lassen', 'haupt'], ['ja', 'Überspringen']]) !== 'ja') return;
    const p = S.programm; const j = Date.now(); const t = { id: neueId(), start: j, ende: j, status: 'uebersprungen', einheit: v, einheitName: e.name, planSaetze: planSaetzeEinheit(e, p), woche: R.wochenNummer(p), wid: p.wid, blockId: p.blockId, deload: R.istDeload(p), uebungen: [], geaendert: j }; const n = R.einheitErledigt(plan, p, v);
    if (await sicher(DB.trainingUndProgramm(t, n))) { S.trainings.push(t); S.programm = n; ansicht = { tab: 'heute' }; zeige(true); }
  },
  fortsetzen: () => oeffneTraining(laufend()), verwerfen: () => verwerfen(false),
  async variante(v) { await speichereProg({ ...S.programm, variante: v, frageVariante: false }); zeige(); },
  async pause(v) { const f = v === 'woche' ? R.wocheWiederholen : v === 'block' ? R.blockNeuStarten : (p) => p; await speichereProg({ ...f(S.programm), letzteAntwortPause: fertige()[0].id }); zeige(); },
  async deload(v) { if (v === 'ja') await speichereProg(R.deloadVorziehen(S.programm)); else ansicht.deloadNein = S.programm.wid; zeige(); },
  kater(v, k) { ansicht.kater[k] = v; zeige(); }, los: () => anlegen(ansicht.fuer, ansicht.kater), abbrechen() { ansicht = { tab: 'heute' }; zeige(true); },
  oeffne(v) { offen = Number(v); bearbeiteSatz = null; zeige(true); },
  plus: (k) => schritt(k, 1), minus: (k) => schritt(k, -1), fertig: satzFertig,
  satz(v) { bearbeiteSatz = bearbeiteSatz === Number(v) ? null : Number(v); zeige(); },
  async satzok() { const t = aktuell(); const u = t.uebungen[offen]; const f = pruefeSatz(u.saetze[bearbeiteSatz], u); if (f) { melde(f); return; } bearbeiteSatz = null; await speichereTraining(t); zeige(); },
  async satzweg() { const t = aktuell(); t.uebungen[offen].saetze.splice(bearbeiteSatz, 1); bearbeiteSatz = null; await speichereTraining(t); zeige(); },
  async mehr() { const t = aktuell(); const u = t.uebungen[offen]; u.soll = Math.max(u.soll, R.arbeitssaetze(u).length) + 1; await speichereTraining(t); zeige(); },
  async weglassen() { const t = aktuell(); const u = t.uebungen[offen]; u.ausgelassen = true; delete u.entwurf; const n = t.uebungen.findIndex((x) => !uebungFertig(x)); offen = n === -1 ? null : n; await speichereTraining(t); zeige(); },
  async wieder() { const t = aktuell(); const u = t.uebungen[offen]; u.ausgelassen = false; u.schmerz = false; await speichereTraining(t); zeige(); },
  ersetzen: () => ersetzen(aktuell().uebungen[offen]),
  async schmerz() { const t = aktuell(); const u = t.uebungen[offen]; u.schmerz = !u.schmerz; delete u.entwurf; await speichereTraining(t); zeige(); },
  beenden, async zurueck() { ansicht.abschluss = false; const t = aktuell(); t.ende = null; await speichereTraining(t); zeige(true); }, speichern: abschliessen,
  async leistung(v, k) { const t = aktuell(); t.leistungManuell = { ...t.leistungManuell, [k]: v }; await speichereTraining(t); zeige(); },
  sub(v) { ansicht = { tab: 'verlauf', sub: v }; zeige(); }, alle() { ansicht.alle = true; zeige(); },
  monat(v) { const m = ansicht.monat ? new Date(`${ansicht.monat}-01T12:00:00`) : new Date(new Date().getFullYear(), new Date().getMonth(), 1, 12); m.setMonth(m.getMonth() + Number(v)); ansicht.monat = R.isoTag(m).slice(0, 7); zeige(); },
  ansehen(v) { const t = S.trainings.find((x) => x.id === v); if (t.status !== 'intervall') return oeffneTraining(t, true); ansicht = { tab: 'verlauf', ivEintrag: v }; zeige(true); },
  async ivLoeschen() { const id = ansicht.ivEintrag; if (await frage('Eintrag löschen?', '', [['nein', 'Behalten', 'haupt'], ['ja', 'Löschen', 'gefahr']]) === 'ja' && await sicher(DB.trainingLoeschen(id))) { S.trainings = S.trainings.filter((t) => t.id !== id); ansicht = { tab: 'verlauf' }; zeige(true); } },
  async editfertig() { await editFertig(); ansicht = { tab: 'verlauf' }; zeige(true); },
  async loeschen() { if (await frage('Training löschen?', '<p>Das lässt sich nicht rückgängig machen. Deine aktuelle Woche bleibt, wie sie ist.</p>', [['nein', 'Behalten', 'haupt'], ['ja', 'Löschen', 'gefahr']]) !== 'ja') return; const id = ansicht.training; if (await sicher(DB.trainingLoeschen(id))) { S.trainings = S.trainings.filter((t) => t.id !== id); ansicht = { tab: 'verlauf' }; zeige(true); } },
  async gewicht() { const kg = leseZahl($('#gk').value); const d = $('#gd').value; if (!(kg >= 20 && kg <= 400) || !d) { melde('Trag Datum und ein Gewicht zwischen 20 und 400 kg ein.'); return; } const x = { datum: d, kg, geaendert: Date.now() }; if (await sicher(DB.gewichtSpeichern(x))) { S.gewichte = [...S.gewichte.filter((g) => g.datum !== d), x]; melde('Eingetragen'); zeige(); } },
  async gweg(v) { if (await frage('Eintrag löschen?', '', [['nein', 'Behalten', 'haupt'], ['ja', 'Löschen', 'gefahr']]) === 'ja' && await sicher(DB.gewichtLoeschen(v))) { S.gewichte = S.gewichte.filter((g) => g.datum !== v); zeige(); } },
  fotoWaehlen() { if (!fotoSpeichert) $('#fotoDatei').click(); },
  fotoAnsehen(v) { ansicht.foto = v; zeige(true); },
  fotoZurueck() { delete ansicht.foto; zeige(true); },
  fotoWeg,
  fotoExport() {
    const foto = fotos.find((x) => x.id === ansicht.foto);
    if (foto) return teile(`training-foto-${foto.tag}.jpg`, foto.blob, 'image/jpeg');
  },
  ernaehrungOeffnen() {
    ansicht = { tab: 'verlauf', sub: 'ziele', zielMonate: 'ernaehrung' };
    zeige(true);
  },
  zielMonate(v) { ansicht.zielMonate = v; zeige(); },
  zielNeu, zielTest, zielWeg, ernaehrungEdit, ernaehrungUebernehmen,
  zielEdit(v) { const ziel = zielFinden(v); if (ziel && !zielSpeichert) return zielForm(ziel); },
  block(v) { ansicht.block = Number(v); zeige(); },
  planEinheit(v) { ansicht.block ??= S.programm.runde ? 2 : 1; ansicht.planEinheit = v; zeige(true); },
  planZurueck() { delete ansicht.planEinheit; zeige(true); },
  planUebung, planEntfernen,
  async design(v) { einst().design = v; design(); await speichereEinst(); zeige(); },
  async bandneu() { einst().baender.push({ id: neueId(), name: `Band ${einst().baender.length + 1}` }); await speichereEinst(); zeige(); },
  async bandhoch(v) { const b = einst().baender; const i = Number(v); [b[i - 1], b[i]] = [b[i], b[i - 1]]; await speichereEinst(); zeige(); },
  bandrunter: (v) => aktionen.bandhoch(Number(v) + 1),
  async bandweg(v) { if (await frage('Band löschen?', '<p>Alte Einträge bleiben, zeigen aber nur noch „Band“.</p>', [['nein', 'Behalten', 'haupt'], ['ja', 'Löschen', 'gefahr']]) !== 'ja') return; einst().baender.splice(Number(v), 1); await speichereEinst(); zeige(); },
  export: exportieren, import: () => $('#datei').click(), csv: () => teile(`training-saetze-${R.isoTag(new Date())}.csv`, R.csv(S.trainings, einst().baender), 'text/csv'),
  setzen: programmSetzen,
  async neustart() { if (laufend()) { melde('Beende zuerst das laufende Training.'); return; } if (await frage('Programm neu beginnen?', '<p>Du startest wieder in Woche 1. Dein Verlauf bleibt erhalten.</p>', [['nein', 'Abbrechen', 'haupt'], ['ja', 'Neu beginnen']]) !== 'ja') return; await speichereProg(R.programmSetzen(S.programm, 0, 1, [])); ansicht = { tab: 'heute' }; zeige(true); },
  async alles() {
    if (await frage('Alles löschen?', `<p>Alle Trainings, Gewichte, Ziele, Fotos, Planänderungen und Einstellungen verschwinden von diesem Gerät. Speichere vorher eine Sicherung.</p>${verbunden() ? '<p>Die Google-Tabelle und andere Geräte behalten ihre Einträge. Dieses Gerät wird getrennt.</p>' : ''}`, [['nein', 'Abbrechen', 'haupt'], ['ja', 'Weiter', 'gefahr']]) !== 'ja') return;
    if (await frage('Wirklich endgültig löschen?', '<p>Danach hilft nur noch eine Sicherung.</p>', [['nein', 'Abbrechen', 'haupt'], ['ja', 'Endgültig löschen', 'gefahr']]) !== 'ja') return;
    const neu = { trainings: [], ziele: [], planAenderungen: [], gewichte: [], programm: R.neuesProgramm(), einstellungen: structuredClone(STANDARD) }; if (await sicher(DB.allesErsetzen(neu, true))) { ab = null; S = neu; fotos = []; plan = R.mitPlanAenderungen(originalPlan, []); design(); ansicht = { tab: 'heute' }; zeige(true); }
  },
  async tzeit(v) { const t = laufend(); t.timer.bis += Number(v) * 1000; timerZeigen(); await speichereTraining(t); }, async tweg() { const t = laufend(); t.timer = null; timerZeigen(); await speichereTraining(t); },
  update() { updateWill = true; wartend?.postMessage('uebernehmen'); },
};
async function editFertig() {
  const t = aktuell(); if (!t) return;
  t.uebungen.forEach((u) => { delete u.entwurf; u.saetze = u.saetze.filter((s) => !pruefeSatz(s, u)); }); t.leistung = R.leistungenTraining(t, S.trainings); await speichereTraining(t);
}

// Nach einem Neustart der App mitten in der Pause: erste Berührung schaltet den Ton wieder frei
document.addEventListener('click', () => { if (S && (iv?.seit || laufend()?.timer) && (!audio || audioAlt || audio.state !== 'running')) tonFrei(); });
document.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) aktionen[b.dataset.a]?.(b.dataset.v, b.dataset.k); });
document.addEventListener('focusin', (e) => { if (e.target.matches('.stufe input')) setTimeout(() => e.target.select(), 0); });
document.addEventListener('input', (e) => {
  const k = e.target.dataset.i;
  if (['kg', 'wdh', 'res'].includes(k)) { const w = leseZahl(e.target.value); setzeWert(k, Number.isNaN(w) ? -1 : w); if (k === 'kg') $('#scheiben').textContent = scheibenText(Number.isNaN(w) ? null : w, aktuell().uebungen[offen]); }
  if (k === 'notiz') { const t = aktuell(); t.uebungen[offen].notiz = e.target.value; speichereTraining(t); }
});
document.addEventListener('change', async (e) => {
  const el = e.target; const k = el.dataset.i; const v = el.dataset.v;
  if (el.id === 'fotoDatei' && el.files[0]) {
    try { await fotoHinzufuegen(el.files[0]); }
    finally { el.value = ''; }
  }
  if (el.id === 'datei' && el.files[0]) { const f = el.files[0]; el.value = ''; await importieren(f); }
  if (k === 'ivz') { const n = leseZahl(el.value); if (n == null || Number.isNaN(n)) { melde('Trag eine gültige Zahl ein.'); zeige(); return; } await ivSetzen({ [v]: I.begrenze(v, n) }); }
  if (k === 'ivu') await ivSetzen({ uebungen: el.checked ? [...ivConf().uebungen, v] : ivConf().uebungen.filter((x) => x !== v) });
  if (k === 'warm') { setzeWert('warm', el.checked); zeige(); }
  if (k === 'band') setzeWert('band', el.value || null);
  if (k === 'uebung') { ansicht.uebung = el.value; zeige(); }
  if (k === 'wid') { ansicht.wid = Number(el.value); zeige(); }
  if (k === 'tdatum' && el.value) { const t = aktuell(); const [j, m, d] = el.value.split('-').map(Number); const n = new Date(t.start); n.setFullYear(j, m - 1, d); const ds = n - t.start; t.start = +n; if (t.ende) t.ende += ds; await speichereTraining(t); zeige(); }
  if (k?.startsWith('s-')) { einst()[k.slice(2)] = el.checked; await speichereEinst(); }
  if (k?.startsWith('e-')) { const n = leseZahl(el.value); const f = k.slice(2); const pflicht = f === 'stange' || f === 'khSprung'; if (Number.isNaN(n) || (pflicht && (n == null || n > 100)) || (f === 'khSprung' && !(n > 0))) { melde('Trag eine gültige Zahl ein.'); el.value = z(einst()[f]).replace('–', ''); return; } einst()[f] = n; await speichereEinst(); if (f === 'startgewicht') zeige(); }
  if (k === 'scheibe') { const n = leseZahl(el.value) ?? 0; if (!Number.isInteger(n) || n > 40) { melde('Trag eine ganze Zahl bis 40 ein.'); el.value = ''; return; } const kg = Number(v); einst().scheiben = einst().scheiben.filter((s) => s.kg !== kg); if (n) einst().scheiben.push({ kg, anzahl: n }); if (n % 2) melde('Es zählen nur Paare, weil beide Seiten gleich schwer sein müssen.'); await speichereEinst(); }
  if (k === 'bandname') { einst().baender[Number(v)].name = el.value.trim() || `Band ${Number(v) + 1}`; await speichereEinst(); }
});
document.addEventListener('visibilitychange', () => {
  // Im Hintergrund gibt es keine Töne, deshalb hält das Intervalltraining an
  if (document.visibilityState === 'hidden') { audioAlt = true; if (iv?.seit) ivAnhalten(); }
  wachHalten(); timerZeigen(); if (S) abgleichBald(500); });
window.addEventListener('online', () => abgleichBald(500));
setInterval(timerZeigen, 250);
setInterval(ivTakt, 100);

// ---------- Offline und Aktualisierung ----------

let wartend = null; let updateWill = false;
async function offline() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (updateWill) location.reload(); });
  const r = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  const bereit = (w) => { if (w && navigator.serviceWorker.controller) { wartend = w; $('#update').hidden = false; } };
  bereit(r.waiting);
  r.addEventListener('updatefound', () => { const w = r.installing; w.addEventListener('statechange', () => { if (w.state === 'installed') bereit(w); }); });
}

async function los() {
  try {
    [originalPlan] = await Promise.all([fetch('trainingsplan.json').then((r) => { if (!r.ok) throw new Error('Der Trainingsplan fehlt.'); return r.json(); }), DB.oeffnen()]);
    const d = await DB.allesLesen();
    fotos = (await DB.fotosLesen()).sort((a, b) => b.tag.localeCompare(a.tag) || b.zeit - a.zeit);
    plan = R.mitPlanAenderungen(originalPlan, d.planAenderungen);
    S = { ziele: d.ziele, planAenderungen: d.planAenderungen, trainings: d.trainings, gewichte: d.gewichte, programm: d.programm || R.neuesProgramm(), einstellungen: { ...structuredClone(STANDARD), ...d.einstellungen } };
    ab = d.abgleich;
    if (!d.programm) await DB.zustandSpeichern('programm', S.programm);
    design();
    const t = laufend(); if (t) oeffneTraining(t); else zeige();
    try { dauerhaft = await navigator.storage?.persisted?.() || await navigator.storage?.persist?.() || false; } catch { dauerhaft = false; }
    if (ansicht.tab === 'einst') zeige();
    abgleichBald(300);
  } catch (e) {
    console.error(e); $('#main').innerHTML = `<h1>Start nicht möglich</h1><p>${esc(e.message)}</p><p>Deine Einträge wurden nicht verändert. Lade die Seite neu. Im privaten Modus funktioniert die App eventuell nicht.</p>`;
  }
  offline().catch((e) => console.warn('Offline-Betrieb nicht verfügbar', e));
}
los();
