const ROOM_TEMPERATURE = 22;
const WATER_HEAT_CAPACITY = 4.184; // J/(g*K), Dichte ~1 g/ml
const THERMOBLOCK_CAPACITY = 240; // J/K, Al-Druckguss-Thermoblock inkl. Edelstahlrohr
const HEATER_POWER = 1350; // W, Nennleistung Heizwendel
const HEAT_LOSS = 1.6; // W/K, konvektiver Verlust an Umgebung
const NTC_TIME_CONSTANT = 1.6; // s, thermische Zeitkonstante des NTC-Fühlers
const COOLING_RINSE_FLOW = 2.6; // ml/s, Spülweg über 3-Wege-Ventil in Auffangschale

// Ulka EX5/EP5 Vibrationspumpe (nichtlineare Kennlinie) & Expansionsventil (OPV)
const PUMP_OPEN_FLOW = 10.8; // ml/s bei 0 bar
const PUMP_MAX_PRESSURE = 15.0; // bar bei Q = 0 ml/s
const PUMP_CURVE_EXPONENT = 1.35;
const OPV_CRACK_PRESSURE = 8.85; // bar, Öffnungsdruck des Expansionsventils
const OPV_CONDUCTANCE = 4.8; // ml/(s*bar), Federkennlinie über Öffnungsdruck

const COMPLIANCE = 0.28; // ml/bar, elastische Druckschläuche + Brühkammer
const RELIEF_CONDUCTANCE = 2.1; // ml/(s*bar), Entlastung über 3-Wege-Magnetventil
const SOLUBLE_FRACTION = 0.295; // max. löslicher Anteil im Röstkaffee
const FLOWMETER_PULSES_PER_ML = 2.05; // Hall-Sensor (~2050 Impulse/Liter)
const INTEGRATION_STEP = 0.01; // s
const TANK_CAPACITY = 1250; // ml
const BEAN_CAPACITY = 180; // g
const TANK_RESERVE = 100; // ml, Reed-Kontakt schaltet bei Schwimmer-Tiefstand
const TRAY_CAPACITY = 800; // ml, Schale-voll-Schwimmer
const TRESTER_CAPACITY = 8; // Pucks
const EJECT_DURATION = 1.1; // s, Abstreifer-Hub

// Sekundärer Dampf-Thermoblock (Dampf & Heißwasser über die Lanze)
const STEAM_BLOCK_CAPACITY = 180; // J/K
const STEAM_HEATER_POWER = 1000; // W
const STEAM_HEAT_LOSS = 1.4; // W/K
const STEAM_TARGET = 128; // °C, Dampfbetrieb
const HOT_WATER_TARGET = 96; // °C, Heißwasserbetrieb
const LATENT_HEAT = 2257; // J/g, Verdampfungsenthalpie
const STEAM_PUMP_FLOW = 0.42; // ml/s, gepulste Pumpe im Dampfbetrieb
const HOT_WATER_FLOW = 3.6; // ml/s über Drossel im Heißwasserventil
const HOT_WATER_PORTION = 200; // ml
const STEAM_MAX_TIME = 45; // s Sicherheitsabschaltung
const RINSE_FLOW = 3.2; // ml/s
const RINSE_VOLUME = 40; // ml
const CUP_WARMER_POWER = 18; // W, Heizfolie

const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));

function boundedSetting(value, fallback, minimum, maximum) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? clamp(numeric, minimum, maximum) : fallback;
}

// Vogel-Gleichung für dynamische Viskosität von Wasser in mPa*s
function waterViscosity(tempC) {
  const t = clamp(tempC, 5, 110);
  return 0.02414 * Math.pow(10, 247.8 / (t + 133.15));
}

const VISCOSITY_93C = waterViscosity(93);

