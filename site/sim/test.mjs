// Selbsttest der Simulation: node site/sim/test.mjs
import { createSimulation, RECIPES } from './physics.js';

let failures = 0;
const ok = (cond, label, extra = '') => {
  console.log(`${cond ? 'OK  ' : 'FAIL'} ${label}${extra ? ' — ' + extra : ''}`);
  if (!cond) failures += 1;
};
const f = (v, d = 2) => Number(v).toFixed(d);

function findNaN(obj, path = 'state') {
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === 'number' && !Number.isFinite(v)) return `${path}.${k}`;
    if (v && typeof v === 'object') { const r = findNaN(v, `${path}.${k}`); if (r) return r; }
  }
  return null;
}

const CONTRACT = ['phase', 'powered', 'pumpOn', 'pumpFlow', 'pressure', 'opvFlow', 'heaterDuty', 'steamDuty', 'blockTemp',
  'steamTemp', 'valve3Open', 'steamValveOpen', 'milkValveOpen', 'drainValveOpen', 'grinderRpm', 'grindSetting', 'doserOpen',
  'crank', 'puck', 'puckWet', 'cupVolume', 'milkFoam', 'spoutHeight', 'coffeeFlow', 'milkFlow', 'hotWaterFlow', 'tankLevel',
  'beanLevel', 'trayLevel', 'milkLevel', 'tresterCount', 'fanRpm', 'doorOpen', 'trayInserted', 'tresterInserted', 'groupInserted', 't',
  'extraction', 'tds', 'brewRatio', 'ntcTemp', 'inletTemp', 'puckTemp', 'flowmeterPulses', 'heaterPowerW', 'milkTemp',
  'foamRatio', 'elapsed', 'brewElapsed', 'sensors', 'actuators', 'message'];

// Läuft bis Ende des Bezugs, prüft unterwegs NaN, Kurbelstetigkeit, Phasenfolge
function run(sim, recipe, { frame = 1 / 60, maxT = 900 } = {}) {
  const started = sim.start(recipe);
  const phases = [];
  let nan = null, maxJump = 0, lastCrank = sim.state.crank, maxBalance = 0, maxP = 0;
  let t = 0;
  while (sim.state.active && t < maxT) {
    sim.step(frame); t += frame;
    const s = sim.state;
    if (phases[phases.length - 1] !== s.phase) phases.push(s.phase);
    nan = nan || findNaN(s);
    let d = Math.abs(s.crank - lastCrank); d = Math.min(d, 1 - d); // 1 ≡ 0
    maxJump = Math.max(maxJump, d); lastCrank = s.crank;
    maxBalance = Math.max(maxBalance, Math.abs(s.balance.waterError), Math.abs(s.balance.milkError));
    maxP = Math.max(maxP, s.pressure);
  }
  return { started, phases, nan, maxJump, maxBalance, maxP, t };
}

// ------------------------------------------------------------ Vertrag
{
  const sim = createSimulation();
  sim.step(0.1);
  const missing = CONTRACT.filter((k) => !(k in sim.state));
  ok(missing.length === 0, 'Zustandsvertrag vollständig', missing.join(', '));
  for (const k of ['refillTank', 'refillBeans', 'refillMilk', 'emptyTray', 'emptyTrester', 'setDoor', 'setTray', 'setTrester', 'setGroup'])
    ok(typeof sim.maintenance[k] === 'function', `maintenance.${k}`);
  sim.step(60);
  ok(sim.state.phase === 'Bereit', 'Aufheizen nach Einschalten → Bereit', `${sim.state.phase}, Block ${f(sim.state.blockTemp, 1)} °C`);
}

