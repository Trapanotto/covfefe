# Brühwerk 2 · Kaffeevollautomat als Konstruktionsmodell

Prozedurales three.js-Modell eines Kaffeevollautomaten in echten Millimetermaßen: jedes Einzelteil
einschließlich Normteilen (Torx-Schrauben, O-Ringe, Federn, Ohrklemmen, Faston-Stecker …) wird im Browser
erzeugt. Dazu eine physikalische Simulation (Vibrationspumpe mit OPV, PID-Thermoblock, Dampfblock,
Darcy-Puck, Extraktion EY/TDS, Venturi-Milchsystem, Sensorverriegelungen), die alle Baugruppen animiert.

**Live:** https://trapanotto.github.io/covfefe/

Statische Seite ohne Build-Schritt, ES-Module, three.js r170 liegt unter `site/vendor/`.

## Lokal starten

```
python -m http.server 8765 --directory site
```

Dann http://localhost:8765/ öffnen. Selbsttest der Simulation: `node site/sim/test.mjs`.

## Bedienung

- **3D-Ansicht:** Ziehen = drehen, rechte Maustaste/zwei Finger = verschieben, Mausrad = Zoom.
  Klick wählt ein Teil (Datenblatt mit Maßansicht rechts), Doppelklick fokussiert.
  Tasten: `I` isolieren, `B` Baugruppe isolieren, `G` Geist, `H` ausblenden, `F` fokussieren, `Esc` zurück,
  `1` vorne, `3` rechts, `7` oben, `9` hinten, `0` Standardansicht.
- **Links – Baugruppen:** Baum mit Suche, Baugruppen ein-/ausblenden.
- **Rechts – Bedienung:** Rezepte (Espresso, Kaffee, Cappuccino, Latte Macchiato, Milchschaum, Heißwasser, Spülen)
  mit Start/Stopp, Parameter (Mahlgrad, Dosis, Temperatur, Menge, Milchmenge, Auslaufhöhe), Ein/Aus,
  Wartung (Tank/Bohnen/Milch auffüllen, Schale und Trester leeren, Servicetür, Schale, Brühgruppe entnehmen).
- **Rechts – Datenblatt:** Stammdaten, Masse, Maßansicht (vorne/oben/seitlich) und berührende Normteile des gewählten Teils.
- **Unten – Werkzeugleiste:** Explosionsansicht, Schnittebenen X/Y/Z, Montage-Animation, Ansicht/Isolieren.
- **Unten – Telemetrie (einklappbar):** Live-Diagramm Druck, Durchfluss, Blocktemperatur (40 s), Kennzahlen und Aktor-LEDs.
- **Stückliste:** Schaltfläche in der Kopfzeile; sortier- und filterbar, Export als CSV.

URL-Parameter für die Entwicklung: `?only=brewgroup,grinder` (nur diese Baugruppen), `?ports`, `?zones`, `?lod=1.5`.

## Struktur

```
site/                 veröffentlichte Seite (GitHub Pages, .github/workflows/pages.yml)
  index.html, style.css
  vendor/             three.js r170, OrbitControls
  core/               Geometrie-Kit, Normteile mit LOD, Materialien, Registry, Viewer
  assemblies/         8 Baugruppen: housing, water, thermal, brewgroup, grinder, milk, electronics, front
  sim/physics.js      Simulation (createSimulation), test.mjs
  ui/                 app.js (Integration, Bedienung, Telemetrie), bom.js (Stückliste), docs.js (Datenblatt)
spec/                 KONZEPT.md (Architektur, Zonen, Zustandsvertrag), MASSE.md
```

Teilenummern: 100 Gehäuse, 200 Wasser, 300 Thermik, 400 Brühgruppe, 500 Mahlwerk, 600 Milch,
700 Elektronik, 800 Front; automatisch nummerierte Normteile als `900-001`, `900-002` … (sortieren nach den Baugruppenteilen)

## Version 1

Der frühere Stand (Brühwerk 1, Quellen in `dist/`) ist unter dem Git-Tag `v1-bruehwerk` erhalten.
