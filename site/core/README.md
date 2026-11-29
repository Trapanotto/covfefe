# Brühwerk 2 – Kern-API (Kurzreferenz für Baugruppen-Agenten)

Einheit **mm**, Winkel **Grad**. Welt: Ursprung Bodenmitte, +X rechts, +Y oben, +Z vorne. Der Viewer skaliert mit 0,001.
Testen: `http://localhost:8790/?only=meinebaugruppe&ports&zones` · `?quality=high` = echte Transmission (Glas/SAN/Silikon) · `?lod=1.5` = LOD-Faktor.
Debug in der Konsole: `bw.registry`, `bw.viewer`, `bw.registry.checkZones({ log: true })` (Teile außerhalb des Bauraums, `{ rest: true }` = Ruhelage), `bw.registry.bom()`, `bw.viewer.stats`.

## Baugruppen-Datei

```js
import { kit } from '../core/kit.js';
import { mat } from '../core/materials.js';
import * as norm from '../core/normparts.js';
import { registry } from '../core/registry.js';

export function build(ctx) {            // ctx = { THREE, kit, mat, norm, registry, viewer, params, state }
  const asm = registry.assembly('brewgroup', { name: 'Brühgruppe', number: '400', explode: [1, 0, 0], order: 40 });
  const p = registry.part(asm, { number: '401', name: 'Brühkammer', material: 'PA66-GF30', spec: 'Ø38, Wand 2',
    mesh: kit.lathe(profile), pos: [60, 120, 30], rot: [0, 0, 0], explode: [0, 40, 0], step: 12 });
  norm.screw(asm, { iso: 'ISO 14580', size: 'M3x10', at: [x, y, z], dir: [0, 0, -1] });
  registry.port('brew.water.in', [x, y, z], { dir: [0, 1, 0], d: 6 });
  return {
    update(state, dt) { p.object.rotation.y = state.t; }, // Animation: part.object bewegen, NICHT part.node
    connect(ctx) { /* läuft nach build() ALLER Baugruppen: fremde Ports lesen, Schläuche/Kabel verlegen */ },
    ports: { 'brew.coffee.out': [x, y, z] },              // optional, alternativ zu registry.port()
  };
}
```

Ablauf in `ui/app.js`: alle `build(ctx)` (feste Reihenfolge housing, water, thermal, brewgroup, grinder, milk, electronics, front) → zurückgegebene `ports` registrieren → alle `connect(ctx)` → Viewer übernimmt. Fehlende Dateien werden übersprungen.

## Registry (`registry`)

| Funktion | Beschreibung |
|---|---|
| `assembly(id, { name, number, explode:[x,y,z], explodeDist?=200, order, step? })` | Baugruppe; Explode-Versatz = `explode × explodeDist × t` |
| `part(asm, { number, name, material, spec, mesh, mat?, pos?, rot?, quat?, scale?, parent?, explode?, step?, mass?, cap?, pickable?, castShadow?, meta? })` → `Part` | `mesh`: BufferGeometry · Object3D · `[{ geo, mat, pos?, rot? }]`. `mat` = Material oder Schlüssel aus `mat`; ohne `mat` aus Werkstoff abgeleitet. `explode` mm relativ (Elternraum). `step` Montagereihenfolge (global). `cap:false` für offene Flächen (keine Schnittfüllung). |
| `group(asm, { name, pos, rot, parent })` → `THREE.Group` | bewegliche Untergruppe; Teile mit `parent: group` hängen daran |
| `port(name, [x,y,z], { dir?, d?, kind? })` | Übergabepunkt (Welt-mm, montiert) |
| `getPort(name)` → `[x,y,z] \| null`, `portInfo(name)` → `{ name, pos, dir, d, kind, asm }`, `listPorts('elec.')` | |
| `whenPorts([names], cb(ports))` | Callback sobald alle Ports existieren (sofort, falls schon da) |
| `partOf(obj)`, `find(text)`, `bom()`, `totalMass()`, `steps()`, `pendingPorts()` | |
| `checkZones(tol?)` / `checkZones({ tol=0.5, rest=false, log=false })` → `[{ part, asm, number, min, max, overflow, instances? }]` | Verletzungen; `out.info` = erlaubte Ausnahmen, `out.lines` = Anzahl Leitungen. InstancedMesh-Instanzen einzeln. Ausgenommen (Info): `meta.cable`/`meta.hose`/`meta.medium`, `norm.hose`/`norm.wire`, Baugruppen `*.lines`, `meta.allowOutside: true \| 'Grund'`, Spec-Ausnahmen (Bohnenbehälter über Deckel, Rückwand-Einbau Elektronik). `rest: true` prüft in der Ruhelage (Explosion 0, Montage aus, Animationsstellungen wie nach build/connect – `registry.captureRest()` läuft automatisch bei `finalized = true`) |

