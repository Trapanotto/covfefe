# site/sim — Physik-Simulation

`physics.js` ist ein ES-Modul ohne DOM. Selbsttest: `node site/sim/test.mjs`.

```js
import { createSimulation, RECIPES } from './sim/physics.js';
const sim = createSimulation();
sim.start('cappuccino');            // Rezept-ID, Objekt ({ id:'espresso', dose:10 }) oder nichts (= settings)
sim.step(dt);                       // pro Frame; intern feste 10-ms-Schritte
sim.state                           // Zustandsvertrag aus spec/KONZEPT.md + Telemetrie
```

API: `{ state, settings, start(recipe), stop(), step(dt), reset(), setPower(on), maintenance, recipes }`
`maintenance`: `refillTank, refillBeans, refillMilk, emptyTray, emptyTrester, setDoor(open), setTray(inserted), setGroup(inserted), setSpoutHeight(mm), serveCup()`.

`settings`: `grind` (1 fein … 9 grob), `dose`, `temp`, `target` (für `start()` ohne Rezept), `milk`, `foam`,
`spoutHeight` (70–140 mm, fährt mit 60 mm/s), `powder`, `keepWarm`, `cupWarmer`, `milkInletTemp` (°C).

## Phasen

Kaffee: `Aufheizen`/`Abkühlen` → `Mahlen` → `Füllen` (crank 0→0.25, Dosierklappe) → `Pressen` (→0.5) →
`Vorbrühen` → `Extraktion` → `Nachlauf` (3/2-Ventil entlastet) → `Auswurf` (0.5→1≡0, Trester +1) → nächste Stufe / `Fertig`.
Milch: `Dampf` (Block auf 130 °C) → `Milchschaum` (Venturi, danach Dampf-Nachspülen + Entlüften über Drainageventil).
Außerdem `Heißwasser`, `Spülen`, `Bereit`, `Fehler` (Text in `message`), `Ausgeschaltet`.
`Fertig` bleibt 6 s stehen, dann `Bereit`. `state.done`/`state.completed` markieren abgeschlossene Bezüge.

## Hinweise für Animation/UI

- `cupVolume` = Flüssigkeit in der Tasse (Kaffee + Milch + Kondensat + Heißwasser), `milkFoam` = zusätzliches
  Luftvolumen des Schaums → sichtbare Füllhöhe ≈ `cupVolume + milkFoam`. Neue Tasse bei jedem `start()`.
- `crank` ist stetig; der Sprung 1 → 0 am Ende des Auswurfs ist dieselbe Kurbelstellung.
- `state.balance` enthält die Wasser-/Milchbilanz (`waterError`, `milkError`) und alle Senken.