// ------------------------------------------------------------ Alle Rezepte einzeln
const results = {};
for (const id of Object.keys(RECIPES)) {
  const sim = createSimulation();
  sim.step(60);
  const r = run(sim, id);
  const s = sim.state;
  results[id] = { r, s: JSON.parse(JSON.stringify(s)) };
  ok(r.started && s.phase === 'Fertig' && s.done, `${RECIPES[id].name}: läuft bis Fertig`, `${f(r.t, 1)} s · ${r.phases.join(' → ')}`);
  ok(r.maxBalance < 0.1, `${RECIPES[id].name}: Massenbilanz`, `max |Fehler| ${r.maxBalance.toExponential(2)} ml`);
  ok(!r.nan, `${RECIPES[id].name}: keine NaN`, r.nan || '');
  ok(r.maxJump < 0.02, `${RECIPES[id].name}: Kurbel stetig`, `max Δ/Frame ${f(r.maxJump, 4)}`);
  ok(s.crank === 0 && s.puck === 0, `${RECIPES[id].name}: Gruppe in Grundstellung, Kammer leer`);
}

// Espresso-Kennwerte
{
  const { s, r } = results.espresso;
  console.log(`     Espresso: ${f(s.coffeeVolume, 1)} ml, EY ${f(s.extraction, 1)} %, TDS ${f(s.tds, 2)} %, Ratio 1:${f(s.brewRatio, 1)}, ` +
    `Extraktion ${f(s.brewElapsed, 1)} s, p_max ${f(r.maxP, 1)} bar, Puck ${f(s.puckTemp, 1)} °C, Trester ${s.tresterCount}`);
  ok(Math.abs(s.coffeeVolume - 40) < 0.01, 'Espresso 40 ml in der Tasse');
  ok(s.extraction >= 18 && s.extraction <= 21, 'Espresso EY 18–21 %', f(s.extraction, 1));
  // TDS ist über die Massenbilanz an EY gekoppelt: TDS = EY·Dosis / (Getränk + Feststoff)
  const tdsExpected = 100 * (s.extraction / 100 * s.dose) / (s.coffeeVolume + s.extraction / 100 * s.dose);
  ok(s.tds >= 3.5 && s.tds <= 5.5 && Math.abs(s.tds - tdsExpected) < 0.05, 'Espresso TDS plausibel und konsistent zu EY (3,5–5,5 % bei 1:4,4)', f(s.tds, 2));
  ok(r.maxP > 7 && r.maxP < 10.5, 'Brühdruck ~9 bar (OPV)', f(r.maxP, 2));
  ok(s.brewElapsed > 15 && s.brewElapsed < 40, 'Bezugszeit plausibel', f(s.brewElapsed, 1) + ' s');
  ok(s.tresterCount === 1, 'Trester +1');
  ok(s.trayLevel > 0, 'Entlastungswasser in der Schale', f(s.trayMl, 2) + ' ml');
}
{
  const { s } = results.lungo;
  console.log(`     Kaffee: ${f(s.coffeeVolume, 1)} ml, EY ${f(s.extraction, 1)} %, TDS ${f(s.tds, 2)} %, ${f(s.brewElapsed, 1)} s`);
  ok(s.extraction > 18 && s.extraction < 25, 'Kaffee/Lungo EY plausibel (18–25 %)', f(s.extraction, 1));
}
for (const id of ['cappuccino', 'latte', 'milkfoam']) {
  const { s } = results[id];
  console.log(`     ${RECIPES[id].name}: Tasse ${f(s.cupVolume, 1)} ml + Schaum ${f(s.milkFoam, 1)} ml, Milch ${f(s.milkDrawn, 1)} ml, ` +
    `Milchtemp ${f(s.milkTemp, 1)} °C, Schaumfaktor ${f(s.foamRatio, 2)}, Milchstand ${f(s.milkLevel * 100, 1)} %`);
  ok(s.milkTemp >= 55 && s.milkTemp <= 70, `${RECIPES[id].name}: Milchtemperatur 55–70 °C`, f(s.milkTemp, 1));
  ok(s.foamRatio >= 1.5 && s.foamRatio <= 3, `${RECIPES[id].name}: Schaumfaktor 1,5–3`, f(s.foamRatio, 2));
  ok(Math.abs(s.milkDrawn - RECIPES[id].milk) < 0.01, `${RECIPES[id].name}: Milchmenge`, f(s.milkDrawn, 2));
}
{
  const { s } = results.hotwater;
  ok(Math.abs(s.cupVolume - 200) < 0.01, 'Heißwasser 200 ml', `${f(s.cupVolume, 2)} ml, ${f(s.cupTemp, 1)} °C`);
  ok(results.rinse.s.trayMl > 39.9, 'Spülwasser in der Schale', f(results.rinse.s.trayMl, 2) + ' ml');
}

