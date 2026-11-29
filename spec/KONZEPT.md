# Brühwerk 2 — Konzept & Architektur (verbindlich für alle Agenten)

Neustart des Kaffeevollautomaten-Labors. Ziel: **echte Detaillierung** — jedes Einzelteil
inklusive Normteilen als prozedurale three.js-Geometrie in realen Millimetermaßen, mit
Explosionsansicht, Bauteil-Isolierung, Schnittebenen, Montage-Animation, Physik-Simulation,
technischer Doku (Stückliste, Maße) und hoher Renderqualität.

## Festgelegte Entscheidungen

| Thema | Entscheidung |
|---|---|
| Geometrie | prozedural in three.js (r170, `site/vendor/`), keine Build-Tools, ES-Module |
| Vorbild | generischer Vollautomat in realer Bauweise, eigenes Design, keine Marken/Logos |
| Brühgruppe | **entnehmbar**, Kurbeltrieb (Kurbelscheibe + Zahnrad von außen), Ober-/Unterkolben, Abstreifer |
| Milch | **automatisches Milchsystem**: Milchbehälter, Schlauch, Venturi-Aufschäumer im Auslauf, Dampfventil |
| Interaktion | Explosionsansicht, Teil anklicken & isolieren, Schnittebenen X/Y/Z mit gefüllten Schnittflächen, Montage-Animation |
| Normteile | echte Geometrie (Torx-Köpfe, Gewindeflanken, Federwindungen, O-Ringe) mit **LOD** (nah: voll, fern: vereinfacht) |
| Schwerpunkte | Konstruktion & Bauteiltiefe, Physik, technische Doku, Optik — alle vier |
| Repo | Neubau ersetzt Inhalt von `Trapanotto/covfefe`; alter Stand bleibt per Git-Tag `v1-bruehwerk` |

## Projektstruktur

```
site/                      ← wird auf GitHub Pages veröffentlicht
  index.html
  style.css
  vendor/three.module.js   (r170, kopiert aus dist/vendor)
  vendor/OrbitControls.js
  core/                    ← Phase 1 (Kern-Kit, Viewer) — NUR Phase-1-Agent schreibt hier
    kit.js                 Geometrie-Kit: Primitive, Profile, Rohre, Fasen/Radien
    normparts.js           Normteile mit LOD
    materials.js           Materialbibliothek (PBR)
    registry.js            Teile-/Baugruppen-Registry (BOM-Metadaten, Explode, Montage)
    viewer.js              Renderer, Kamera, Licht, Picking, Explode, Schnitt, Montage, LOD
  assemblies/              ← Phase 2, je Agent eine Datei (nur die eigene!)
    housing.js  water.js  thermal.js  brewgroup.js  grinder.js
    milk.js  electronics.js  front.js
  sim/                     ← Phase 3
    physics.js
  ui/                      ← Phase 1 Grundgerüst, Phase 3 Ausbau
    app.js  inspector.js  bom.js  docs.js
spec/KONZEPT.md            dieses Dokument
```

## Koordinatensystem & Maßstab

- **Einheit: Millimeter.** Alle Baugruppen bauen in mm. Der Viewer skaliert die Wurzel mit `0.001` (Szene in Metern).
- Ursprung: Bodenmitte der Maschine (Aufstandsfläche), **+X = rechts** (von vorne gesehen), **+Y = oben**, **+Z = vorne** (zum Benutzer).
- Hüllmaße Gehäuse: **B 240 × H 345 × T 430 mm** → x ∈ [−120, 120], y ∈ [0, 345], z ∈ [−215, 215].
- Wandstärke Kunststoffschalen 2,5 mm, Bleche 1,0–1,5 mm. Alle Kanten mit Radius/Fase (keine scharfen 90°-Kanten an sichtbaren Teilen).

## Bauräume (Zonen, in mm) — keine Baugruppe darf in fremde Zonen ragen (außer Leitungen/Kabel an Übergabepunkten)