`Part`: `id, number, name, material, spec, asm, node` (Viewer: Explode/Montage), `object` (Inhalt, frei animierbar), `meta`, `quantity`, `mass()` g/Stück, `volume()` mm³, `dims()` [x,y,z] mm, `meshes()`.

**Fremde Ports nutzen** (thermal.js, electronics.js): Schläuche/Kabel in `connect(ctx)` verlegen – dort sind alle Ports aller Baugruppen bekannt; `getPort()` liefert `null`, wenn eine Baugruppe fehlt → dann überspringen. Alternativ `registry.whenPorts(['pump.out','cbHeater.in'], (p) => …)`.

## Kit (`kit.*`) – Rückgabe BufferGeometry (falls nicht anders angegeben)

Profilpunkte: `[r|x, y, f?]` – `f > 0` Eckenradius, `f < 0` Fase.

| Funktion | Achse / Lage |
|---|---|
| `roundedBox(w, h, d, r, { segments=3 })`, `box(w,h,d)` | zentriert |
| `lathe(profile, { segments=48, phiStart, phiLength (deg), closed? })` | Achse +Y. Profil auf Achse beginnen/enden = Vollkörper; Profil ohne Achsberührung = Hohlkörper (geschlossen) |
| `rectLathe(w, d, rCorner, profile, { cornerSegments })` | Profil um abgerundetes Rechteck (Gehäuse, Wannen, Tanks); r = rCorner ≙ Außenmaß w×d; Endpunkte mit r=0 werden eben geschlossen |
| `cylinder(r, h, { fillet, chamfer, segments })`, `ring(rOut, rIn, h, { fillet })` | +Y, 0..h |
| `extrude(shape \| points, depth, { bevel, center, axis:'z'\|'y' })` | Shape XY, Tiefe +Z 0..depth (axis 'y': Tiefe +Y, Shape-y → −Z); maßhaltig |
| `bentSheet(points, t, width)`, `thickPolyline(points, t)` → Shape | Blechprofil (Mittellinie mit Biegeradien) |
| `roundedRectShape(w,h,r)`, `polyShape(points, holes)`, `circleShape(r,cx,cy)`, `ringShape`, `polygonShape(n,r)`, `hexShape(s)`, `torxShape(A)`, `slot(len, w, cx, cy, angle)` | Shapes (auch als Löcher) |
| `perforate(shape, pattern)` / `holes` | `[{ at:[x,y], d }]` oder `{ grid:[nx,ny], pitch, d, center, stagger, shape:'circle'\|'hex'\|'slot'\|'square', clip(x,y) }` |
| `tube(points \| curve, r, { bend, radial, caps })`, `hose(points, rOut, rIn, { bend })` | Pfad in mm; `bend` = Biegeradius (Polylinie), sonst Catmull-Rom |
| `sweep(profile, path, { closed, bend, up:[x,y,z] })`, `route(points, bend)` → Curve, `curve(points)` | |
| `torus(R, r)` | Achse +Y |
| `gear(z, m, width, { bore, boreFlat, hub:{d,length}, spokes:{n}, axis })`, `gearCenterDistance(m, z1, z2)` | Evolvente, Achse +Z |
| `spring(dOut, dWire, length, turns)` | Helix, +Y |
| `thread(d, pitch, length, { internal, tip, chamferStart, chamferEnd })` | echte Flanken, +Y |
| `knurl(d, length, { pitch, type:'diamond'\|'straight' })` | +Y |
| `mergeParts([geo \| mesh \| { geo, pos, rot, scale }])`, `xform(geo, { pos, rot, scale })`, `mirror(geo \| obj, 'x')`, `instance(geo, [{ pos, rot }], material)` → InstancedMesh | |
| `volume(geo)` mm³, `alignY(dir)` → Quaternion | |

## Normteile (`norm.*`) – registrieren sich selbst (Nummern 9xx automatisch), 3 LOD-Stufen + ausgeblendet

LOD nach **projizierter Größe** (größte Teilabmessung in CSS-px): Stufe 0 ab `norm.LOD.px[0]` = 64 px, Stufe 1 ab 16 px, Stufe 2 ab 1,5 px, darunter unsichtbar. Der Viewer rechnet die Distanzen aus Viewport-Höhe/FOV (`viewer.setLodBias(k)`: k > 1 = länger fein). Geometrien je Variante werden einmal erzeugt und geteilt (Cache), Materialien kommen aus `mat` (geteilt); gleiche sichtbare Varianten zeichnet der Viewer automatisch instanziert. Gewinde in LOD 0 als leichtes V-Profil (echte Helix), ab LOD 1 glatt.

Gemeinsam: `at, dir, spin (deg), rot (statt dir), number, name, material, mat, step, explode, parent, meta`.

