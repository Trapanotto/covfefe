// Brühwerk 2 — Physik-Simulation des Kaffeevollautomaten (Phase 3)
// ES-Modul ohne DOM-Abhängigkeit. Basis: bewährtes Modell aus dist/physics.mjs
// (Vibrationspumpe, OPV, PID-Thermoblock mit NTC-Verzögerung, Darcy/Kozeny-Carman-Puck,
// Extraktion EY/TDS, Dampfblock, Verriegelungen), erweitert um entnehmbare Brühgruppe
// mit Kurbeltrieb, Venturi-Milchsystem, Getränkerezepte und exakte Massenbilanz.
//
// Einheiten: ml ≙ g Wasser, s, bar, °C, W, J.

// ------------------------------------------------------------------ Stoffwerte
const ROOM = 22;                 // °C Umgebung / Tankwasser
const CP_WATER = 4.184;          // J/(g K)
const CP_MILK = 3.93;            // J/(g K) Vollmilch
const RHO_MILK = 1.03;           // g/ml
const CP_STEAM = 2.0;            // J/(g K) überhitzter Dampf
const LATENT = 2257;             // J/g Verdampfungsenthalpie

// ------------------------------------------------------------------ Kaffee-Thermoblock (301/303/304)
const CB_CAPACITY = 240;         // J/K Al-Druckguss + Edelstahlwendel
const CB_POWER = 1300;           // W Heizpatrone 303
const CB_LOSS = 1.6;             // W/K
const NTC_TAU = 1.6;             // s Zeitkonstante NTC 304
const MAINS_LIMIT = 2200;        // W Netzbudget (230 V / 10 A) für beide Heizungen

// ------------------------------------------------------------------ Dampf-Thermoblock (306/307/308/309)
const SB_CAPACITY = 180;         // J/K
const SB_POWER = 1000;           // W Heizpatrone 307
const SB_LOSS = 1.4;             // W/K
const STEAM_TARGET = 130;        // °C Dampfbetrieb
const STEAM_READY = 126;         // °C Freigabe Milchschaum
const SB_CUTOFF = 160;           // °C Sicherheitsthermostat 309
const HOT_WATER_TARGET = 97;     // °C Heißwasserbetrieb (ohne Sieden)

// ------------------------------------------------------------------ Hydraulik (Pumpe 210, OPV 217)
const PUMP_OPEN_FLOW = 10.8;     // ml/s bei 0 bar
const PUMP_MAX_PRESSURE = 15.0;  // bar bei Q = 0
const PUMP_CURVE_EXPONENT = 1.35;
const OPV_CRACK_PRESSURE = 8.85; // bar
const OPV_CONDUCTANCE = 4.8;     // ml/(s bar)
const PUMP_DRIVE_BREW = 0.8;     // Phasenanschnitt (TRIAC) während der Extraktion
const PUMP_DRIVE_PRE = 0.38;     // Vorbrühen mit reduzierter Pumpenleistung
const COMPLIANCE = 0.28;         // ml/bar Schläuche + Brühkammer
const RELIEF_CONDUCTANCE = 2.1;  // ml/(s bar) 3/2-Ventil-Entlastung
const FLOWMETER_PULSES_PER_ML = 2.05;
const COOL_FLUSH_FLOW = 2.6;     // ml/s Kühlspülung über 3/2-Ventil in die Schale
const RINSE_FLOW = 3.2;          // ml/s Spülen durch die Brühgruppe
const RINSE_PRESSURE = 1.1;      // bar
const HOT_WATER_FLOW = 2.8;      // ml/s über Drossel/Dampfventil

// ------------------------------------------------------------------ Extraktion
const SOLUBLE_FRACTION = 0.295;  // max. löslicher Anteil Röstkaffee
const SOLUBLE_FAST = 0.24;       // davon schnell lösliche Fraktion
const SLOW_RATE = 0.04;          // relative Geschwindigkeit der langsamen Fraktion
const EXTRACTION_RATE = 1.0;     // Grundrate (Bezug 93 °C, Mahlgrad 5, 2 ml/s)
const WETTING = 1.95;            // ml Wasser, die 1 g Kaffeemehl bindet
const viscosity = (t) => 0.02414 * Math.pow(10, 247.8 / (clamp(t, 5, 110) + 133.15)); // mPa s (Vogel)
const VISCOSITY_93C = 0.02414 * Math.pow(10, 247.8 / (93 + 133.15));

// ------------------------------------------------------------------ Mühle / Brühgruppe (Kurbeltrieb)
const GRIND_RATE = 0.95;         // g/s bei Mahlgrad 5 (fein = langsamer)
const GRINDER_RPM = 1500;        // min^-1 Abtrieb
const FILL_TIME = 1.5;           // s  Kurbel 0 → 0.25 + Pulver einfüllen
const PRESS_TIME = 1.6;          // s  Kurbel 0.25 → 0.5
const EJECT_TIME = 2.6;          // s  Kurbel 0.5 → 1 (= 0)
const CLOSE_TIME = 1.2;          // s  Spülen: Kurbel 0 → 0.5 ohne Pulver

// ------------------------------------------------------------------ Milchsystem (601–609)
const STEAM_WATER_FLOW = 0.40;   // g/s Pumpendosierung in den Dampfblock (Nennwert)
const STEAM_ESCAPE = 0.04;       // Dampfanteil, der nicht kondensiert (Schwaden)
const VENTURI_RATIO = 10.4;      // ml Milch je g Dampf (Düse Ø 0,8, Saughöhe Nennwert)
const FROTHER_CAPACITY = 25;     // J/K Aufschäumer + Steigrohr
const FROTHER_EXCHANGE = 3.0;    // W/K Wärmeübergang Strom ↔ Aufschäumer
const FROTHER_LOSS = 0.4;        // W/K Aufschäumer an Umgebung
const PURGE_TIME = 1.0;          // s Dampf-Nachspülen des Aufschäumers
const VENT_TIME = 0.6;           // s Drainageventil entlüftet Dampfblock

// ------------------------------------------------------------------ Behälter / Sensoren
const TANK_CAPACITY = 1800;      // ml (201)
const TANK_RESERVE = 80;         // ml Reed-Kontakt 207
const BEAN_CAPACITY = 250;       // g (501)
const MILK_CAPACITY = 500;       // ml (601)
const MILK_RESERVE = 15;         // ml Milchsensor 609
const TRAY_CAPACITY = 800;       // ml Abtropfschale 811, Schwimmer 813
const TRESTER_CAPACITY = 12;     // Pucks (814)
const FINISHED_HOLD = 6;         // s „Fertig“ bleibt sichtbar

function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function ease(x) { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); }
function num(v, fallback, lo, hi) { const n = Number(v); return Number.isFinite(n) ? clamp(n, lo, hi) : fallback; }
const fmt = (v, d = 0) => Number(v).toFixed(d).replace('.', ',');

