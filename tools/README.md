# Werkzeuge

- `core.js` – Tracker (Messzone, Hintergrundmodell, Blob-Erkennung, Spurverfolgung, Geschwindigkeits-Fit, Nachtmodus)
- `ui.html` – Oberfläche, `/*CORE_HERE*/` wird durch `core.js` ersetzt
- `test_core.js` – Test mit simulierten Videos: `node tools/test_core.js`

App-Seite neu erzeugen:

    python3 -c "open('app/src/main/assets/index.html','w').write(open('tools/ui.html').read().replace('/*CORE_HERE*/',open('tools/core.js').read()))"
