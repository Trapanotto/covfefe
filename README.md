# Brühwerk · Vollautomatenlabor

Interaktives 3D-Modell eines Kaffeevollautomaten mit physikalischer Simulation (Pumpe, OPV, PID-Thermoblock, Extraktion, Dampf, Heißwasser, Sensorik) und Stückliste.

**Live:** https://trapanotto.github.io/covfefe/

Statische Seite ohne Build-Schritt, Quellen in `dist/` (three.js liegt unter `dist/vendor/`). Lokal starten:

```
python -m http.server 8765 --directory dist
```
