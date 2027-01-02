# Training

Web-App zum Abarbeiten und Protokollieren eines 10-Wochen-Plans. Alle Einträge liegen auf dem Gerät und auf Wunsch zusätzlich in einer eigenen Google-Tabelle. Hier liegt nur der Programmcode mit dem Plan.

## Veröffentlichen

1. Auf GitHub ein öffentliches Repository `training` anlegen.
2. „Add file“, dann „Upload files“: alle Dateien aus diesem Ordner hineinziehen, nicht den Ordner selbst. „Commit changes“ klicken.
3. „Settings“, dann „Pages“: bei „Source“ „Deploy from a branch“ wählen, Branch `main`, Ordner `/ (root)`, „Save“.
4. Nach ein paar Minuten steht die Adresse oben auf der Seite, zum Beispiel `https://corniw.github.io/training/`.

## Auf dem Handy installieren

- **iPhone:** Adresse in Safari öffnen, Teilen-Symbol, „Zum Home-Bildschirm“.
- **Android:** Adresse in Chrome öffnen, Menü mit den drei Punkten, „App installieren“ oder „Zum Startbildschirm hinzufügen“.

Erst installieren, dann über das Symbol öffnen und Daten eintragen. Auf dem iPhone haben Safari und die installierte App getrennte Speicher.

## Sichern

Unter Einstellungen „Sicherung speichern“ antippen und die Datei in der eigenen Cloud ablegen. Auf einem neuen Gerät „Sicherung laden“. Wer die Browserdaten oder die App löscht, verliert die Einträge ohne Sicherung.

Sicherungen enthalten persönliche Daten. Nicht in dieses Repository hochladen.

## Mehrere Geräte abgleichen

In der App unter Einstellungen „Google-Tabelle einrichten“ antippen und den Schritten folgen. Das kopierte Skript enthält einen persönlichen Schlüssel: nicht weitergeben und nicht in dieses Repository hochladen. Weitere Geräte verbindest du mit dem Code aus „Weiteres Gerät verbinden“.

Die App arbeitet auch ohne Internet und gleicht später ab. Ein laufendes Training wird erst nach dem Abschluss übertragen. Fotos, Design und Töne bleiben auf dem Gerät. Das Blatt „Daten“ verwaltet die App, „Sätze“ und „Gewicht“ sind nur zum Lesen.

Ändert sich `abgleich-skript.txt`, muss das Skript in der Tabelle neu eingefügt und als neue Version derselben Bereitstellung veröffentlicht werden.

## Aktualisieren

1. Vorher eine Sicherung speichern.
2. In `sw.js` und oben in `app.js` die Versionsnummer erhöhen. Ohne neue Nummer in `sw.js` bemerkt das Handy die Änderung nicht.
3. Geänderte Dateien hochladen. Die App zeigt beim nächsten Start mit Internet „Neue Version bereit“.

## Dateien

| Datei | Inhalt |
| --- | --- |
| `trainingsplan.json` | Plan mit Übungen, Sätzen und Richtwerten |
| `regeln.js` | Programmablauf und Vorschläge |
| `intervall.js` | Ablauf des Intervalltrainings und fertige Einheiten |
| `figuren.js` | 3D-Figur, die Übungen vormacht, auf dem Gerät berechnet |
| `abgleich.js`, `abgleich-skript.txt` | Abgleich mit der Google-Tabelle und das Skript dafür |
| `speicher.js` | Speicherung auf dem Gerät |
| `app.js`, `style.css`, `index.html` | Oberfläche |
| `sw.js`, `manifest.webmanifest`, `icon-*.png` | Offline-Betrieb und Installation |

Der Plan beruht auf Texten von Mike Israetel und RP Strength. Er wurde von ihnen weder geschrieben noch geprüft.
