# Tempomesser – Android-App

Misst die Geschwindigkeit von Fahrzeugen live mit der Handykamera zwischen zwei Referenzlinien.

## APK bauen lassen (kostenlos über GitHub)

1. Auf github.com ein Konto anlegen und ein neues Repository erstellen (z. B. "tempomesser").
2. "Add file" → "Upload files" → alle Dateien und Ordner dieses Projekts hineinziehen
   (am PC, der Ordner `.github` muss mit hochgeladen werden) → "Commit changes".
3. Oben auf "Actions" klicken. Der Lauf "APK bauen" startet automatisch und dauert ca. 3–5 Minuten.
4. Wenn er grün ist: den Lauf öffnen, unten bei "Artifacts" auf "Tempomesser-APK" klicken.
5. Die ZIP-Datei entpacken, die enthaltene `app-debug.apk` aufs Handy kopieren und öffnen.
   Android fragt, ob die Installation aus dieser Quelle erlaubt ist → erlauben.

## Hinweise

- Beim ersten "Kamera starten" fragt Android nach der Kamera-Berechtigung.
- Die App braucht kein Internet und speichert keine Bilder, nur Zeiten und Geschwindigkeiten.
- Die Oberfläche liegt in `app/src/main/assets/index.html` und lässt sich dort ändern.