// ------------------------------------------------------------------ Rezepte
// order: Reihenfolge der Stufen. dose g, water ml (Kaffee in der Tasse bzw. Heißwasser),
// temp °C Brühtemperatur, milk ml angesaugte Milch, foam 0–1 Luftregelventil
// (Schaumfaktor 1,5 + 1,5·foam → 1,5…3), preinfusion s, grindOffset Stufen relativ zum Stellring.
export const RECIPES = Object.freeze({
  espresso:   { id: 'espresso',   name: 'Espresso',        order: ['coffee'],         dose: 9,  water: 40,  temp: 93, preinfusion: 2.4 },
  lungo:      { id: 'lungo',      name: 'Kaffee',          order: ['coffee'],         dose: 12, water: 125, temp: 92, preinfusion: 1.5, grindOffset: 2 },
  cappuccino: { id: 'cappuccino', name: 'Cappuccino',      order: ['coffee', 'milk'], dose: 10, water: 40,  temp: 93, preinfusion: 2.4, milk: 100, foam: 0.75 },
  latte:      { id: 'latte',      name: 'Latte Macchiato', order: ['milk', 'coffee'], dose: 10, water: 40,  temp: 93, preinfusion: 2.4, milk: 180, foam: 0.45 },
  milkfoam:   { id: 'milkfoam',   name: 'Milchschaum',     order: ['milk'],           milk: 120, foam: 0.9 },
  hotwater:   { id: 'hotwater',   name: 'Heißwasser',      order: ['hotwater'],       water: 200, temp: 90 },
  rinse:      { id: 'rinse',      name: 'Spülen',          order: ['rinse'],          water: 40,  temp: 90 },
});

const PHASE_TEXT = {
  Bereit: 'Bereit', Aufheizen: 'Aufheizen …', Abkühlen: 'Thermoblock zu heiß – Kühlspülung',
  Mahlen: 'Mahlen …', Füllen: 'Brühkammer füllen', Pressen: 'Kaffeemehl pressen', Vorbrühen: 'Vorbrühen',
  Extraktion: 'Extraktion', Nachlauf: 'Druckentlastung (3/2-Ventil)', Auswurf: 'Trester auswerfen',
  Dampf: 'Dampf aufheizen …', Milchschaum: 'Milch aufschäumen', Heißwasser: 'Heißwasser', Spülen: 'Spülen',
  Fertig: 'Fertig', Fehler: 'Fehler', Ausgeschaltet: 'Ausgeschaltet',
};