// ------------------------------------------------------------ Dauerlauf: Rezepte nacheinander in einer Maschine
{
  const sim = createSimulation();
  sim.step(60);
  let maxErr = 0, all = true, nan = null;
  for (let i = 0; i < 3; i += 1) {
    for (const id of Object.keys(RECIPES)) {
      if (sim.state.tankMl < 300) sim.maintenance.refillTank();
      if (sim.state.milkMl < 200) sim.maintenance.refillMilk();
      if (sim.state.trayLevel > 0.6) sim.maintenance.emptyTray();
      if (sim.state.tresterCount > 9) sim.maintenance.emptyTrester();
      sim.settings.spoutHeight = 70 + (i * 30) % 70;
      const r = run(sim, id);
      all = all && sim.state.phase === 'Fertig';
      maxErr = Math.max(maxErr, r.maxBalance); nan = nan || r.nan;
      sim.step(2);
    }
  }
  ok(all, 'Dauerlauf 3 × alle Rezepte fertig', `${sim.state.completed} Bezüge`);
  ok(maxErr < 0.1, 'Dauerlauf Massenbilanz', `max |Fehler| ${maxErr.toExponential(2)} ml`);
  ok(Math.abs(sim.state.balance.beansError) < 1e-6, 'Bohnenbilanz');
  ok(!nan, 'Dauerlauf keine NaN', nan || '');
}