export function createSimulation() {
  // Mahlgrad 1 ist fein, Mahlgrad 9 grob. Änderungen gelten beim nächsten Start.
  const settings = { grind: 5, dose: 9, temp: 93, target: 40, powder: false };
  const initialState = () => ({
    mode: 'brew',
    powered: true,
    doorOpen: false,
    steamTemperature: ROOM_TEMPERATURE,
    steamDuty: 0,
    steamPowerW: 0,
    steamValveOpen: false,
    hotValveOpen: false,
    hotWater: 0,
    steamWater: 0,
    rinseWater: 0,
    spoutFlow: 0,
    trayWater: 0,
    trayCapacity: TRAY_CAPACITY,
    tresterCount: 0,
    tresterCapacity: TRESTER_CAPACITY,
    displayTemperature: ROOM_TEMPERATURE,
    sensors: {
      tankLow: false,
      trayFull: false,
      trayInserted: true,
      tresterFull: false,
      tresterInserted: true,
      doorOpen: false,
      beansEmpty: false,
      leak: false,
    },
    phase: 'Bereit',
    phaseElapsed: 0,
    active: false,
    pressure: 0,
    pumpPressure: 0,
    flow: 0,
    pumpFlow: 0,
    opvFlow: 0,
    flowmeterPulses: 0,
    solenoidOpen: false,
    temperature: ROOM_TEMPERATURE,
    blockTemperature: ROOM_TEMPERATURE,
    ntcTemperature: ROOM_TEMPERATURE,
    puckTemperature: ROOM_TEMPERATURE,
    inletTemperature: ROOM_TEMPERATURE,
    heaterDuty: 0,
    heaterPowerW: 0,
    compression: 0,
    pistonPosition: 0,
    grinderRpm: 0,
    fanRpm: 0,
    completedShots: 0,
    retainedWater: 0,
    lineWater: 0,
    wasteWater: 0,
    spentPuckWater: 0,
    servedWater: 0,
    dissolvedMass: 0,
    extractedMass: 0,
    volume: 0,
    elapsed: 0,
    brewElapsed: 0,
    extraction: 0,
    tds: 0,
    brewRatio: 0,
    tank: TANK_CAPACITY,
    beans: BEAN_CAPACITY,
    actuators: {
      heater: false,
      pump: false,
      grinder: false,
      brewMotor: false,
      solenoid: false,
      fan: false,
      steamHeater: false,
      steamValve: false,
      hotValve: false,
      cupWarmer: true,
    },
  });

  const state = initialState();
  let steamEnergy = 0;
  let steamIntegral = 0;
  let lastWaste = 0;

  // Aktorbild: alles aus, außer explizit gesetzt
  function act(on = {}) {
    state.actuators = {
      heater: state.heaterDuty > 0.05,
      pump: false,
      grinder: false,
      brewMotor: false,
      solenoid: false,
      fan: state.fanRpm > 0,
      steamHeater: state.steamDuty > 0.05,
      steamValve: state.steamValveOpen,
      hotValve: state.hotValveOpen,
      cupWarmer: state.powered,
      ...on,
    };
  }
  let recipe;
  let phaseTime = 0;
  let remainder = 0;
  let thermalEnergy = 0;
  let endPhase;
  let retainedSolute = 0;
  let pidIntegral = 0;
  let previousNtc = ROOM_TEMPERATURE;

  function enter(phase) {
    state.phase = phase;
    state.phaseElapsed = 0;
    phaseTime = 0;
  }

  function updateFan() {
    state.fanRpm = state.blockTemperature > 48
      ? Math.round(clamp((state.blockTemperature - 48) / (95 - 48), 0, 1) * 2400)
      : 0;
    state.actuators.fan = state.fanRpm > 0;
  }

  function finish(phase) {
    if (phase === 'Fertig') state.completedShots += 1;
    enter(phase);
    state.active = false;
    state.pressure = 0;
    state.pumpPressure = 0;
    state.flow = 0;
    state.pumpFlow = 0;
    state.opvFlow = 0;
    state.solenoidOpen = false;
    state.heaterDuty = 0;
    state.heaterPowerW = 0;
    state.grinderRpm = 0;
    state.steamDuty = 0;
    state.steamPowerW = 0;
    state.steamValveOpen = false;
    state.hotValveOpen = false;
    state.spoutFlow = 0;
    updateFan();
    act();
  }

  function reset() {
    Object.assign(state, initialState());
    steamEnergy = 0;
    steamIntegral = 0;
    lastWaste = 0;
    recipe = undefined;
    phaseTime = 0;
    remainder = 0;
    thermalEnergy = 0;
    retainedSolute = 0;
    pidIntegral = 0;
    previousNtc = ROOM_TEMPERATURE;
  }

  // Wärmeübertragungs-Effektivität im Edelstahl-Heizkanal in Abhängigkeit vom Durchfluss
  function heatTransferEffectiveness(waterFlow) {
    if (waterFlow <= 0) return 1;
    return -Math.expm1(-10.5 / (waterFlow + 0.6));
  }

  function targetBlockTemperature() {
    const nominalTransfer = heatTransferEffectiveness(2.0);
    const temp = recipe?.temp ?? boundedSetting(settings.temp, 93, 60, 100);
    return ROOM_TEMPERATURE + (temp - ROOM_TEMPERATURE) / nominalTransfer;
  }

  function updateSensors() {
    const s = state.sensors;
    s.tankLow = state.tank < TANK_RESERVE;
    s.trayFull = state.trayWater >= TRAY_CAPACITY;
    s.tresterFull = state.tresterCount >= TRESTER_CAPACITY;
    s.doorOpen = state.doorOpen;
    s.beansEmpty = state.beans < boundedSetting(settings.dose, 9, 1, 30);
  }

  // Gemeinsame Freigabeprüfung aller Sensoren vor jedem Bezug
  function interlock(mode) {
    updateSensors();
    const s = state.sensors;
    if (!state.powered) return 'Ausgeschaltet';
    if (state.doorOpen) return 'Servicetür offen';
    if (s.trayFull) return 'Schale leeren';
    if (mode === 'brew' && s.tresterFull) return 'Trester leeren';
    if (s.tankLow) return 'Wasser nachfüllen';
    if (mode === 'brew' && !settings.powder && s.beansEmpty) return 'Bohnen nachfüllen';
    return '';
  }

  function startService(mode) {
    const blocked = interlock(mode);
    if (blocked) {
      finish(blocked);
      return false;
    }
    state.mode = mode;
    state.active = true;
    state.elapsed = 0;
    state.pressure = 0;
    state.flow = 0;
    state.spoutFlow = 0;
    if (mode === 'steam') {
      state.steamWater = 0;
      enter('Dampf aufheizen');
    } else if (mode === 'hotwater') {
      state.hotWater = 0;
      enter('Heißwasser aufheizen');
    } else if (mode === 'rinse') {
      state.rinseWater = 0;
      recipe = { grind: settings.grind, dose: settings.dose, temp: 90, target: settings.target, powder: false };
      pidIntegral = 0;
      previousNtc = state.ntcTemperature;
      enter('Spülheizung');
    }
    steamIntegral = 0;
    return true;
  }

  function start(mode = 'brew') {
    if (state.active) return false;
    if (mode !== 'brew') return startService(mode);

    recipe = {
      grind: Math.round(boundedSetting(settings.grind, 5, 1, 9)),
      dose: boundedSetting(settings.dose, 9, 1, 30),
      temp: boundedSetting(settings.temp, 93, 60, 100),
      target: boundedSetting(settings.target, 40, 1, 350),
      powder: Boolean(settings.powder),
    };

    const blocked = interlock('brew');
    if (blocked) {
      finish(blocked);
      return false;
    }
    state.mode = 'brew';

    state.servedWater += state.volume;
    state.spentPuckWater += state.retainedWater;
    state.retainedWater = 0;
    state.dissolvedMass = 0;
    state.extractedMass = 0;
    retainedSolute = 0;
    state.puckTemperature = ROOM_TEMPERATURE;
    state.compression = 0;
    state.pistonPosition = 0;
    state.grinderRpm = 0;
    state.volume = 0;
    state.elapsed = 0;
    state.brewElapsed = 0;
    state.extraction = 0;
    state.tds = 0;
    state.brewRatio = 0;
    state.flowmeterPulses = 0;
    state.pumpFlow = 0;
    state.opvFlow = 0;
    state.solenoidOpen = false;
    state.active = true;
    remainder = 0;
    pidIntegral = 0;
    previousNtc = state.ntcTemperature;

    enter(state.blockTemperature > targetBlockTemperature() + 0.35 ? 'Abkühlen' : 'Aufheizen');
    return true;
  }

  function heat(dt, waterFlow, allowHeating = true) {
    const targetBlock = targetBlockTemperature();
    // NTC-Fühler folgt Blocktemperatur mit thermischer Verzögerung tau_NTC
    state.ntcTemperature += (state.blockTemperature - state.ntcTemperature) *
      -Math.expm1(-dt / NTC_TIME_CONSTANT);
    const dNtcDt = (state.ntcTemperature - previousNtc) / dt;
    previousNtc = state.ntcTemperature;

    let duty = 0;
    if (allowHeating) {
      const error = targetBlock - state.ntcTemperature;
      const kp = 0.25;
      const ki = 0.025;
      const kd = 1.05;
      const feedForward = (targetBlock - ROOM_TEMPERATURE) *
        (HEAT_LOSS + waterFlow * WATER_HEAT_CAPACITY * heatTransferEffectiveness(waterFlow)) / HEATER_POWER;

      const rawDuty = feedForward + kp * error + ki * pidIntegral - kd * dNtcDt;
      duty = clamp(rawDuty, 0, 1);

      // Anti-Windup: Integral nur nachführen, wenn Regler nicht in gleicher Richtung sättigt
      const saturatedHigh = rawDuty >= 1 && error > 0;
      const saturatedLow = rawDuty <= 0 && error < 0;
      if (!saturatedHigh && !saturatedLow) {
        pidIntegral = clamp(pidIntegral + error * dt, -35, 35);
      }
    }

    state.heaterDuty = duty;
    state.heaterPowerW = duty * HEATER_POWER;

    const rise = thermalEnergy / THERMOBLOCK_CAPACITY;
    const transfer = heatTransferEffectiveness(waterFlow);
    const loss = rise * (HEAT_LOSS + waterFlow * WATER_HEAT_CAPACITY * transfer);
    thermalEnergy = Math.max(0, thermalEnergy + (state.heaterPowerW - loss) * dt);

    state.blockTemperature = ROOM_TEMPERATURE + thermalEnergy / THERMOBLOCK_CAPACITY;
    state.temperature = state.blockTemperature;
    state.inletTemperature = ROOM_TEMPERATURE + rise * transfer;
    updateFan();
  }

  function pumpCurveFlow(pressure, drive) {
    if (drive <= 0) return 0;
    const maxP = PUMP_MAX_PRESSURE * drive;
    if (pressure >= maxP) return 0;
    return PUMP_OPEN_FLOW * drive * (1 - Math.pow(pressure / maxP, PUMP_CURVE_EXPONENT));
  }

  function opvCurveFlow(pressure) {
    if (pressure <= OPV_CRACK_PRESSURE) return 0;
    return OPV_CONDUCTANCE * (pressure - OPV_CRACK_PRESSURE);
  }

  function coolWithRinse(dt) {
    // 3-Wege-Ventil öffnet Spülweg direkt in die Auffangschale (niedriger Gegendruck)
    state.solenoidOpen = true;
    const rinse = Math.min(state.tank, COOLING_RINSE_FLOW * dt);
    const rinseFlow = rinse / dt;
    state.tank -= rinse;
    state.wasteWater += rinse;
    state.pumpFlow = rinseFlow;
    state.opvFlow = 0;
    state.flow = 0;
    state.pressure = 0.35;
    state.pumpPressure = 0.35 + 0.08 * Math.sin(state.elapsed * Math.PI * 100);
    state.flowmeterPulses += rinse * FLOWMETER_PULSES_PER_ML;

    heat(dt, rinseFlow, false);
    act({ heater: false, pump: rinse > 0, solenoid: true });

    if (state.tank <= 0) {
      finish('Wasser nachfüllen');
    } else if (state.blockTemperature <= targetBlockTemperature() + 0.25) {
      state.solenoidOpen = false;
      state.pumpFlow = 0;
      state.pressure = 0;
      state.pumpPressure = 0;
      enter('Mahlen');
    }
  }

  function releaseTo(phase) {
    endPhase = phase;
    state.flow = 0;
    state.spoutFlow = 0;
    state.pumpFlow = 0;
    state.opvFlow = 0;
    state.solenoidOpen = true;
    enter('Nachlauf');
  }

  function depressurize(dt) {
    // 3-Wege-Magnetventil schaltet stromlos/entlastet Leitung in die Auffangschale
    state.solenoidOpen = true;
    const drained = state.lineWater * -Math.expm1(-RELIEF_CONDUCTANCE * dt / COMPLIANCE);
    state.lineWater -= drained;
    state.wasteWater += drained;
    state.pressure = state.lineWater / COMPLIANCE;
    state.pumpPressure = state.pressure;
    state.flow = 0;
    state.pumpFlow = 0;
    state.opvFlow = 0;
    heat(dt, 0, true);
    act({ solenoid: true });
    if (state.pressure < 0.04) {
      state.wasteWater += state.lineWater;
      state.lineWater = 0;
      state.pressure = 0;
      state.pumpPressure = 0;
      state.solenoidOpen = false;
      if (state.mode === 'brew' && ['Fertig', 'Abgebrochen', 'Wasser nachfüllen'].includes(endPhase)) enter('Auswurf');
      else finish(endPhase);
    }
  }

  // Abstreifer schiebt den Puck über die Rutsche in den Tresterbehälter
  function eject(dt) {
    heat(dt, 0, false);
    state.pistonPosition = Math.max(0, 1 - phaseTime / (EJECT_DURATION * 0.5));
    state.compression = 0;
    act({ brewMotor: true });
    if (phaseTime >= EJECT_DURATION) {
      state.tresterCount += 1;
      state.spentPuckWater += state.retainedWater;
      state.pistonPosition = 0;
      finish(endPhase);
    }
  }

  // Sekundärer Dampf-Thermoblock: PI-Regelung + Klixon-Abschaltung bei 145 °C
  function steamHeat(dt, waterFlow, target, evaporate) {
    const temperature = ROOM_TEMPERATURE + steamEnergy / STEAM_BLOCK_CAPACITY;
    let duty = 0;
    if (target > 0 && temperature < 145) {
      const error = target - temperature;
      steamIntegral = clamp(steamIntegral + error * dt, -40, 40);
      duty = clamp(0.06 * error + 0.01 * steamIntegral + (STEAM_HEAT_LOSS * (target - ROOM_TEMPERATURE)) / STEAM_HEATER_POWER, 0, 1);
    }
    const perGram = evaporate
      ? WATER_HEAT_CAPACITY * (100 - ROOM_TEMPERATURE) + LATENT_HEAT
      : WATER_HEAT_CAPACITY * Math.max(0, temperature - 4 - ROOM_TEMPERATURE);
    const absorbed = waterFlow * perGram * (evaporate ? clamp((temperature - 100) / 15, 0, 1) : 1);
    state.steamDuty = duty;
    state.steamPowerW = duty * STEAM_HEATER_POWER;
    const loss = STEAM_HEAT_LOSS * (temperature - ROOM_TEMPERATURE);
    steamEnergy = Math.max(0, steamEnergy + (state.steamPowerW - loss - absorbed) * dt);
    state.steamTemperature = ROOM_TEMPERATURE + steamEnergy / STEAM_BLOCK_CAPACITY;
    return absorbed;
  }

  function steamCycle(dt) {
    heat(dt, 0, false);
    if (state.phase === 'Dampf aufheizen') {
      steamHeat(dt, 0, STEAM_TARGET, true);
      act({ heater: false });
      if (state.steamTemperature >= STEAM_TARGET - 6) enter('Dampf');
      return;
    }
    // Gepulste Pumpe dosiert Wasser in den heißen Block, das sofort verdampft
    state.steamValveOpen = true;
    const pulse = Math.sin(state.elapsed * Math.PI * 2 * 1.6) > 0.2 ? 1 : 0;
    const water = Math.min(state.tank, STEAM_PUMP_FLOW * 2.2 * pulse * dt);
    state.tank -= water;
    state.steamWater += water;
    state.pumpFlow = water / dt;
    state.flowmeterPulses += water * FLOWMETER_PULSES_PER_ML;
    steamHeat(dt, water / dt, STEAM_TARGET, true);
    const saturation = clamp((state.steamTemperature - 100) / 28, 0, 1);
    state.pressure = 0.4 + 1.4 * saturation;
    state.pumpPressure = state.pressure + 0.1 * pulse;
    act({ heater: false, pump: pulse > 0 });
    if (phaseTime >= STEAM_MAX_TIME || state.tank <= 0) finish('Bereit');
  }

  function hotWaterCycle(dt) {
    heat(dt, 0, false);
    if (state.phase === 'Heißwasser aufheizen') {
      steamHeat(dt, 0, HOT_WATER_TARGET + 12, false);
      act({ heater: false });
      if (state.steamTemperature >= HOT_WATER_TARGET + 4) enter('Heißwasser');
      return;
    }
    state.hotValveOpen = true;
    const water = Math.min(state.tank, HOT_WATER_FLOW * dt, HOT_WATER_PORTION - state.hotWater);
    state.tank -= water;
    state.hotWater += water;
    state.pumpFlow = water / dt;
    state.flowmeterPulses += water * FLOWMETER_PULSES_PER_ML;
    steamHeat(dt, water / dt, HOT_WATER_TARGET + 12, false);
    state.pressure = 0.9;
    state.pumpPressure = 0.9 + 0.06 * Math.sin(state.elapsed * Math.PI * 100);
    act({ heater: false, pump: water > 0 });
    if (state.hotWater >= HOT_WATER_PORTION - 0.01 || state.tank <= 0) finish('Bereit');
  }

  // Spülen: heißes Wasser durch Brühgruppe & Auslauf in die Schale
  function rinseCycle(dt) {
    if (state.phase === 'Spülheizung') {
      heat(dt, 0, true);
      act();
      if (state.ntcTemperature >= recipe.temp - 1) enter('Spülen');
      return;
    }
    const water = Math.min(state.tank, RINSE_FLOW * dt, RINSE_VOLUME - state.rinseWater);
    state.tank -= water;
    state.rinseWater += water;
    state.wasteWater += water;
    state.pumpFlow = water / dt;
    state.spoutFlow = water / dt;
    state.flowmeterPulses += water * FLOWMETER_PULSES_PER_ML;
    state.pressure = 1.1;
    state.pumpPressure = 1.1 + 0.08 * Math.sin(state.elapsed * Math.PI * 100);
    heat(dt, state.pumpFlow, true);
    act({ pump: water > 0 });
    if (state.rinseWater >= RINSE_VOLUME - 0.01 || state.tank <= 0) {
      state.spoutFlow = 0;
      state.lineWater = state.pressure * COMPLIANCE;
      releaseTo('Gespült');
    }
  }

  // Laufenden Bezug über die Fronttaste beenden
  function stop() {
    if (!state.active) return false;
    if (state.mode === 'brew') {
      if (['Vorbrühen', 'Extraktion'].includes(state.phase)) releaseTo('Abgebrochen');
      else if (!['Nachlauf', 'Auswurf'].includes(state.phase)) finish('Abgebrochen');
    } else if (state.mode === 'rinse' && state.phase === 'Spülen') {
      state.spoutFlow = 0;
      releaseTo('Gespült');
    } else {
      finish('Bereit');
    }
    return true;
  }

  function setPower(on) {
    if (!on && state.active) finish('Ausgeschaltet');
    state.powered = Boolean(on);
    if (!state.powered) enter('Ausgeschaltet');
    else if (state.phase === 'Ausgeschaltet') enter('Bereit');
    act();
  }

  // Wartung: Vorräte auffüllen, Behälter leeren, Servicetür
  const maintenance = {
    refillTank() { state.tank = TANK_CAPACITY; clearFault('Wasser nachfüllen'); },
    refillBeans() { state.beans = BEAN_CAPACITY; clearFault('Bohnen nachfüllen'); },
    emptyTray() { state.trayWater = 0; clearFault('Schale leeren'); },
    emptyTrester() { state.tresterCount = 0; clearFault('Trester leeren'); },
    setDoor(open) {
      state.doorOpen = Boolean(open);
      if (open && state.active) finish('Servicetür offen');
      else if (!open) clearFault('Servicetür offen');
    },
  };
  function clearFault(phase) {
    updateSensors();
    if (!state.active && state.phase === phase) enter('Bereit');
  }

  function dissolve(dt, throughPuck, mixedWater, inCup, lostAtValve) {
    const heatCapacity = recipe.dose * 1.45 + 12 + state.retainedWater * WATER_HEAT_CAPACITY;
    const hotWaterMix = throughPuck * WATER_HEAT_CAPACITY / heatCapacity;
    const roomLoss = 0.16 * dt / heatCapacity;
    const equilibriumTemperature = (
      hotWaterMix * state.inletTemperature + roomLoss * ROOM_TEMPERATURE
    ) / (hotWaterMix + roomLoss);
    state.puckTemperature += (equilibriumTemperature - state.puckTemperature) *
      -Math.expm1(-hotWaterMix - roomLoss);

    if (mixedWater <= 0) return;

    const temperatureFactor = Math.exp((state.puckTemperature - 93) / 22);
    const surfaceFactor = 1.12 ** (5 - recipe.grind);
    const flowRate = Math.max(0.25, throughPuck / dt);
    const contactFactor = Math.pow(2.0 / flowRate, 0.25);
    const rate = 0.76 * temperatureFactor * surfaceFactor * contactFactor;

    const undissolved = Math.max(0, recipe.dose * SOLUBLE_FRACTION - state.dissolvedMass);
    const dissolved = undissolved * -Math.expm1(-rate * throughPuck / recipe.dose);
    state.dissolvedMass += dissolved;

    const mixedMass = dissolved + retainedSolute;
    state.extractedMass += mixedMass * (inCup / mixedWater);
    retainedSolute = mixedMass * Math.max(0, mixedWater - inCup - lostAtValve) / mixedWater;

    state.extraction = 100 * state.extractedMass / recipe.dose;
    state.tds = state.volume > 0.05
      ? 100 * state.extractedMass / (state.volume + state.extractedMass)
      : 0;
    state.brewRatio = state.volume / recipe.dose;
  }

  function brew(dt) {
    state.brewElapsed += dt;
    state.solenoidOpen = false;
    const preinfusing = state.phase === 'Vorbrühen';
    const pumpDrive = preinfusing ? 0.38 : 1.0;

    // Realistische Wasserbindung (~1.95 ml Wasser pro Gramm trockenen Kaffees)
    const wettingCapacity = 1.95 * recipe.dose;
    const wetting = clamp(state.retainedWater / wettingCapacity, 0, 1);
    const targetCompression = 0.50 + 0.44 * wetting * (state.pressure / OPV_CRACK_PRESSURE);
    state.compression += (targetCompression - state.compression) * -Math.expm1(-dt / 0.85);

    // Darcy / Kozeny-Carman Strömungswiderstand inkl. temperaturabhängiger Viskosität & Erosion
    const viscosityFactor = waterViscosity(state.puckTemperature) / VISCOSITY_93C;
    const erosionFactor = 1 - 0.14 * clamp(state.dissolvedMass / (recipe.dose * SOLUBLE_FRACTION), 0, 1);
    const grindFactor = Math.pow(1.39, 5 - recipe.grind);
    const resistance = Math.max(
      0.35,
      3.85 * grindFactor * (recipe.dose / 9) *
      (0.58 + 0.42 * wetting) *
      (0.64 + 0.52 * state.compression) *
      viscosityFactor *
      erosionFactor
    );
    const puckConductance = 1 / resistance;

    // Implizite Bisektion für exakte Druck-Fluss-Bilanz:
    // COMPLIANCE * P = lineWater + min(tank, dt*pump(P)) - dt*(opv(P) + puckConductance*P)
    let low = 0;
    let high = PUMP_MAX_PRESSURE + 0.5;
    for (let i = 0; i < 16; i += 1) {
      const mid = 0.5 * (low + high);
      const qIn = Math.min(state.tank, dt * pumpCurveFlow(mid, pumpDrive));
      const qOut = dt * (opvCurveFlow(mid) + puckConductance * mid);
      const residual = COMPLIANCE * mid - (state.lineWater + qIn - qOut);
      if (residual > 0) high = mid;
      else low = mid;
    }
    const solvedPressure = 0.5 * (low + high);

    const incoming = Math.min(state.tank, dt * pumpCurveFlow(solvedPressure, pumpDrive));
    const opvOut = dt * opvCurveFlow(solvedPressure);
    const throughPuck = dt * puckConductance * solvedPressure;

    // Exakte Massenerhaltung im Leitungsvolumen
    state.lineWater = Math.max(0, state.lineWater + incoming - opvOut - throughPuck);
    state.pressure = state.lineWater / COMPLIANCE;
    state.pumpPressure = state.pressure +
      0.20 * pumpDrive * (0.3 + 0.7 * (state.pressure / 12)) * Math.sin(state.elapsed * Math.PI * 100);

    state.tank -= incoming;
    state.wasteWater += opvOut;
    state.pumpFlow = incoming / dt;
    state.opvFlow = opvOut / dt;
    state.flowmeterPulses += incoming * FLOWMETER_PULSES_PER_ML;

    const mixedWater = state.retainedWater + throughPuck;
    state.retainedWater = Math.min(mixedWater, wettingCapacity);
    const outgoing = mixedWater - state.retainedWater;
    const remainingCupVolume = recipe.target - state.volume;
    const inCup = Math.min(outgoing, remainingCupVolume);
    const lostAtValve = outgoing - inCup;

    state.wasteWater += lostAtValve;
    state.volume = outgoing >= remainingCupVolume ? recipe.target : state.volume + inCup;
    state.flow = inCup / dt;
    state.spoutFlow = state.flow;

    heat(dt, state.pumpFlow, true);
    dissolve(dt, throughPuck, mixedWater, inCup, lostAtValve);

    act({ pump: state.pumpFlow > 0.02 });

    if (state.volume >= recipe.target) {
      releaseTo('Fertig');
    } else if (state.tank <= 0) {
      releaseTo('Wasser nachfüllen');
    } else if (preinfusing && phaseTime >= 2.4) {
      enter('Extraktion');
    }
  }

  function integrate(dt) {
    phaseTime += dt;
    state.phaseElapsed = phaseTime;
    const servicing = state.active && ['steam', 'hotwater'].includes(state.mode);
    if (!servicing) {
      // Dampfblock kühlt passiv ab, solange er nicht angefordert ist
      steamEnergy *= Math.exp(-STEAM_HEAT_LOSS * dt / STEAM_BLOCK_CAPACITY);
      state.steamTemperature = ROOM_TEMPERATURE + steamEnergy / STEAM_BLOCK_CAPACITY;
      state.steamDuty = 0;
      state.steamPowerW = 0;
    }
    if (!state.active) {
      // Ohne aktiven Bezug kühlt der Thermoblock gegen Raumtemperatur ab.
      thermalEnergy *= Math.exp(-HEAT_LOSS * dt / THERMOBLOCK_CAPACITY);
      state.blockTemperature = ROOM_TEMPERATURE + thermalEnergy / THERMOBLOCK_CAPACITY;
      state.temperature = state.blockTemperature;
      state.ntcTemperature += (state.blockTemperature - state.ntcTemperature) *
        -Math.expm1(-dt / NTC_TIME_CONSTANT);
      state.puckTemperature = ROOM_TEMPERATURE +
        (state.puckTemperature - ROOM_TEMPERATURE) * Math.exp(-dt / 25);
      state.heaterDuty = 0;
      state.heaterPowerW = 0;
      state.grinderRpm = 0;
      updateFan();
      act();
      return;
    }

    state.elapsed += dt;
    if (state.mode === 'steam') {
      steamCycle(dt);
      return;
    }
    if (state.mode === 'hotwater') {
      hotWaterCycle(dt);
      return;
    }
    if (state.phase === 'Nachlauf') {
      depressurize(dt);
      return;
    }
    if (state.mode === 'rinse') {
      rinseCycle(dt);
      return;
    }
    if (state.phase === 'Auswurf') {
      eject(dt);
      return;
    }
    if (state.phase === 'Abkühlen') {
      coolWithRinse(dt);
      return;
    }
    if (state.phase === 'Nachlauf') {
      depressurize(dt);
      return;
    }
    if (state.phase === 'Vorbrühen' || state.phase === 'Extraktion') {
      brew(dt);
      return;
    }

    heat(dt, 0, true);
    if (state.phase === 'Aufheizen') {
      act();
      if (state.ntcTemperature >= recipe.temp - 0.5 && state.blockTemperature >= targetBlockTemperature() - 0.8) {
        // Pulvermodus: Mahlwerk bleibt aus, Kaffeemehl liegt bereits in der Kammer
        enter(recipe.powder ? 'Pressen' : 'Mahlen');
      }
    } else if (state.phase === 'Mahlen') {
      const grindDuration = recipe.dose / 4.5;
      const ramp = clamp(phaseTime / 0.18, 0, 1) * clamp((grindDuration - phaseTime) / 0.12 + 0.25, 0, 1);
      state.grinderRpm = Math.round(1350 * ramp);
      act({ grinder: true });
      if (phaseTime >= grindDuration) {
        state.beans -= recipe.dose;
        state.grinderRpm = 0;
        enter('Pressen');
      }
    } else if (state.phase === 'Pressen') {
      const progress = Math.min(1, phaseTime / 0.85);
      state.pistonPosition = progress;
      state.compression = 0.50 * progress;
      act({ brewMotor: true });
      if (phaseTime >= 0.85) enter('Vorbrühen');
    }
  }

  function step(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;

    remainder += dt;
    const subdivisions = Math.floor((remainder + 1e-12) / INTEGRATION_STEP);
    remainder = Math.max(0, remainder - subdivisions * INTEGRATION_STEP);
    for (let index = 0; index < subdivisions; index += 1) {
      integrate(INTEGRATION_STEP);
      if (!state.active) {
        const remaining = (subdivisions - index - 1) * INTEGRATION_STEP;
        if (remaining > 0) integrate(remaining);
        break;
      }
    }

    // Abwasser (OPV, 3-Wege-Entlastung, Spülwasser) landet in der Abtropfschale
    const waste = state.wasteWater - lastWaste;
    if (waste > 0) state.trayWater = Math.min(TRAY_CAPACITY * 1.05, state.trayWater + waste);
    lastWaste = state.wasteWater;
    if (state.mode !== 'brew' || !state.active) state.flow = state.mode === 'brew' ? state.flow : 0;
    state.displayTemperature = ['steam', 'hotwater'].includes(state.mode) && state.active
      ? state.steamTemperature
      : state.blockTemperature;
    updateSensors();
  }

  function setPowder(on) {
    if (!state.active) settings.powder = Boolean(on);
    return settings.powder;
  }

  return { state, start, stop, step, reset, settings, setPower, setPowder, maintenance };
}