export function createSimulation() {
  // Mahlgrad 1 = fein, 9 = grob. Werte gelten ab dem nächsten Bezug (spoutHeight sofort).
  const settings = {
    grind: 5, dose: 9, temp: 93, target: 40,       // Standardbezug start() ohne Rezept
    milk: 100, foam: 0.6,                          // Standard für Milchrezepte ohne eigene Werte
    spoutHeight: 100,                              // mm, 70–140
    powder: false,                                 // Pulvermodus (Mahlwerk aus)
    keepWarm: true,                                // Thermoblock im Leerlauf auf Solltemperatur halten
    cupWarmer: true,
    milkInletTemp: 6,                              // °C Milch aus dem Kühlschrank
  };

  const state = {};
  // interne Größen
  let cbEnergy, sbEnergy, prevNtc, pidIntegral, sbIntegral, remainder;
  let line, puckWater, trayWater, cupWater, cupMilk, cupAir, cupEnergy, cupMass, milkMass, milkEnergy;
  let tank, beans, milk, frotherTemp;
  let ledger;
  let job, phaseTime, idleTime, pendingEject, lastFault;
  let cbP, sbP, didCB, didSB;
  let brewTemp;
  let cs; // Kaffee-Stufe: { dose, grind, ground, dissolved, extracted, retainedSolute, volume, afterEject, faultMsg, ejectFrom }
  let ms; // Milch-/Wasser-Stufe: { sub, drawn, delivered, fault, abort }

  function freshState() {
    for (const k of Object.keys(state)) delete state[k];
    Object.assign(state, {
      phase: 'Aufheizen', message: PHASE_TEXT.Aufheizen, powered: true, active: false, done: false,
      recipe: null, stage: null, completed: 0,
      pumpOn: false, pumpFlow: 0, pressure: 0, opvFlow: 0,
      heaterDuty: 0, steamDuty: 0, blockTemp: ROOM, steamTemp: ROOM,
      valve3Open: false, steamValveOpen: false, milkValveOpen: false, drainValveOpen: false,
      grinderRpm: 0, grindSetting: settings.grind, doserOpen: false,
      crank: 0, puck: 0, puckWet: 0,
      cupVolume: 0, milkFoam: 0, spoutHeight: num(settings.spoutHeight, 100, 70, 140),
      coffeeFlow: 0, milkFlow: 0, hotWaterFlow: 0,
      tankLevel: 1, beanLevel: 1, trayLevel: 0, milkLevel: 1, tresterCount: 0,
      fanRpm: 0, doorOpen: false, trayInserted: true, tresterInserted: true, groupInserted: true,
      t: 0,
      // Telemetrie
      extraction: 0, tds: 0, brewRatio: 0, coffeeVolume: 0, dose: 0,
      ntcTemp: ROOM, inletTemp: ROOM, puckTemp: ROOM, puckCompression: 0, flowmeterPulses: 0,
      heaterPowerW: 0, steamPowerW: 0, steamPressure: 0,
      milkTemp: 0, foamRatio: 0, cupTemp: ROOM, milkDrawn: 0,
      elapsed: 0, brewElapsed: 0, phaseElapsed: 0,
      tankMl: TANK_CAPACITY, beansG: BEAN_CAPACITY, milkMl: MILK_CAPACITY, trayMl: 0,
      sensors: {}, actuators: {}, balance: {},
    });
  }

  function reset() {
    freshState();
    cbEnergy = 0; sbEnergy = 0; prevNtc = ROOM; pidIntegral = 0; sbIntegral = 0; remainder = 0;
    line = 0; puckWater = 0; trayWater = 0;
    cupWater = 0; cupMilk = 0; cupAir = 0; cupEnergy = 0; cupMass = 0; milkMass = 0; milkEnergy = 0;
    tank = TANK_CAPACITY; beans = BEAN_CAPACITY; milk = MILK_CAPACITY; frotherTemp = ROOM;
    ledger = {
      waterIn: TANK_CAPACITY, trayEmptied: 0, tresterWater: 0, tresterEmptied: 0, served: 0,
      vented: 0, groupRemoved: 0, spilled: 0,
      milkIn: MILK_CAPACITY, milkServed: 0, beansIn: BEAN_CAPACITY, ground: 0,
    };
    job = null; phaseTime = 0; idleTime = 0; pendingEject = false; lastFault = null;
    brewTemp = settings.temp; cs = null; ms = null;
    publish();
  }

  // ---------------------------------------------------------------- Hilfen
  function enter(phase, message) {
    state.phase = phase;
    state.message = message ?? PHASE_TEXT[phase] ?? phase;
    phaseTime = 0;
    state.phaseElapsed = 0;
  }
  const grindNow = () => Math.round(num(settings.grind, 5, 1, 9));
  const sbTemp = () => ROOM + sbEnergy / SB_CAPACITY;

  function addTray(v) {
    if (v <= 0) return;
    if (state.trayInserted) trayWater += v; else ledger.spilled += v;
  }
  function addCup(waterMl, milkMl, tempC) {
    cupWater += waterMl; cupMilk += milkMl;
    const m = waterMl + milkMl * RHO_MILK;
    cupMass += m; cupEnergy += m * tempC;
  }
  function serveCup() {
    ledger.served += cupWater; ledger.milkServed += cupMilk;
    cupWater = 0; cupMilk = 0; cupAir = 0; cupEnergy = 0; cupMass = 0; milkMass = 0; milkEnergy = 0;
  }

  // ---------------------------------------------------------------- Kaffee-Thermoblock (PID, NTC)
  function transferEff(flow) { return flow <= 0 ? 1 : -Math.expm1(-10.5 / (flow + 0.6)); }
  function targetBlock() { return ROOM + (brewTemp - ROOM) / transferEff(2.0); }

  function heatCoffee(dt, waterFlow, allow) {
    didCB = true;
    const target = targetBlock();
    state.ntcTemp += (state.blockTemp - state.ntcTemp) * -Math.expm1(-dt / NTC_TAU);
    const dNtc = (state.ntcTemp - prevNtc) / dt;
    prevNtc = state.ntcTemp;
    const cap = clamp((MAINS_LIMIT - sbP) / CB_POWER, 0, 1);
    let duty = 0;
    if (allow && state.powered) {
      const error = target - state.ntcTemp;
      const ff = (target - ROOM) * (CB_LOSS + waterFlow * CP_WATER * transferEff(waterFlow)) / CB_POWER;
      const raw = ff + 0.25 * error + 0.025 * pidIntegral - 1.05 * dNtc;
      duty = clamp(raw, 0, cap);
      if (!((raw >= cap && error > 0) || (raw <= 0 && error < 0))) pidIntegral = clamp(pidIntegral + error * dt, -35, 35);
    }
    cbP = duty * CB_POWER;
    state.heaterDuty = duty;
    state.heaterPowerW = cbP;
    const rise = cbEnergy / CB_CAPACITY;
    const tr = transferEff(waterFlow);
    const loss = rise * (CB_LOSS + waterFlow * CP_WATER * tr);
    cbEnergy = Math.max(0, cbEnergy + (cbP - loss) * dt);
    state.blockTemp = ROOM + cbEnergy / CB_CAPACITY;
    state.inletTemp = ROOM + rise * tr;
  }
  const coffeeWarm = (tol = 0.5) => state.ntcTemp >= brewTemp - tol && state.blockTemp >= targetBlock() - 0.8;

  // ---------------------------------------------------------------- Dampf-Thermoblock (PI, Thermostat)
  // water: g Wasser in diesem Schritt; evaporate: Dampfbetrieb, sonst Heißwasser.
  function steamHeat(dt, water, target, evaporate) {
    didSB = true;
    const T = sbTemp();
    const cap = clamp((MAINS_LIMIT - cbP) / SB_POWER, 0, 1);
    let duty = 0;
    if (state.powered && target > 0 && T < SB_CUTOFF) {
      const err = target - T;
      sbIntegral = clamp(sbIntegral + err * dt, -40, 40);
      const perGram = evaporate ? CP_WATER * (100 - ROOM) + LATENT : CP_WATER * (target - 4 - ROOM);
      const ff = (SB_LOSS * (target - ROOM) + (water / dt) * perGram) / SB_POWER;
      duty = clamp(ff + 0.08 * err + 0.01 * sbIntegral, 0, cap);
    } else sbIntegral *= 0.99;
    let steam = 0, liquid = 0, absorbed = 0, liquidTemp = ROOM;
    if (water > 0) {
      if (evaporate) {
        const x = clamp((T - 100) / 12, 0, 1);       // Dampfqualität
        steam = water * x;
        liquid = water - steam;
        liquidTemp = Math.max(ROOM, Math.min(T, 100));
        absorbed = steam * (CP_WATER * (100 - ROOM) + LATENT + CP_STEAM * Math.max(0, T - 100)) +
          liquid * CP_WATER * (liquidTemp - ROOM);
      } else {
        liquid = water;
        liquidTemp = clamp(T - 3, ROOM, 95);
        absorbed = liquid * CP_WATER * (liquidTemp - ROOM);
      }
    }
    sbP = duty * SB_POWER;
    state.steamDuty = duty;
    state.steamPowerW = sbP;
    sbEnergy = Math.max(0, sbEnergy + (sbP - SB_LOSS * (T - ROOM)) * dt - absorbed);
    state.steamTemp = sbTemp();
    return { steam, liquid, liquidTemp, steamTemp: T, quality: water > 0 ? steam / water : 0 };
  }

  // ---------------------------------------------------------------- Pumpe / OPV
  function pumpCurve(p, drive) {
    if (drive <= 0) return 0;
    const maxP = PUMP_MAX_PRESSURE * drive;
    if (p >= maxP) return 0;
    return PUMP_OPEN_FLOW * drive * (1 - Math.pow(p / maxP, PUMP_CURVE_EXPONENT));
  }
  const opvCurve = (p) => (p <= OPV_CRACK_PRESSURE ? 0 : OPV_CONDUCTANCE * (p - OPV_CRACK_PRESSURE));
  function pumpFrom(v, dt) {
    const w = Math.max(0, Math.min(tank, v));
    tank -= w;
    state.pumpFlow = w / dt;
    state.pumpOn = w > 0;
    state.flowmeterPulses += w * FLOWMETER_PULSES_PER_ML;
    return w;
  }

  // ---------------------------------------------------------------- Verriegelungen
  function planNeeds(plan) {
    return {
      coffee: plan.includes('coffee'),
      group: true,
      milk: plan.includes('milk'),
      rinse: plan.includes('rinse'),
    };
  }
  function interlock(plan, recipe, opts = {}) {
    if (!state.powered) return 'Ausgeschaltet';
    const need = planNeeds(plan);
    if (!state.groupInserted) return 'Brühgruppe fehlt';
    if (state.doorOpen) return 'Servicetür offen';
    if (!state.trayInserted) return 'Abtropfschale fehlt';
    if (!state.tresterInserted) return 'Tresterbehälter fehlt';
    if (trayWater >= TRAY_CAPACITY) return 'Schale leeren';
    if (need.coffee && state.tresterCount >= TRESTER_CAPACITY) return 'Trester leeren';
    if (tank < TANK_RESERVE) return 'Wasser nachfüllen';
    if (need.coffee && !settings.powder && beans < (recipe?.dose ?? num(settings.dose, 9, 1, 16))) return 'Bohnen nachfüllen';
    if ((need.milk || opts.milk) && milk < MILK_RESERVE) return 'Milch nachfüllen';
    return '';
  }

  // Gilt eine gemeldete Störung noch? (z. B. Bohnen reichen nicht für die Rezeptdosis)
  function faultActive(msg) {
    switch (msg) {
      case 'Bohnen nachfüllen': return !settings.powder && beans < (lastDose || 9);
      case 'Milch nachfüllen': return milk < MILK_RESERVE;
      case 'Wasser nachfüllen': return tank < TANK_RESERVE;
      default: return false;
    }
  }
  let lastDose = 0;

  // ---------------------------------------------------------------- Ablaufsteuerung
  function resolveRecipe(r) {
    let base;
    if (r == null) {
      base = { ...RECIPES.espresso, id: 'custom', name: 'Espresso',
        dose: num(settings.dose, 9, 5, 16), water: num(settings.target, 40, 10, 300), temp: num(settings.temp, 93, 80, 98) };
    } else if (typeof r === 'string') {
      if (!RECIPES[r]) return null;
      base = { ...RECIPES[r] };
    } else if (typeof r === 'object') {
      base = { ...(RECIPES[r.id] ?? RECIPES.espresso), ...r };
    } else return null;
    const order = Array.isArray(base.order) && base.order.length ? base.order.filter((s) => ['coffee', 'milk', 'hotwater', 'rinse'].includes(s)) : ['coffee'];
    return {
      ...base, order,
      dose: num(base.dose, 9, 5, 16),
      water: num(base.water, 40, 5, 400),
      temp: num(base.temp, 93, 80, 98),
      milk: num(base.milk ?? settings.milk, 100, 10, 400),
      foam: num(base.foam ?? settings.foam, 0.6, 0, 1),
      preinfusion: num(base.preinfusion, 2.4, 0, 8),
      grindOffset: Math.round(num(base.grindOffset, 0, -4, 4)),
    };
  }

  function start(r) {
    if (job) return false;
    const recipe = resolveRecipe(r);
    if (!recipe) { state.message = 'Unbekanntes Rezept'; return false; }
    const fault = interlock(recipe.order, recipe);
    lastDose = recipe.dose;
    if (fault) { fail(fault); return false; }
    serveCup();
    job = { recipe, plan: recipe.order, index: -1 };
    state.active = true; state.done = false;
    state.recipe = recipe.id; state.elapsed = 0; state.brewElapsed = 0; state.flowmeterPulses = 0;
    state.extraction = 0; state.tds = 0; state.brewRatio = 0; state.coffeeVolume = 0; state.dose = 0;
    state.milkDrawn = 0; state.milkTemp = 0; state.foamRatio = 0;
    brewTemp = recipe.order.includes('coffee') || recipe.order.includes('rinse') ? recipe.temp : num(settings.temp, 93, 80, 98);
    pidIntegral = 0; prevNtc = state.ntcTemp;
    lastFault = null;
    nextStage();
    return true;
  }

  function remainingPlan() { return job ? job.plan.slice(job.index + 1) : []; }

  function nextStage() {
    job.index += 1;
    const name = job.plan[job.index];
    state.stage = name ?? null;
    if (!name) { endJob('Fertig', `${job.recipe.name} fertig`); return; }
    if (name === 'coffee' || name === 'rinse') {
      const grind = clamp(grindNow() + job.recipe.grindOffset, 1, 9);
      cs = { dose: name === 'coffee' ? job.recipe.dose : 0, grind, ground: 0, dissolved: 0, dissolvedFast: 0, extracted: 0,
        retainedSolute: 0, volume: 0, afterEject: 'next', faultMsg: '', ejectFrom: 0.5, delivered: 0 };
      state.grindSetting = grind;
      state.dose = cs.dose;
      if (pendingEject) { cs.afterEject = 'restart'; cs.ejectFrom = state.crank; enter('Auswurf', 'Brühgruppe räumen'); return; }
      beginHeating();
    } else if (name === 'milk') {
      ms = { sub: 0, drawn: 0, fault: '', abort: false };
      if (sbTemp() >= STEAM_READY) enter('Milchschaum'); else enter('Dampf');
    } else if (name === 'hotwater') {
      ms = { sub: 0, delivered: 0, abort: false };
      enter('Heißwasser', 'Heißwasser – aufheizen …');
    }
  }

  function beginHeating() {
    if (state.stage === 'coffee' && state.blockTemp > targetBlock() + 0.35) enter('Abkühlen');
    else enter('Aufheizen');
  }
  function afterHeating() {
    if (state.stage === 'rinse') enter('Spülen');
    else if (settings.powder) { cs.ground = cs.dose; enter('Füllen', 'Pulver einfüllen'); }
    else enter('Mahlen', `Mahlen ${fmt(cs.dose, 1)} g · Mahlgrad ${cs.grind}`);
  }

  function quietOutputs() {
    state.pumpOn = false; state.pumpFlow = 0; state.opvFlow = 0;
    state.coffeeFlow = 0; state.milkFlow = 0; state.hotWaterFlow = 0;
    state.valve3Open = false; state.steamValveOpen = false; state.milkValveOpen = false; state.drainValveOpen = false;
    state.doserOpen = false; state.grinderRpm = 0;
    state.actuators.brewMotor = false;
  }

  function endJob(phase, message) {
    quietOutputs();
    if (line > 0) { addTray(line); line = 0; }
    state.pressure = 0;
    state.active = false;
    state.done = phase === 'Fertig';
    if (state.done) state.completed += 1;
    state.stage = null;
    job = null; cs = null; ms = null;
    idleTime = 0;
    lastFault = phase === 'Fehler' ? message : null;
    enter(phase, message);
  }
  function fail(message) {
    lastFault = message;
    if (state.phase !== 'Fehler' || state.message !== message) enter(message === 'Ausgeschaltet' ? 'Ausgeschaltet' : 'Fehler', message);
  }

  // Sofortabschaltung (Tür, Brühgruppe, Schale, Tresterbehälter, Netz): Ventile stromlos → Leitung entlastet in die Schale
  function emergencyStop(message) {
    if (!job) return;
    if (state.puck > 0 || state.crank > 1e-3) pendingEject = true;
    endJob(message === 'Ausgeschaltet' ? 'Ausgeschaltet' : 'Fehler', message);
    lastFault = message;
  }

  function stop() {
    if (!job) return false;
    const ph = state.phase;
    if (state.stage === 'coffee' || state.stage === 'rinse') {
      if (['Vorbrühen', 'Extraktion', 'Spülen'].includes(ph)) releaseTo('abort');
      else if (['Füllen', 'Pressen'].includes(ph)) { cs.afterEject = 'abort'; cs.ejectFrom = state.crank; enter('Auswurf'); }
      else if (['Nachlauf', 'Auswurf'].includes(ph)) cs.afterEject = 'abort';
      else endJob('Bereit', 'Abgebrochen');
    } else if (state.stage === 'milk') {
      ms.abort = true;
      if (ph === 'Dampf') endJob('Bereit', 'Abgebrochen');
      else if (ms.sub === 0) { ms.sub = 1; phaseTime = 0; }
    } else endJob('Bereit', 'Abgebrochen');
    return true;
  }

  function releaseTo(after, msg = '') {
    cs.afterEject = after; cs.faultMsg = msg;
    enter('Nachlauf');
  }

  // ---------------------------------------------------------------- Kaffee-Stufe
  function coolFlush(dt) {
    state.valve3Open = true;
    const w = pumpFrom(COOL_FLUSH_FLOW * dt, dt);
    addTray(w);
    state.pressure = 0.35;
    heatCoffee(dt, w / dt, false);
    if (tank <= 0) { endJob('Fehler', 'Wasser nachfüllen'); return; }
    if (state.blockTemp <= targetBlock() + 0.25) afterHeating();
  }

  function grind(dt) {
    heatCoffee(dt, 0, true);
    const rate = GRIND_RATE * Math.pow(1.07, cs.grind - 5);
    const ramp = clamp(phaseTime / 0.25, 0, 1);
    const g = Math.min(rate * ramp * dt, beans, cs.dose - cs.ground);
    beans -= g; cs.ground += g; ledger.ground += g;
    const load = 1 - 0.035 * (5 - cs.grind);       // feiner Mahlgrad → höhere Last
    state.grinderRpm = Math.round(GRINDER_RPM * ramp * load);
    state.actuators.grinder = true;
    state.message = `Mahlen ${fmt(cs.ground, 1)} / ${fmt(cs.dose, 1)} g · Mahlgrad ${cs.grind}`;
    if (cs.ground >= cs.dose - 1e-9 || beans <= 1e-9) {
      cs.dose = cs.ground; state.dose = cs.dose;
      enter('Füllen');
    }
  }

  function fill(dt) {
    heatCoffee(dt, 0, true);
    const tau = phaseTime;
    state.crank = 0.25 * ease(tau / 0.8);
    state.actuators.brewMotor = tau < 0.8;
    state.doserOpen = !settings.powder && tau >= 0.8;
    state.puck = Math.max(state.puck, ease((tau - 0.8) / 0.6));
    if (tau >= FILL_TIME) { state.crank = 0.25; state.puck = 1; enter('Pressen'); }
  }

  function press(dt) {
    heatCoffee(dt, 0, true);
    const p = ease(phaseTime / PRESS_TIME);
    state.crank = 0.25 + 0.25 * p;
    state.puckCompression = 0.5 * p;
    state.actuators.brewMotor = true;
    if (phaseTime >= PRESS_TIME) {
      state.crank = 0.5;
      state.puckTemp = Math.max(state.puckTemp, ROOM);
      enter('Vorbrühen');
    }
  }

  function dissolve(dt, throughPuck, mixedWater, inCup, lost) {
    const dose = Math.max(cs.dose, 0.5);
    const heatCap = dose * 1.45 + 12 + puckWater * CP_WATER;
    const hotMix = throughPuck * CP_WATER / heatCap;
    const roomLoss = 0.16 * dt / heatCap;
    const eq = (hotMix * state.inletTemp + roomLoss * ROOM) / (hotMix + roomLoss);
    state.puckTemp += (eq - state.puckTemp) * -Math.expm1(-hotMix - roomLoss);
    if (mixedWater <= 0) return;
    const tempFactor = Math.exp((state.puckTemp - 93) / 22);
    const surface = Math.pow(1.12, 5 - cs.grind);
    const flowRate = Math.max(0.25, throughPuck / dt);
    const contact = Math.pow(2.0 / flowRate, 0.25);
    const rate = EXTRACTION_RATE * tempFactor * surface * contact;
    // Zwei-Pool-Modell: leicht lösliche Anteile (Oberfläche) + diffusionsbegrenzter Rest im Partikelinneren
    const fastLeft = Math.max(0, dose * SOLUBLE_FAST - cs.dissolvedFast);
    const slowLeft = Math.max(0, dose * (SOLUBLE_FRACTION - SOLUBLE_FAST) - (cs.dissolved - cs.dissolvedFast));
    const dFast = fastLeft * -Math.expm1(-rate * throughPuck / dose);
    const dSlow = slowLeft * -Math.expm1(-SLOW_RATE * rate * throughPuck / dose);
    const d = dFast + dSlow;
    cs.dissolvedFast += dFast;
    cs.dissolved += d;
    const mixedMass = d + cs.retainedSolute;
    cs.extracted += mixedMass * (inCup / mixedWater);
    cs.retainedSolute = mixedMass * Math.max(0, mixedWater - inCup - lost) / mixedWater;
    state.extraction = 100 * cs.extracted / dose;
    state.tds = cs.volume > 0.05 ? 100 * cs.extracted / (cs.volume + cs.extracted) : 0;
    state.brewRatio = cs.volume / dose;
  }

  function brew(dt) {
    state.brewElapsed += dt;
    const pre = state.phase === 'Vorbrühen';
    const drive = pre ? PUMP_DRIVE_PRE : PUMP_DRIVE_BREW;
    const dose = cs.dose;
    const wetCap = WETTING * dose;
    const wetting = clamp(puckWater / wetCap, 0, 1);
    const targetComp = 0.50 + 0.44 * wetting * (state.pressure / OPV_CRACK_PRESSURE);
    state.puckCompression += (targetComp - state.puckCompression) * -Math.expm1(-dt / 0.85);

    // Darcy / Kozeny-Carman inkl. Viskosität (Vogel), Benetzung, Verdichtung, Erosion
    const visc = viscosity(state.puckTemp) / VISCOSITY_93C;
    const erosion = 1 - 0.14 * clamp(cs.dissolved / (dose * SOLUBLE_FRACTION), 0, 1);
    const grindF = Math.pow(1.39, 5 - cs.grind);
    const resistance = Math.max(0.35,
      3.85 * grindF * (dose / 9) * (0.58 + 0.42 * wetting) * (0.64 + 0.52 * state.puckCompression) * visc * erosion);
    const g = 1 / resistance;

    // Implizite Druck-Fluss-Bilanz: C·P = line + Pumpe(P)·dt − (OPV(P) + g·P)·dt
    let lo = 0, hi = PUMP_MAX_PRESSURE + 0.5;
    for (let i = 0; i < 18; i += 1) {
      const mid = 0.5 * (lo + hi);
      const qIn = Math.min(tank, dt * pumpCurve(mid, drive));
      const qOut = dt * (opvCurve(mid) + g * mid);
      if (COMPLIANCE * mid - (line + qIn - qOut) > 0) hi = mid; else lo = mid;
    }
    const P = 0.5 * (lo + hi);
    const incoming = pumpFrom(dt * pumpCurve(P, drive), dt);
    let opvOut = dt * opvCurve(P);
    let through = dt * g * P;
    const avail = line + incoming;
    if (opvOut + through > avail) { const s = avail / (opvOut + through); opvOut *= s; through *= s; }
    line = avail - opvOut - through;
    state.pressure = line / COMPLIANCE;
    state.opvFlow = opvOut / dt;
    addTray(opvOut);

    const mixed = puckWater + through;
    puckWater = Math.min(mixed, wetCap);
    const outgoing = mixed - puckWater;
    const remaining = Math.max(0, cs.volume < job.recipe.water ? job.recipe.water - cs.volume : 0);
    const inCup = Math.min(outgoing, remaining);
    const lost = outgoing - inCup;
    addTray(lost);
    cs.volume += inCup;
    state.coffeeVolume = cs.volume;
    state.coffeeFlow = inCup / dt;
    state.puckWet = clamp(puckWater / wetCap, 0, 1);

    heatCoffee(dt, state.pumpFlow, true);
    dissolve(dt, through, mixed, inCup, lost);
    addCup(inCup, 0, Math.max(ROOM, state.puckTemp - 3));

    state.message = `${pre ? 'Vorbrühen' : 'Extraktion'} · ${fmt(cs.volume, 1)} / ${fmt(job.recipe.water)} ml · ${fmt(state.pressure, 1)} bar`;
    if (cs.volume >= job.recipe.water - 1e-9) releaseTo('next');
    else if (tank <= 0) releaseTo('fault', 'Wasser nachfüllen');
    else if (pre && phaseTime >= job.recipe.preinfusion) enter('Extraktion');
  }

  function depressurize(dt) {
    state.valve3Open = true;
    const drained = line * -Math.expm1(-RELIEF_CONDUCTANCE * dt / COMPLIANCE);
    line -= drained;
    addTray(drained);
    state.pressure = line / COMPLIANCE;
    heatCoffee(dt, 0, true);
    if (state.pressure < 0.04) {
      addTray(line); line = 0; state.pressure = 0;
      cs.ejectFrom = state.crank;
      enter('Auswurf');
    }
  }

  function eject(dt) {
    heatCoffee(dt, 0, true);
    const from = cs.ejectFrom;
    const p = ease(phaseTime / EJECT_TIME);
    state.crank = from + (1 - from) * p;
    state.actuators.brewMotor = true;
    state.puckCompression *= Math.exp(-dt / 0.3);
    if (p >= 0.55 && state.puck > 0) {
      // Abstreifer 416 schiebt den Puck in den Tresterbehälter
      state.tresterCount += 1;
      ledger.tresterWater += puckWater;
      puckWater = 0; state.puck = 0; state.puckWet = 0;
    }
    if (phaseTime >= EJECT_TIME) {
      state.crank = 0; state.puckCompression = 0;
      if (state.puck > 0 || puckWater > 0) { // Sicherheitsnetz (sehr kurze Auswürfe)
        if (state.puck > 0) state.tresterCount += 1;
        ledger.tresterWater += puckWater; puckWater = 0; state.puck = 0; state.puckWet = 0;
      }
      pendingEject = false;
      const after = cs.afterEject;
      if (after === 'next') nextStage();
      else if (after === 'restart') { cs.afterEject = 'next'; beginHeating(); }
      else if (after === 'fault') endJob('Fehler', cs.faultMsg || 'Fehler');
      else endJob('Bereit', 'Abgebrochen');
    }
  }

  function rinse(dt) {
    if (phaseTime < CLOSE_TIME) {             // Brühgruppe ohne Pulver schließen
      heatCoffee(dt, 0, true);
      state.crank = 0.5 * ease(phaseTime / CLOSE_TIME);
      state.actuators.brewMotor = true;
      return;
    }
    state.crank = 0.5;
    const want = Math.min(RINSE_FLOW * dt, job.recipe.water - cs.delivered);
    const w = pumpFrom(want, dt);
    const lineTarget = RINSE_PRESSURE * COMPLIANCE;
    const toLine = Math.min(w, Math.max(0, lineTarget - line));
    line += toLine;
    const out = w - toLine;
    addTray(out);                             // Spülwasser über Auslauf in die Abtropfschale
    cs.delivered += w;
    state.coffeeFlow = out / dt;
    state.pressure = line / COMPLIANCE;
    heatCoffee(dt, w / dt, true);
    state.message = `Spülen ${fmt(cs.delivered)} / ${fmt(job.recipe.water)} ml`;
    if (cs.delivered >= job.recipe.water - 1e-9) releaseTo('next');
    else if (tank <= 0) releaseTo('fault', 'Wasser nachfüllen');
  }

  function coffeeStage(dt) {
    switch (state.phase) {
      case 'Abkühlen': coolFlush(dt); break;
      case 'Aufheizen':
        heatCoffee(dt, 0, true);
        if (coffeeWarm(state.stage === 'rinse' ? 1 : 0.5)) afterHeating();
        break;
      case 'Mahlen': grind(dt); break;
      case 'Füllen': fill(dt); break;
      case 'Pressen': press(dt); break;
      case 'Vorbrühen': case 'Extraktion': brew(dt); break;
      case 'Spülen': rinse(dt); break;
      case 'Nachlauf': depressurize(dt); break;
      case 'Auswurf': eject(dt); break;
      default: heatCoffee(dt, 0, true);
    }
  }

  // ---------------------------------------------------------------- Milch-Stufe (Venturi)
  function milkStage(dt) {
    if (state.phase === 'Dampf') {
      steamHeat(dt, 0, STEAM_TARGET, true);
      state.message = `Dampf aufheizen ${fmt(sbTemp())} / ${STEAM_TARGET} °C`;
      if (sbTemp() >= STEAM_READY) enter('Milchschaum');
      return;
    }
    const r = job.recipe;
    if (ms.sub === 2) {                        // Drainageventil entlüftet den Dampfblock
      steamHeat(dt, 0, remainingPlan().includes('milk') ? STEAM_TARGET : 0, true);
      state.drainValveOpen = true;
      state.steamPressure *= Math.exp(-dt / 0.15);
      state.message = 'Dampfblock entlüften';
      if (phaseTime >= VENT_TIME) {
        state.steamPressure = 0;
        if (ms.fault) endJob('Fehler', ms.fault);
        else if (ms.abort) endJob('Bereit', 'Abgebrochen');
        else nextStage();
      }
      return;
    }
    // Pumpe dosiert Wasser in den heißen Block → Dampf; Dosierung folgt der Blocktemperatur
    const T = sbTemp();
    const q = STEAM_WATER_FLOW * clamp((T - 102) / 20, 0, 1);
    const w = pumpFrom(q * dt, dt);
    const res = steamHeat(dt, w, STEAM_TARGET, true);
    state.steamValveOpen = true;
    const sat = clamp((res.steamTemp - 100) / 30, 0, 1);
    state.steamPressure = 0.3 + 1.2 * sat;
    state.pressure = state.steamPressure + 0.2 * (w > 0 ? 1 : 0);
    const escaped = res.steam * STEAM_ESCAPE;
    const condensed = res.steam - escaped;
    ledger.vented += escaped;
    const hSteam = CP_WATER * 100 + LATENT + CP_STEAM * Math.max(0, res.steamTemp - 100);
    const H = FROTHER_EXCHANGE * dt;

    let milkMl = 0;
    if (ms.sub === 0) {
      state.milkValveOpen = true;
      // Venturi: Saugleistung ∝ Dampfmassenstrom; Saughöhe (Füllstand) und Luftanteil mindern sie
      const lift = 1 - 0.05 * (1 - milk / MILK_CAPACITY);
      const air = 1 - 0.06 * (r.foam - 0.5);
      milkMl = Math.min(VENTURI_RATIO * lift * air * (res.steam + res.liquid), milk, r.milk - ms.drawn);
      milkMl = Math.max(0, milkMl);
      milk -= milkMl; ms.drawn += milkMl; state.milkDrawn = ms.drawn;
    }
    // Energiebilanz Mischung: Milch + kondensierender Dampf + Restwasser + Aufschäumer
    const mM = milkMl * RHO_MILK;
    const tIn = num(settings.milkInletTemp, 6, 0, 40);
    const num_ = mM * CP_MILK * tIn + condensed * hSteam + res.liquid * CP_WATER * res.liquidTemp + H * frotherTemp;
    const den = mM * CP_MILK + (condensed + res.liquid) * CP_WATER + H;
    let tOut = den > 0 ? num_ / den : frotherTemp;
    tOut = Math.min(tOut, 99);
    frotherTemp += (H * (tOut - frotherTemp) - FROTHER_LOSS * dt * (frotherTemp - ROOM)) / FROTHER_CAPACITY;

    const waterToCup = condensed + res.liquid;
    addCup(waterToCup, milkMl, tOut);
    const mixMass = mM + waterToCup;
    milkMass += mixMass; milkEnergy += mixMass * tOut;
    state.milkTemp = milkMass > 0 ? milkEnergy / milkMass : 0;
    // Luft über Luftregelventil 606: Schaumfaktor 1,5…3, nur mit trockenem Dampf voll wirksam
    const factor = 1.5 + 1.5 * r.foam;
    const eff = 1 + (factor - 1) * res.quality;
    cupAir += milkMl * (eff - 1);
    state.foamRatio = cupMilk > 0 ? (cupMilk + cupAir) / cupMilk : 0;
    state.milkFlow = (milkMl + waterToCup) / dt;

    if (ms.sub === 0) {
      state.message = `Milchschaum ${fmt(ms.drawn)} / ${fmt(r.milk)} ml · ${fmt(state.milkTemp)} °C`;
      if (ms.drawn >= r.milk - 1e-6) { ms.sub = 1; phaseTime = 0; }
      else if (milk <= 1e-9) { ms.fault = 'Milch nachfüllen'; ms.sub = 1; phaseTime = 0; }
      else if (tank <= 0) { ms.fault = 'Wasser nachfüllen'; ms.sub = 1; phaseTime = 0; }
    } else {
      state.message = 'Aufschäumer mit Dampf nachspülen';
      if (phaseTime >= PURGE_TIME || tank <= 0) { ms.sub = 2; phaseTime = 0; }
    }
  }

  // ---------------------------------------------------------------- Heißwasser-Stufe
  function hotWaterStage(dt) {
    const r = job.recipe;
    if (ms.sub === 0) {
      steamHeat(dt, 0, HOT_WATER_TARGET, false);
      if (sbTemp() >= HOT_WATER_TARGET - 5) { ms.sub = 1; phaseTime = 0; }
      return;
    }
    state.steamValveOpen = true;
    const w = pumpFrom(Math.min(HOT_WATER_FLOW * dt, r.water - ms.delivered), dt);
    const res = steamHeat(dt, w, HOT_WATER_TARGET, false);
    ms.delivered += w;
    addCup(w, 0, res.liquidTemp);
    state.hotWaterFlow = w / dt;
    state.pressure = w > 0 ? 0.9 : 0;
    state.message = `Heißwasser ${fmt(ms.delivered)} / ${fmt(r.water)} ml`;
    if (ms.delivered >= r.water - 1e-9) nextStage();
    else if (tank <= 0) endJob('Fehler', 'Wasser nachfüllen');
  }

  // ---------------------------------------------------------------- Leerlauf
  function idle(dt) {
    idleTime += dt;
    state.puckTemp = ROOM + (state.puckTemp - ROOM) * Math.exp(-dt / 25);
    state.pressure = 0;
    if (!state.powered) { if (state.phase !== 'Ausgeschaltet') enter('Ausgeschaltet'); return; }
    brewTemp = num(settings.temp, 93, 80, 98);
    if (state.phase === 'Fertig' && idleTime < FINISHED_HOLD) return;
    const fault = interlock(['coffee'], null, { milk: lastFault === 'Milch nachfüllen' });
    if (fault) { fail(fault); return; }
    if (lastFault && faultActive(lastFault)) { fail(lastFault); return; }
    lastFault = null;
    if (state.phase === 'Fertig' && idleTime < FINISHED_HOLD) return;
    const warm = !settings.keepWarm || coffeeWarm(2);
    if (state.phase === 'Bereit' && state.message === 'Abgebrochen' && idleTime < FINISHED_HOLD) return;
    if (!warm) { if (state.phase !== 'Aufheizen') enter('Aufheizen'); }
    else if (state.phase !== 'Bereit') enter('Bereit');
    else if (state.message !== 'Bereit') state.message = 'Bereit';
  }

  // ---------------------------------------------------------------- Integration
  function integrate(dt) {
    cbP = 0; sbP = 0; didCB = false; didSB = false;
    state.t += dt;
    phaseTime += dt;
    state.phaseElapsed = phaseTime;
    quietOutputs();
    state.actuators.grinder = false;
    if (state.stage !== 'milk' && state.stage !== 'hotwater') state.pressure = line / COMPLIANCE;

    if (job) {
      if (!state.powered) emergencyStop('Ausgeschaltet');
      else if (!state.groupInserted) emergencyStop('Brühgruppe fehlt');
      else if (state.doorOpen) emergencyStop('Servicetür offen');
      else if (!state.trayInserted) emergencyStop('Abtropfschale fehlt');
      else if (!state.tresterInserted) emergencyStop('Tresterbehälter fehlt');
    }
    if (job) {
      state.elapsed += dt;
      if (state.stage === 'coffee' || state.stage === 'rinse') coffeeStage(dt);
      else if (state.stage === 'milk') milkStage(dt);
      else if (state.stage === 'hotwater') hotWaterStage(dt);
    } else idle(dt);

    const rest = remainingPlan();
    const curStage = job ? state.stage : null;
    if (!didCB) {
      const wanted = state.powered && (settings.keepWarm || rest.includes('coffee') || rest.includes('rinse'));
      heatCoffee(dt, 0, wanted);
    }
    if (!didSB) {
      let target = 0;
      if (job && (rest.includes('milk') || curStage === 'milk')) target = STEAM_TARGET;
      else if (job && rest.includes('hotwater')) target = HOT_WATER_TARGET;
      steamHeat(dt, 0, target, target > 100);
    }
    if (!state.steamValveOpen && !state.drainValveOpen) state.steamPressure *= Math.exp(-dt / 4);
  }

  function publish() {
    const s = state;
    s.spoutHeight = Number.isFinite(s.spoutHeight) ? s.spoutHeight : 100;
    s.grindSetting = job && cs ? cs.grind : grindNow();
    s.tankMl = tank; s.beansG = beans; s.milkMl = milk; s.trayMl = trayWater;
    s.tankLevel = clamp(tank / TANK_CAPACITY, 0, 1);
    s.beanLevel = clamp(beans / BEAN_CAPACITY, 0, 1);
    s.milkLevel = clamp(milk / MILK_CAPACITY, 0, 1);
    s.trayLevel = clamp(trayWater / TRAY_CAPACITY, 0, 1);
    s.cupVolume = cupWater + cupMilk;
    s.milkFoam = cupAir;
    s.cupTemp = cupMass > 0 ? cupEnergy / cupMass : ROOM;
    const hot = Math.max(s.blockTemp, s.steamTemp);
    s.fanRpm = s.powered && hot > 48 ? Math.round(clamp((hot - 48) / (95 - 48), 0, 1) * 2400) : 0;

    s.sensors = {
      tankLow: tank < TANK_RESERVE, reed: tank >= TANK_RESERVE,
      beansEmpty: beans < num(settings.dose, 9, 1, 16),
      milkEmpty: milk < MILK_RESERVE,
      trayFull: trayWater >= TRAY_CAPACITY, trayInserted: s.trayInserted,
      tresterFull: s.tresterCount >= TRESTER_CAPACITY, tresterInserted: s.tresterInserted,
      doorOpen: s.doorOpen, groupInserted: s.groupInserted,
      groupHome: s.groupInserted && (s.crank < 0.01 || s.crank > 0.99),
      ntc: s.ntcTemp, steamNtc: s.steamTemp, pressure: s.pressure,
      flowmeter: s.flowmeterPulses, milkFlow: s.milkFlow > 0.05,
    };
    s.actuators = {
      heater: s.heaterDuty > 0.02, steamHeater: s.steamDuty > 0.02, pump: s.pumpOn,
      grinder: s.grinderRpm > 0, brewMotor: Boolean(s.actuators.brewMotor), doser: s.doserOpen,
      valve3: s.valve3Open, steamValve: s.steamValveOpen, milkValve: s.milkValveOpen, drainValve: s.drainValveOpen,
      fan: s.fanRpm > 0, cupWarmer: s.powered && Boolean(settings.cupWarmer),
    };
    const waterAccounted = tank + line + puckWater + trayWater + cupWater + ledger.trayEmptied +
      ledger.tresterWater + ledger.tresterEmptied + ledger.served + ledger.vented + ledger.groupRemoved + ledger.spilled;
    const milkAccounted = milk + cupMilk + ledger.milkServed;
    s.balance = {
      waterIn: ledger.waterIn, waterAccounted, waterError: ledger.waterIn - waterAccounted,
      milkIn: ledger.milkIn, milkAccounted, milkError: ledger.milkIn - milkAccounted,
      beansError: ledger.beansIn - beans - ledger.ground,
      line, puckWater, tray: trayWater, cupWater, cupMilk, cupAir,
      trayEmptied: ledger.trayEmptied, tresterWater: ledger.tresterWater + ledger.tresterEmptied,
      served: ledger.served, vented: ledger.vented, spilled: ledger.spilled, groupRemoved: ledger.groupRemoved,
    };
  }

  function step(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const STEP = 0.01;
    remainder += Math.min(dt, 3600);
    // Auslaufhöhe fährt stetig zum Sollwert (Zahnstange 810)
    const targetSpout = num(settings.spoutHeight, 100, 70, 140);
    let n = Math.floor((remainder + 1e-9) / STEP);
    remainder = Math.max(0, remainder - n * STEP);
    while (n-- > 0) {
      integrate(STEP);
      const d = targetSpout - state.spoutHeight;
      state.spoutHeight += clamp(d, -60 * STEP, 60 * STEP);
    }
    publish();
  }

  function setPower(on) {
    const v = Boolean(on);
    if (!v && job) emergencyStop('Ausgeschaltet');
    state.powered = v;
    if (!v) { quietOutputs(); state.heaterDuty = 0; state.steamDuty = 0; enter('Ausgeschaltet'); }
    else if (state.phase === 'Ausgeschaltet') { lastFault = null; enter('Aufheizen'); }
    publish();
  }

  function clearIfFault(msg) {
    if (!job && state.phase === 'Fehler' && state.message === msg) { lastFault = null; enter('Bereit'); }
  }

  const maintenance = {
    refillTank() { ledger.waterIn += TANK_CAPACITY - tank; tank = TANK_CAPACITY; clearIfFault('Wasser nachfüllen'); publish(); },
    refillBeans() { ledger.beansIn += BEAN_CAPACITY - beans; beans = BEAN_CAPACITY; clearIfFault('Bohnen nachfüllen'); publish(); },
    refillMilk() { ledger.milkIn += MILK_CAPACITY - milk; milk = MILK_CAPACITY; clearIfFault('Milch nachfüllen'); publish(); },
    emptyTray() { ledger.trayEmptied += trayWater; trayWater = 0; clearIfFault('Schale leeren'); publish(); },
    emptyTrester() { ledger.tresterEmptied += ledger.tresterWater; ledger.tresterWater = 0; state.tresterCount = 0; clearIfFault('Trester leeren'); publish(); },
    setDoor(open) {
      state.doorOpen = Boolean(open);
      if (state.doorOpen) emergencyStop('Servicetür offen'); else clearIfFault('Servicetür offen');
      publish();
    },
    setTray(inserted) {
      state.trayInserted = Boolean(inserted);
      if (!state.trayInserted) emergencyStop('Abtropfschale fehlt'); else clearIfFault('Abtropfschale fehlt');
      publish();
    },
    /** Tresterbehälter 814 (eigener Einschub) gezogen/eingesetzt: gezogen = Not-Halt wie Schale, Quittierung beim Einsetzen */
    setTrester(inserted) {
      state.tresterInserted = Boolean(inserted);
      if (!state.tresterInserted) emergencyStop('Tresterbehälter fehlt'); else clearIfFault('Tresterbehälter fehlt');
      publish();
    },
    setGroup(inserted) {
      const v = Boolean(inserted);
      if (!v) {
        emergencyStop('Brühgruppe fehlt');
        // Puck wird mit der Gruppe entnommen; Gruppe kommt in Grundstellung zurück
        ledger.groupRemoved += puckWater + line; puckWater = 0; line = 0;
        state.puck = 0; state.puckWet = 0; state.crank = 0; state.puckCompression = 0; pendingEject = false;
      }
      state.groupInserted = v;
      if (v) clearIfFault('Brühgruppe fehlt');
      publish();
    },
    setSpoutHeight(mm) { settings.spoutHeight = num(mm, 100, 70, 140); },
    serveCup() { if (!job) { serveCup(); publish(); } },
  };

  reset();
  return { state, settings, start, stop, step, reset, setPower, maintenance, recipes: RECIPES };
}

export default createSimulation;