// ------------------------------------------------------------ Verriegelungen
function blocked(label, prep, recipe, expect) {
  const sim = createSimulation();
  sim.step(60);
  prep(sim);
  const started = sim.start(recipe);
  sim.step(0.5);
  ok(!started && sim.state.message === expect && !sim.state.pumpOn, `Verriegelung: ${label}`, `${sim.state.phase} / ${sim.state.message}`);
  return sim;
}
const drainTank = (sim) => { while (sim.state.tankMl >= 80) { sim.start('hotwater'); while (sim.state.active) sim.step(0.5); } };
blocked('Wasser', drainTank, 'espresso', 'Wasser nachfüllen');
blocked('Bohnen', (sim) => { while (sim.state.beansG >= 9) { sim.maintenance.refillTank(); sim.maintenance.emptyTray(); sim.maintenance.emptyTrester(); run(sim, 'espresso'); } }, 'espresso', 'Bohnen nachfüllen');
blocked('Milch', (sim) => { for (let i = 0; i < 5; i++) { sim.maintenance.refillTank(); run(sim, 'milkfoam'); } }, 'cappuccino', 'Milch nachfüllen');
blocked('Schale voll', (sim) => { for (let i = 0; i < 25; i++) { sim.maintenance.refillTank(); run(sim, 'rinse'); } }, 'espresso', 'Schale leeren');
blocked('Schale fehlt', (sim) => sim.maintenance.setTray(false), 'espresso', 'Abtropfschale fehlt');
blocked('Trester voll', (sim) => { for (let i = 0; i < 12; i++) { sim.maintenance.refillTank(); sim.maintenance.refillBeans(); sim.maintenance.emptyTray(); run(sim, 'espresso'); } }, 'espresso', 'Trester leeren');
blocked('Tresterbehälter fehlt', (sim) => sim.maintenance.setTrester(false), 'espresso', 'Tresterbehälter fehlt');
blocked('Tresterbehälter fehlt (Heißwasser)', (sim) => sim.maintenance.setTrester(false), 'hotwater', 'Tresterbehälter fehlt');
blocked('Servicetür', (sim) => sim.maintenance.setDoor(true), 'espresso', 'Servicetür offen');
blocked('Brühgruppe', (sim) => { sim.maintenance.setDoor(true); sim.maintenance.setGroup(false); sim.maintenance.setDoor(false); }, 'espresso', 'Brühgruppe fehlt');
blocked('Ausgeschaltet', (sim) => sim.setPower(false), 'espresso', 'Ausgeschaltet');
// Milch-Rezept darf ohne Milch laufen? → nein; Heißwasser ohne Bohnen → ja
{
  const sim = createSimulation(); sim.step(60);
  while (sim.state.beansG >= 9) { sim.maintenance.refillTank(); sim.maintenance.emptyTray(); sim.maintenance.emptyTrester(); run(sim, 'espresso'); }
  sim.maintenance.refillTank();
  const r = run(sim, 'hotwater');
  ok(r.started && sim.state.phase === 'Fertig', 'Heißwasser ohne Bohnen möglich', `${r.started} ${sim.state.phase} ${sim.state.message} ${r.phases.join(',')}`);
  sim.maintenance.refillBeans();
  sim.step(8);
  ok(sim.state.phase === 'Bereit', 'Störung quittiert nach Nachfüllen', sim.state.phase);
}
// Tür öffnet während der Extraktion → Sofortstopp, danach Gruppe räumen
{
  const sim = createSimulation(); sim.step(60);
  sim.start('espresso');
  while (sim.state.phase !== 'Extraktion') sim.step(0.05);
  sim.step(3);
  sim.maintenance.setDoor(true);
  ok(!sim.state.active && sim.state.message === 'Servicetür offen' && !sim.state.pumpOn && sim.state.pressure === 0, 'Tür offen während Extraktion → Stopp');
  ok(Math.abs(sim.state.balance.waterError) < 0.1, 'Massenbilanz nach Notstopp', sim.state.balance.waterError.toExponential(2));
  sim.maintenance.setDoor(false); sim.step(0.1);
  const r = run(sim, 'espresso');
  ok(r.phases[0] === 'Auswurf' && sim.state.phase === 'Fertig' && sim.state.tresterCount === 2, 'Nächster Bezug räumt alte Kammer zuerst', r.phases.join(' → '));
}
// Tresterbehälter wird während der Extraktion gezogen → Sofortstopp, Quittierung nach Einsetzen, Schale bleibt drin
{
  const sim = createSimulation(); sim.step(60);
  ok(sim.state.tresterInserted === true && sim.state.sensors.tresterInserted === true, 'Tresterbehälter Default eingesetzt');
  sim.start('espresso');
  while (sim.state.phase !== 'Extraktion') sim.step(0.05);
  sim.step(3);
  sim.maintenance.setTrester(false);
  ok(!sim.state.active && sim.state.message === 'Tresterbehälter fehlt' && !sim.state.pumpOn && sim.state.pressure === 0 && sim.state.trayInserted,
    'Trester gezogen während Extraktion → Stopp (Schale bleibt drin)', `${sim.state.phase} / ${sim.state.message}`);
  ok(Math.abs(sim.state.balance.waterError) < 0.1, 'Massenbilanz nach Trester-Notstopp', sim.state.balance.waterError.toExponential(2));
  ok(sim.state.sensors.tresterInserted === false, 'Sensor tresterInserted folgt dem Behälter');
  sim.step(2);
  ok(sim.state.phase === 'Fehler' && sim.state.message === 'Tresterbehälter fehlt' && !sim.start('espresso'), 'Trester draußen: Störung bleibt, Start gesperrt');
  sim.maintenance.emptyTrester();
  ok(sim.state.tresterCount === 0, 'Trester leeren bei gezogenem Behälter');
  sim.maintenance.setTrester(true); sim.step(0.1);
  ok(sim.state.phase !== 'Fehler', 'Trester eingesetzt → Störung quittiert', `${sim.state.phase} / ${sim.state.message}`);
  const r = run(sim, 'espresso');
  ok(r.phases[0] === 'Auswurf' && sim.state.phase === 'Fertig' && sim.state.tresterCount === 2, 'Nach Trester-Stopp: alte Kammer zuerst geräumt, Bezug fertig', r.phases.join(' → '));
}
// Schale gezogen lässt den Tresterbehälter unberührt (getrennte Einschübe)
{
  const sim = createSimulation(); sim.step(60);
  sim.maintenance.setTray(false); sim.step(0.5);
  ok(sim.state.tresterInserted === true && sim.state.message === 'Abtropfschale fehlt', 'Schale gezogen: Trester bleibt eingesetzt');
  sim.maintenance.setTrester(false); sim.maintenance.setTray(true); sim.step(0.5);
  ok(sim.state.message === 'Tresterbehälter fehlt', 'Schale zurück, Trester fehlt → nächste Störung', sim.state.message);
  sim.maintenance.setTrester(true); sim.step(0.5);
  ok(sim.state.phase !== 'Fehler', 'Beide eingesetzt → keine Störung', `${sim.state.phase} / ${sim.state.message}`);
}
// Brühgruppe entnehmen mit Puck
{
  const sim = createSimulation(); sim.step(60);
  sim.start('espresso');
  while (sim.state.phase !== 'Extraktion') sim.step(0.05);
  sim.step(4);
  sim.maintenance.setDoor(true); sim.maintenance.setGroup(false);
  ok(sim.state.crank === 0 && sim.state.puck === 0 && Math.abs(sim.state.balance.waterError) < 0.1, 'Gruppe entnommen: Bilanz stimmt');
  sim.maintenance.setGroup(true); sim.maintenance.setDoor(false); sim.step(10);
  ok(sim.state.phase === 'Bereit', 'Gruppe eingesetzt → Bereit', sim.state.phase);
}
// Stop während Extraktion
{
  const sim = createSimulation(); sim.step(60);
  sim.start('lungo');
  while (sim.state.phase !== 'Extraktion') sim.step(0.05);
  sim.step(5); sim.stop();
  const phases = [];
  while (sim.state.active) { sim.step(0.05); if (phases.at(-1) !== sim.state.phase) phases.push(sim.state.phase); }
  ok(sim.state.message === 'Abgebrochen' && sim.state.tresterCount === 1, 'Stopp → Nachlauf → Auswurf → Abgebrochen', phases.join(' → '));
}
// Wasser geht während der Extraktion aus
{
  const sim = createSimulation(); sim.step(60);
  while (sim.state.tankMl > 150) { sim.start('hotwater'); while (sim.state.active) sim.step(0.5); }
  sim.maintenance.emptyTray();
  const r = run(sim, 'lungo');
  ok(sim.state.message === 'Wasser nachfüllen' && sim.state.crank === 0, 'Tank leer während Bezug → sicher beendet', r.phases.join(' → '));
  ok(r.maxBalance < 0.1, 'Massenbilanz bei Tank leer');
}
// Auslaufhöhe
{
  const sim = createSimulation();
  sim.settings.spoutHeight = 140; sim.step(2);
  ok(Math.abs(sim.state.spoutHeight - 140) < 1e-6, 'Auslaufhöhe einstellbar', f(sim.state.spoutHeight, 1));
  sim.settings.spoutHeight = 10; sim.step(2);
  ok(sim.state.spoutHeight === 70, 'Auslaufhöhe begrenzt 70 mm');
}

console.log(failures ? `\n${failures} Fehler` : '\nAlle Tests bestanden');
process.exit(failures ? 1 : 0);