| Baugruppe (Datei) | Inhalt | Zone x / y / z |
|---|---|---|
| housing.js | Chassis-Rahmen, Bodenwanne, Seitenschalen, Rückwand, Deckel mit Tassenwärmer, Servicetür rechts, Füße, alle Gehäuseschrauben | Hülle außen + 6 mm Innenrand |
| water.js | Wassertank links (entnehmbar nach oben) mit Deckel, Griff, Filterpatrone, Schwimmer+Magnet, Tankventil; Reed-Kontakt; Flowmeter; Vibrationspumpe auf Gummilagern; Rückschlagventil; OPV; Drucksensor | Tank x[−116,−56] y[40,320] z[−150,160]; Pumpe/Ventile x[−50,0] y[20,110] z[−200,−60] |
| thermal.js | Kaffee-Thermoblock (Alu-Druckguss, Edelstahlwendel, Heizpatrone, NTC, Thermosicherungen, Klixon); Dampf-Thermoblock; 3/2-Wege-Magnetventil; Dampf-/Milchventil; Drainageventil; **alle Hydraulikschläuche mit Schellen/Push-In** zwischen den Übergabepunkten | x[−50,60] y[110,260] z[−205,−40] |
| brewgroup.js | **entnehmbare Brühgruppe** (Gehäuse, Brühkammer, Ober-/Unterkolben mit O-Ringen, Duschsieb, Kurbelscheibe, Führungsbahnen, Federn, Abstreifer, Crema-Ventil, Auslassrohr) + maschinenseitiger Antrieb (Getriebemotor, Zahnradkette, Mikroschalter) | x[10,116] y[60,250] z[−40,120] |
| grinder.js | Bohnenbehälter mit Aromadeckel, Kegelmahlwerk (Innen-/Außenkegel mit Schneiden), Mahlgradverstellung + Stellmotor, Mahlmotor mit Schneckengetriebe, Mehlschacht, Dosierklappe, Pulverschacht | x[−50,60] y[255,345] z[−60,170] (Behälter ragt oben aus Deckel) |
| milk.js | Milchbehälter (rechts neben Maschine, x[125,215]), Milchschlauch, Venturi-Aufschäumer im Auslauf, Luftregelventil, Milchventil | Behälter x[125,215] y[0,190] z[40,190]; Aufschäumer im Auslauf-Bauraum |
| electronics.js | Netzteilplatine, Steuerplatine (MCU, Treiber, Relais, TRIACs auf Kühlkörper), Lüfter, EMV-Filter, Kaltgerätebuchse, Netzschalter, Kabelbaum mit Steckern & Kabelbindern zu allen Aktoren/Sensoren | x[60,116] y[20,250] z[−210,−45] + Kabelwege |
| front.js | Bedienfeld (geneigt, TFT-Display hinter Scheibe, kapazitive Tasten/Drehdrücksteller, UI-Platine), höhenverstellbarer Kombi-Auslauf (Kaffee + Milch), Abtropfschale mit Gitter & Schwimmer, Tresterbehälter, Tassenabstellung | Bedienfeld x[−116,116] y[270,340] z[150,215]; Auslauf x[−40,40] y[90,240] z[130,215]; Schale/Trester x[−116,116] y[0,90] z[−40,215] |

Übergabepunkte (Schlauch-/Kabelanschlüsse) definiert jede Baugruppe als exportierte `ports`:
`{ name: [x,y,z], ... }` in Welt-mm. thermal.js verlegt die Wasserschläuche, electronics.js die Kabel
— beide lesen die Ports der anderen Baugruppen (siehe Registry `getPort(name)`).

Verbindliche Ports (Namen exakt so verwenden):
`tank.out, flowmeter.in, flowmeter.out, pump.in, pump.out, opv.drain, pressure.port, cbHeater.in, cbHeater.out, steamHeater.in, steamHeater.out, valve3.in, valve3.out, valve3.drain, brew.water.in, brew.coffee.out, spout.coffee.in, spout.milk.in, steamValve.out, milk.hose.out, drain.tray` sowie Kabelports `elec.<aktor>`.

## Kern-API (Phase 1 implementiert, Phase 2 benutzt)

```js
import { kit } from '../core/kit.js';          // Geometrie
import { mat } from '../core/materials.js';     // Materialien
import * as norm from '../core/normparts.js';  // Normteile
import { registry } from '../core/registry.js';

export function build(ctx) {                    // jede Baugruppen-Datei
  const asm = registry.assembly('brewgroup', { name: 'Brühgruppe', number: '400', explode: [1, 0, 0], order: 40 });
  const part = registry.part(asm, {
    number: '401', name: 'Brühkammer', material: 'PA66-GF30', spec: 'Ø 38 mm, Wand 2 mm',
    mesh: kit.lathe(profile, { segments: 64 }), mat: mat.plasticDark,
    explode: [0, 40, 0],   // mm Versatz in der Explosionsansicht (relativ)
    step: 12,              // Montagereihenfolge (global aufsteigend)
  });
  norm.screw(asm, { iso: 'ISO 14580', size: 'M3x10', at: [x, y, z], dir: [0, 0, 1], number: '491' });
  registry.port('brew.water.in', [x, y, z]);
  return { update(state, dt) {}, ports: {...} };  // Animation aus Sim-State
}
```

Pflichtfunktionen in `kit.js` (mindestens): `roundedBox(w,h,d,r)`, `lathe(profile)`, `extrude(shape, depth, {bevel})`,
`roundedRectShape(w,h,r)`, `tube(points, r)`, `hose(points, rOuter, rInner)`, `torus`, `gear(teeth, module, width)`,
`spring(dOuter, dWire, length, turns)`, `thread(dMajor, pitch, length)`, `knurl`, `holes/perforate(plateShape, pattern)`,
`slot`, `mergeParts`, `mirror`, `instance(mesh, transforms)`, `boolean-freie` Hohlkörper über Profile.

Pflicht-Normteile in `normparts.js` (alle mit LOD und automatischer Registry-Eintragung):
Linsen-/Zylinderkopfschraube Torx (ISO 14580/14583, M2–M5), Blechschraube, Mutter (ISO 4032), Scheibe (ISO 7089),
O-Ring (ISO 3601, Schnurstärke), Druckfeder, Schlauchschelle (Ohrklemme), Push-In-Verbinder, Faston-Stecker 6,3 mm,
Kabelbinder, Gummilager, Gewindestift.