| Funktion | Bezug |
|---|---|
| `screw(asm, { iso:'ISO 14580'\|'ISO 14583'\|'ISO 14581', size:'M3x10' })` | at = Kopfauflage (Senkkopf: Kopfoberseite), dir = Einschraubrichtung. `meta.tip`, `meta.head` |
| `tappingScrew(asm, { size:'ST2.9x9.5' })` | wie screw |
| `setScrew(asm, { size:'M3x4', iso:'ISO 4026'\|'ISO 4029' })` | at = Oberseite, dir = Einschraubrichtung |
| `nut(asm, { size:'M3' })`, `washer(asm, { size:'M3' })` | at = Auflagefläche, dir = von der Auflage weg |
| `screwSet(asm, { size, at, dir, washer=true, grip? })` → `{ screw, washer, nutWasher, nut }` | at = Werkstückoberfläche; mit `grip` Mutter auf Gegenseite |
| `oring(asm, { id, cs, material:'EPDM'\|'FKM'\|'VMQ' })` | at = Mitte, dir = Achse |
| `spring(asm, { dOuter, dWire, length, turns })` → `part.setLength(mm)` | at = Auflage unten, dir = Achse |
| `earClamp(asm, { d, width })` | at auf Schlauchachse, dir = Schlauchachse, spin = Ohrlage |
| `pushIn(asm, { tube, type:'straight'\|'elbow'\|'tee'\|'male', bodyMat, ringMat })` | at = Körpermitte, dir = +Y-Abgang; `meta.ends = [{ pos, dir }]` = Rohranschlag |
| `faston(asm, { type:'female'\|'male', color:'red'\|'blue'\|'yellow' })` | female: at = Stecköffnung, dir → Kabel; `meta.wireExit` |
| `cableTie(asm, { d, width })` | at = Bündelmitte, dir = Bündelachse |
| `rubberMount(asm, { type:'buffer'\|'grommet', d, h, thread, sheet, bore })` | buffer: at = Unterseite; grommet: at = Blechebene |
| `dowel(asm, { d, length })`, `circlip(asm, { d })` | at = Mitte, dir = Achse |
| `hose(asm, { points, od, id, material:'VMQ'\|'PTFE'\|'PA12', bend })`, `wire(asm, { points, d, color:'wireRed', cross })` | Meterware, Länge in Spezifikation |

## Materialien (`mat.*`)

Metall: `steelBrushed steel steelPolished steelZinc steelBlack springSteel aluCast aluAnodized aluAnodizedBlack brass copper chrome gold tin` ·
Kunststoff: `plasticGloss plasticDark plasticBlack plasticGrey plasticWhite plasticNatural plasticSilver plasticRed plasticBlue plasticOrange plasticBeige nylon` ·
Elastomer: `rubber rubberEPDM rubberFKM silicone siliconeRed` · Transparent: `glass glassSmoked san water` · Sonst: `coffee milkFoam beans fr4 pcb pcbBlack ceramic ferrite icBlack display led wire* (Black Brown Blue Red White Grey Yellow GnYe)`.
Helfer: `mat.custom('plasticDark', { color: 0x334455 })`, `mat.color(0x334455, { rough, metal })`.
Werkstoff-Text (`material:`) bestimmt die Dichte: z. B. `1.4301`, `A2-70`, `AlSi9Cu3`, `EN AW-6060`, `CuZn39Pb3`, `Cu-ETP`, `PA66-GF30`, `POM`, `PP`, `ABS`, `PC`, `SAN`, `PBT-GF30`, `PPS-GF40`, `PTFE`, `EPDM`, `NBR`, `FKM`, `VMQ`, `FR-4`, `Glas`, `Ferrit`, `NdFeB` (Tabelle in `materials.js`, unbekannt → 1,2 g/cm³).

## Viewer-Performance (Kern, automatisch)

- `viewer.stats` = `{ fps, calls, triangles }` als **Mittel je Bild** über 0,5 s (+ `lastCalls`, `lastTriangles`, `geometries`). Enthält Hauptbild, ggf. Schattenkarte, Transmissions-Pass, Umriss.
- **Statisches Batching** (`core/batching.js`, `viewer.batcher`): ruhende Meshes werden je *Baugruppe × Material* (+ receiveShadow, renderOrder > 0, benötigte Vertex-Attribute) zu einem Render-Mesh zusammengeführt (Geometrie im Raum von `asm.group`; Materialien, die in einer Baugruppe nur einmal vorkommen, baugruppenübergreifend im Registry-Raum). Normteile (aktuelle LOD-Stufe) eigene Batches.
  - Die Einzel-Meshes bleiben im Szenengraph und sichtbar, verlieren nur **Layer 0**: Picking (`viewer.pick`, direktes `raycast`), Hover-/Auswahl-Umriss (Layer 1/2), Schnittflächen (eigene Cap-Meshes), Ghost, Explode, Montage, `focus`, BOM usw. arbeiten unverändert auf den Teilen. Batch-Meshes liegen unter `scene › static-batches`, sind nicht pickbar und nicht Teil von `registry.root`.
  - Pro Bild wird jedes Mesh geprüft (Lage relativ zum Batch-Raum, Sichtbarkeit, Geometrie-Version, Material, Geist). Ändert sich ein Mitglied, wird sein Batch **im selben Bild** aufgelöst (alle Mitglieder wieder einzeln) und nach 20 ruhigen Bildern neu gebaut (Zeitbudget 8 ms/Bild). Explosion, Montage, Isolieren, Ausblenden lösen so nur die betroffenen Batches auf.
  - **Bewegungen aus `update()`** (Lage, Geometrie-/Attribut-Version, Materialtausch, castShadow) markieren ein Mesh **dauerhaft dynamisch** → es wird immer einzeln gezeichnet. Nichts zu tun für Baugruppen; ein Teil, das sich erst später bewegt (Tür, Kurbel …), verursacht einmalig einen Neuaufbau seines Batches. Ein-/Ausblenden in `update()` und LOD-Wechsel machen nicht dauerhaft dynamisch.
  - Geisterdarstellung (Isolieren mit Geist) wird ebenfalls gebündelt (ein Batch je Baugruppe mit dem Geist-Material).
  - Nicht gebündelt: InstancedMesh, Multi-Material, transmissive Materialien, transparente ohne `depthWrite`, Meshes mit eigenem `onBeforeRender`, Morph-Targets, begrenzte `drawRange`.
  - Diagnose: `viewer.batcher.info` (`batches, members, dynamic, candidates, rebuilds`), `viewer.batcher.resetDynamic()`, Schalter `viewer.perf.staticBatch`.
- **Qualitätsstufe** `viewer.setQuality('standard' | 'high')` (URL `?quality=high`, Ereignis `quality`). *standard* (Vorgabe): Materialien mit `transmission > 0` werden als transparente PBR-Materialien gezeichnet (Deckkraft aus Transmissionsgrad, Tönung bleibt, Reflexe leicht verstärkt) → kein Transmissions-Pass. *high*: echte Transmission wie im Material definiert. Originalwerte stehen in `material.userData._qTrans`.
- Transmissions-Pass (nur *high*): three.js rendert dafür alle opaken Objekte ein zweites Mal. Der Viewer lässt dort Objekte weg, die im Bild nicht hinter einer *sichtbaren* transmissiven Fläche liegen (Bildraster + Occlusion-Queries, 1–2 Bilder Verzögerung).
- Schattenkarte wird nur neu gerendert, wenn sich Schattenwerfer bewegen/ändern (Signatur über Matrizen/Sichtbarkeit), spätestens alle 2 s. Kleine dauerhaft bewegte Teile (< 40 mm Hüllradius, z. B. Lüfterrad) lösen höchstens alle 0,5 s eine Neuberechnung aus (`viewer.perf.shadowThrottle`). Kontaktschatten nur bei Lage-/Sichtbarkeitsänderung (höchstens alle 0,12 s) oder `viewer.shadowsDirty()`.
- Normteile: gleiche sichtbare Varianten werden instanziert gezeichnet (wenn nicht schon im statischen Batch).
- Große opake Meshes (> 60 mm Hüllradius) bekommen `renderOrder` −1…−4 (früher zeichnen → Early-Z); Batches übernehmen den kleinsten Wert ihrer Mitglieder und sind um ihre Box-Mitte zentriert (richtige Sortierung).
- Schalter zum Messen/Debuggen: `viewer.perf = { transmissionCull, occlusion, shadowOnDemand, instancing, staticBatch, shadowThrottle }`.

## Kamera

- `focus(part | asm | Box3, { dir, margin, animate })`, `resetView()`, `viewPreset('front' | …)`, `setInsets({ left, right })`.
- Explosion: Ändert sich der Explosionsgrad, führt der Viewer Ziel und Abstand weich nach, sodass die (konservativ abgeschätzte) Box der sichtbaren Teile im Bild bleibt; beim Zurückfahren wieder heran. Nur, wenn die Maschine vorher überwiegend im Bild war (Nahansichten bleiben). Abbruch durch Nutzer-Eingabe, abschaltbar mit `viewer.explodeFollow = false`.

## Hinweise

- Geschlossene Geometrie liefert korrekte Masse und saubere Schnittflächen. Offene Flächen: `cap: false`; transparente/DoubleSide-Materialien bekommen keine Schnittfüllung.
- Geometrie wiederverwenden (gleiche BufferGeometry für gleiche Teile) spart Speicher; viele gleiche Kleinteile ggf. `kit.instance`.
- Nur in der eigenen Zone bauen (siehe `spec/KONZEPT.md`, `?zones`).