Registry: Teilenummern 3-stellig je Baugruppe (100 housing, 200 water, 300 thermal, 400 brewgroup, 500 grinder,
600 milk, 700 electronics, 800 front, 900 Normteile). Jedes Mesh ist genau einem Part zugeordnet (`userData.partId`).
Masse über Volumen × Dichte des Werkstoffs (Materialtabelle) berechenbar. Maße = Bounding-Box in mm.

## Viewer-Funktionen (Phase 1)

- Physikalisch basiertes Rendering: ACES, sRGB, PMREM-Studio-Umgebung (prozedural, kein HDRI-Download), weiche Schatten, Kontaktschatten.
- Orbit, Zoom, Fokus auf Teil (Doppelklick), Rücksetzen.
- Picking (Hover-Umriss, Klick = Auswahl → Inspector mit Nummer, Name, Werkstoff, Maße, Masse, Baugruppe).
- Isolieren: Auswahl allein / Baugruppe allein / Rest als Geist (transparent).
- Explosionsansicht: Regler 0–100 %, Baugruppen- und Teile-Versätze kombiniert, sanft animiert.
- Schnittebenen X/Y/Z mit Regler, gefüllte Schnittflächen (Stencil-Caps) in Bauteilfarbe mit Schraffur.
- Montage-Animation: Schritte nach `step`, Abspielen/Pause/Schritt, Teile fliegen entlang Explode-Vektor ein.
- LOD: `THREE.LOD` für Normteile; Performance-Ziel ≥ 50 fps auf Mittelklasse-Laptop.
- Sichtbarkeit pro Baugruppe (Baumansicht).

## UI-Layout (Vorgabe)

3D-Ansicht dominiert (≥ 70 % der Fläche). Links schmaler Baugruppen-Baum (einklappbar), rechts einklappbarer
Inspector/Steuerung, unten schlanke Werkzeugleiste (Explode, Schnitt, Montage, Ansicht) und einklappbare Telemetrie.
Dunkles, ruhiges Design, Akzent Kupfer `#d97b38`. Deutsch. Funktioniert auch mobil (Panels als Overlays).

## Simulation (Phase 3)

Basis: bewährtes Modell aus `dist/physics.mjs` (Vibrationspumpe-Kennlinie, OPV, PID-Thermoblock, Darcy-Puck,
Extraktion EY/TDS, Dampfblock, Sensor-Verriegelungen), erweitert um: entnehmbare Brühgruppe (Kurbelzyklus:
Füllen → Pressen → Brühen → Auswerfen), Milchsystem (Venturi-Ansaugung, Dampfmenge → Milchschaumtemperatur),
Cappuccino/Latte-Rezepte. Simulation treibt Animationen über `update(state, dt)` der Baugruppen.

## Zustandsvertrag `state` (Phase 3 liefert ihn, Baugruppen animieren in `update(state, dt)` danach)

Alle Felder optional lesen (Default = Ruhezustand). Einheiten in Klammern.

| Feld | Bedeutung |
|---|---|
| `phase` | Text: Bereit, Aufheizen, Mahlen, Füllen, Pressen, Vorbrühen, Extraktion, Nachlauf, Auswurf, Dampf, Milchschaum, Heißwasser, Spülen, Fehler… |
| `powered` | bool |
| `pumpOn`, `pumpFlow` (ml/s), `pressure` (bar), `opvFlow` (ml/s) | Pumpe, Druck, Überdruckventil |
| `heaterDuty`, `steamDuty` (0–1), `blockTemp`, `steamTemp` (°C) | Thermik (Glühen, Farben) |
| `valve3Open`, `steamValveOpen`, `milkValveOpen`, `drainValveOpen` | Magnetventile (Anker/LED) |
| `grinderRpm`, `grindSetting` (1–9), `doserOpen` | Mahlwerk, Stellring, Dosierklappe |
| `crank` (0–1) | Kurbelscheiben-Phase der Brühgruppe: 0 Ruhe/oben → 0.25 Füllen → 0.5 Pressen/Brühen → 0.75 Auswurf → 1 = 0 |
| `puck` (0–1 Füllgrad), `puckWet` (0–1) | Kaffeebett in der Kammer |
| `cupVolume` (ml), `milkFoam` (ml), `spoutHeight` (mm, 70–140) | Tasse, Auslauf |
| `coffeeFlow`, `milkFlow`, `hotWaterFlow` (ml/s) | Ströme am Auslauf |
| `tankLevel`, `beanLevel`, `trayLevel`, `milkLevel` (0–1), `tresterCount` | Füllstände |
| `fanRpm`, `doorOpen`, `trayInserted`, `tresterInserted`, `groupInserted` | Lüfter, Sensoren (Schale und Tresterbehälter sind getrennte Einschübe) |
| `t` (s) | Simulationszeit für zyklische Animation |
