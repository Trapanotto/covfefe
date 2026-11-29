import { createSimulation } from './physics.mjs';
import { initPlot } from './plot.mjs';
import { createAudio } from './audio.mjs';
import { initScene } from './scene.mjs';
import { BOM } from './bom.mjs';

const el = (id) => document.getElementById(id);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const format = (value, digits = 0) =>
  (Number.isFinite(value) ? value : 0).toLocaleString('de-CH', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

const sim = createSimulation();
const plot = initPlot(el('plot'));

let scene;
try {
  scene = initScene(el('scene'));
} catch (error) {
  console.error('3D-Ansicht konnte nicht starten', error);
  el('scene').textContent = '3D-Ansicht nicht verfügbar. Steuerung und Messwerte sind aktiv.';
  const noop = () => {};
  scene = { update: noop, resetView: noop, focusPart: noop, setCutaway: noop, setTransparency: noop, onAction: noop };
}

const specs = [
  ['grind', 'Mahlgrad', 1, 9, '', '1 · fein', '9 · grob'],
  ['dose', 'Kaffeedosis', 6, 16, ' g', '6 g', '16 g'],
  ['temp', 'Brühtemperatur', 85, 98, ' °C', '85 °C', '98 °C'],
  ['target', 'Zielmenge', 20, 120, ' ml', '20 ml', '120 ml'],
];

for (const [key, label, min, max, unit, left, right] of specs) {
  const box = document.createElement('div');
  box.className = 'param';
  box.innerHTML =
    `<div class="paramhead"><label for="${key}">${label}</label><output for="${key}"></output></div>` +
    `<input type="range" id="${key}" min="${min}" max="${max}">` +
    `<div class="bounds"><span>${left}</span><span>${right}</span></div>`;
  el('params').append(box);
  const input = el(key);
  input.value = sim.settings[key];
  function change() {
    sim.settings[key] = Number(input.value);
    box.querySelector('output').value = input.value + unit;
    input.style.setProperty('--fill', `${((input.value - min) / (max - min)) * 100}%`);
    if (key === 'grind' || key === 'target') refresh();
  }
  input.addEventListener('input', change);
  box.querySelector('output').value = input.value + unit;
  input.style.setProperty('--fill', `${((input.value - min) / (max - min)) * 100}%`);
}

const readings = [
  ['pressure', 'Brühdruck', 'bar', 1, 'M3 16a9 9 0 1118 0v2H3z M12 15l4-5'],
  ['blockTemperature', 'Thermoblock', '°C', 1, 'M10 13.5V5a2 2 0 014 0v8.5a4.5 4.5 0 11-4 0z M12 10v7'],
  ['flow', 'Durchfluss', 'ml/s', 1, 'M12 2s-6.5 8-6.5 12a6.5 6.5 0 0013 0C18.5 10 12 2 12 2z'],
  ['volume', 'Tassenfüllung', 'ml', 1, 'M3 7h13v7a5 5 0 01-5 5H8a5 5 0 01-5-5z M16 8h2a3 3 0 010 6h-2 M2 21h17'],
];

for (const [key, label, unit, , path] of readings) {
  el('metrics').insertAdjacentHTML(
    'beforeend',
    `<article class="metric" data-key="${key}">` +
      `<div class="cap"><span class="cap-title"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="${path}"/></svg>${label}</span><span class="sub" id="sub-${key}"></span></div>` +
      `<div class="reading"><span id="m-${key}">0</span><small>${unit}</small></div>` +
      `<div class="bar-track"><div class="bar-fill" id="bar-${key}"></div></div>` +
    `</article>`
  );
}

const protocol = [
  ['brewElapsed', 'Brühzeit (ab Vorbrühen)', ' s', 1],
  ['elapsed', 'Zykluszeit gesamt', ' s', 1],
  ['extraction', 'Extraktionsausbeute (EY)', ' %', 1],
  ['tds', 'Konzentration (TDS)', ' %', 1],
  ['brewRatio', 'Brühverhältnis', '', 1],
  ['heaterPowerW', 'Heizleistung (PID)', ' W', 0],
  ['ntcTemperature', 'NTC-Sensor', ' °C', 1],
  ['inletTemperature', 'Blockausgang (Wasser)', ' °C', 1],
  ['puckTemperature', 'Kaffeebetttemperatur', ' °C', 1],
  ['pumpFlow', 'Pumpenstrom (Flowmeter)', ' ml/s', 1],
  ['opvFlow', 'OPV-Bypassstrom', ' ml/s', 1],
  ['fanRpm', 'Gehäuselüfter', ' RPM', 0],
  ['retainedWater', 'Wasser im Puck', ' ml', 1],
  ['wasteWater', 'OPV & Schale (Abwasser)', ' ml', 1],
  ['tank', 'Wassertank', ' ml', 0],
  ['beans', 'Bohnenvorrat', ' g', 0],
  ['steamTemperature', 'Dampf-Thermoblock', ' °C', 1],
  ['steamPowerW', 'Dampfheizung', ' W', 0],
  ['hotWater', 'Heißwasser (letzte Portion)', ' ml', 0],
  ['steamWater', 'Dampf (verdampftes Wasser)', ' ml', 1],
  ['trayWater', 'Abtropfschale', ' ml', 0],
  ['tresterCount', 'Pucks im Tresterbehälter', '', 0],
  ['completedShots', 'Bezüge gesamt', '', 0],
];

for (const [key, label] of protocol) {
  el('protocol').insertAdjacentHTML('beforeend', `<div><dt>${label}</dt><dd id="p-${key}"></dd></div>`);
}

const phases = {
  Aufheizen: 'Der PID-Regler heizt den Thermoblock über den TRIAC auf Zieltemperatur.',
  Mahlen: 'Das Mahlwerk portioniert die Bohnen. Der Mahlgrad bestimmt die Partikelgröße.',
  Pressen: 'Der Spindelantrieb verdichtet das Mahlgut zu einem durchströmbaren Kaffeebett.',
  Vorbrühen: 'Gepulste Vorbenetzung: Das Kaffeebett quillt auf und bindet Wasser.',
  Extraktion: 'Die Ulka-Pumpe treibt Wasser durch den Puck; bei >8,9 bar öffnet das OPV.',
  Nachlauf: 'Die Pumpe stoppt. Das 3-Wege-Magnetventil entlastet die Leitung in die Schale.',
  Auswurf: 'Der Kolben fährt hoch, die Stirnradstufe schwenkt den Abstreifer und schiebt den Puck in den Tresterbehälter.',
};

const serviceHints = {
  'Dampf aufheizen': 'Der Dampf-Thermoblock heizt auf ~128 °C. Danach öffnet das Dampf-Magnetventil zur Lanze.',
  Dampf: 'Die Pumpe dosiert gepulst Wasser in den heißen Block; der Dampf strömt über Ventilblock und Cappuccinatore aus.',
  'Heißwasser aufheizen': 'Der Dampf-Thermoblock wird auf Heißwasser-Temperatur gebracht.',
  Heißwasser: 'Das Heißwasser-Magnetventil ist offen; über die Drossel fließen ~3,6 ml/s aus der Lanze.',
  Spülheizung: 'Der Kaffee-Thermoblock heizt für den Spülvorgang auf 90 °C.',
  Spülen: 'Heißes Wasser spült Brühgruppe, Crema-Ventil und Auslauf in die Abtropfschale.',
  Gespült: 'Spülvorgang abgeschlossen. Das Spülwasser liegt in der Abtropfschale.',
  Abgebrochen: 'Bezug über die Fronttaste abgebrochen. Die Leitung wurde entlastet.',
  Ausgeschaltet: 'Maschine aus. Taste ⏻ (oder EIN/AUS am Bedienfeld) schaltet sie wieder ein.',
  'Servicetür offen': 'Der Türkontaktschalter meldet die Servicetür offen. Im Tab Wartung schließen.',
  'Schale leeren': 'Der Schale-voll-Schwimmer hat ausgelöst. Im Tab Wartung die Abtropfschale leeren.',
  'Trester leeren': 'Der Tresterbehälter ist voll (8 Pucks). Im Tab Wartung leeren.',
  'Wasser nachfüllen': 'Der Reed-Kontakt meldet Schwimmer-Tiefstand im Tank. Im Tab Wartung auffüllen.',
  'Bohnen nachfüllen': 'Zu wenig Bohnen für die Dosis. Im Tab Wartung auffüllen oder den Pulvermodus nutzen.',
};

const partNotes = {
  hopper: 'Die Bohnen liegen über dem Mahlwerk. Mit jeder gemahlenen Dosis sinkt der Vorrat.',
  controller: '2-Zonen-Leistungs- & Steuerplatine (230 V AC / 5–24 V DC) mit Isolationsschlitzen, BTA16-TRIAC auf Kühlkörper, Schaltnetzteil, STM32 und 6 Live-Status-LEDs.',
  service: 'Rückseite mit Kaltgerätebuchse, Netzschalter, Lüftungsschlitzen und Wartungszugang.',
  grinder: 'Konisches Mahlwerk mit DC-Schneckengetriebemotor und drehbarem Mahlgrad-Einstellring (1–9).',
  heater: 'Gerippter Aluminium-Druckguss-Thermoblock (1350 W) mit interner Edelstahl-Heizspirale, NTC-Fühler, Thermosicherungen und Schutzleiter.',
  pump: 'Ulka-Vibrationspumpe auf Elastomerlagern mit transparenter Spulenhülse, Kupferwicklung, Entstördiode und oszillierendem Schwinganker.',
  flowmeter: 'Hall-Effekt-Turbinen-Durchflussmesser hinter dem Partikelfilter. Das Flügelrad dreht proportional zum Pumpenstrom.',
  valve: '3-Wege-Magnetventil und federbelastetes 9-bar-Expansionsventil (OPV) zur Druckbegrenzung und Restdruckentlastung.',
  hoses: 'Durchgängige Silikon-Ansaug-/Ablaufschläuche mit Oetiker-Schellen sowie PTFE-Hochdruckleitungen mit Push-In-Steckverbindern und animiertem Fluidfluss.',
  group: 'Brühkammer mit Gewindespindel-Antriebsmotor, Endschalter, doppelten roten Silikon-Kolbendichtungen und gelochtem Duschsieb.',
  trester: 'Entnehmbarer Kaffeesatzbehälter hinter der Brühgruppe mit Edelstahl-Auswurfrutsche und gestapelten verbrauchten Pucks.',
  steam: 'Sekundärer Dampf-Thermoblock im Rückraum mit Kühlrippen, Klixon-Sicherheitsthermostat und eigener PTFE-Druckleitung.',
  rear: 'Volltiefer Innenraum mit temperaturgesteuertem 80-mm-Axiallüfter, EMV-Netzfilter, Kondensat-Schalldämpferbox, Hitzeschutzblech und Aquastop-Leckagesensor.',
  cup: 'Unter dem Doppelauslauf füllt sich die vorgewärmte Keramiktasse mit Crema und aufsteigendem Dampf.',
  steamwand: 'Messing-Ventilblock mit zwei Magnetventilen (Dampf, Heißwasser), PTFE-Leitung zur Lanze, Kugelgelenk, Silikon-Isoliergriff und Cappuccinatore mit Lufteinlass.',
  sensors: 'Drucksensor am OPV-T-Stück, Reed-Kontakt am Tank, Schalen-Kontakte, Trester-Mikroschalter, Türkontakt, Hall-Sensor am Mahlmotor und unterer Brühgruppen-Endschalter, verkabelt über J7.',
  powder: 'Pulverschacht mit Klappdeckel und Trichter zur Brühkammer, Pulverklappe an der Mahlgutrutsche, Mahlgrad-Wählrad mit Drehgeber, Schrittmotor mit GT2-Zahnriemen auf den Einstellring sowie Tassenwärmer mit Heizfolie.',
  ui: 'Frontblende mit sechs beleuchteten Tasten und Drehgeber für die Zielmenge. Die Tasten sind anklickbar und steuern die Maschine.',
  tank: 'Wassertank mit Tragegriff, Wasserfilter-Patrone auf dem Bodenventil und Schwimmer mit Magnet im Führungsrohr; der Reed-Kontakt im Gehäuse meldet den Tiefstand.',
  drip: 'Abtropfschale mit Gitter; der rote Schwimmer steigt mit dem Abwasser und löst bei 800 ml „Schale leeren“ aus. Zwei vergoldete Kontakte erkennen die eingesetzte Schale.',
};

for (const phase of Object.keys(phases)) {
  const item = document.createElement('li');
  item.textContent = phase;
  el('stages').append(item);
}

const audio = createAudio();
let soundOn = false;
let soundRequested = true;
let audioAction = 0;

function soundLabel() {
  const label = soundOn ? 'Ton ausschalten' : 'Ton aktivieren';
  el('sound').setAttribute('aria-label', label);
  el('sound').setAttribute('aria-pressed', String(soundOn));
}

async function enableSound() {
  const action = ++audioAction;
  audio.setVolume(Number(el('volume').value) / 100);
  try {
    const enabled = await audio.enable();
    if (action === audioAction) soundOn = enabled;
  } catch {
    soundOn = false;
  }
  soundLabel();
  if (!soundOn && action === audioAction) el('sound').title = 'Audioausgabe im Browser nicht verfügbar';
}

el('sound').onclick = async () => {
  if (soundOn) {
    ++audioAction;
    soundRequested = false;
    soundOn = false;
    audio.mute();
    soundLabel();
  } else {
    soundRequested = true;
    await enableSound();
  }
};
el('volume').oninput = () => audio.setVolume(Number(el('volume').value) / 100);

let view = 'xray';
function setView(mode) {
  view = mode;
  scene.setCutaway(view === 'inner');
  scene.setTransparency(view === 'xray' ? Number(el('opacity').value) / 100 : 0);
  el('opacitybar').hidden = view !== 'xray';
  for (const id of ['outer', 'inner', 'xray']) {
    el(id).setAttribute('aria-pressed', String(view === id));
  }
}

el('opacity').oninput = () => {
  const value = Number(el('opacity').value);
  el('opacityval').value = `${value} %`;
  el('opacity').style.setProperty('--fill', `${value}%`);
  scene.setTransparency(value / 100);
};

const partPills = [...document.querySelectorAll('[data-part]')];
function inspect(part) {
  el('part').value = part;
  for (const pill of partPills) {
    pill.setAttribute('aria-pressed', String(pill.dataset.part === part));
  }
  el('viewkind').textContent = part ? 'BAUTEILANSICHT' : 'MASCHINENANSICHT';
  if (part) {
    const opt = el('part').selectedOptions[0];
    el('viewtitle').textContent = opt ? opt.textContent : part;
  } else {
    el('viewtitle').innerHTML = 'Brühwerk <em>01</em>';
  }
  el('partdesc').textContent = partNotes[part] || '';
  el('partdesc').hidden = !partNotes[part];
  if (part) {
    if (['service', 'ui', 'drip', 'tank'].includes(part)) setView('outer');
    else if (part === 'hopper' && view === 'outer') setView('xray');
    else if (view === 'outer' && !['cup', 'hopper'].includes(part)) setView('xray');
    scene.focusPart(part);
  } else {
    scene.resetView();
  }
}

for (const pill of partPills) {
  pill.onclick = () => inspect(pill.dataset.part);
}
for (const button of document.querySelectorAll('[data-focus]')) {
  button.onclick = () => inspect(button.dataset.focus);
}
el('part').onchange = () => inspect(el('part').value);

const viewer = document.querySelector('.viewer');
const backgroundRegions = [
  document.querySelector('.topbar'),
  document.querySelector('.telemetry-dock'),
  document.querySelector('.sidebar'),
].filter(Boolean);

function expandViewer(open) {
  viewer.classList.toggle('expanded', open);
  document.body.classList.toggle('view-open', open);
  if (open) {
    viewer.setAttribute('role', 'dialog');
    viewer.setAttribute('aria-modal', 'true');
    viewer.setAttribute('aria-label', 'Maschine in Großansicht');
  } else {
    viewer.removeAttribute('role');
    viewer.removeAttribute('aria-modal');
    viewer.removeAttribute('aria-label');
  }
  for (const region of backgroundRegions) region.inert = open;
  el('expand').setAttribute('aria-expanded', String(open));
  el('expand').setAttribute('aria-label', open ? 'Großansicht schließen' : 'Großansicht öffnen');
  el('expand').title = open ? 'Großansicht schließen' : 'Großansicht';
  el('expand').textContent = open ? '×' : '⛶';
  el('expand').focus({ preventScroll: true });
}

el('expand').onclick = () => expandViewer(!viewer.classList.contains('expanded'));
viewer.addEventListener('keydown', (event) => {
  if (!viewer.classList.contains('expanded')) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    expandViewer(false);
  } else if (event.key === 'Tab') {
    const controls = [...viewer.querySelectorAll('button, select, input, [tabindex="0"]')]
      .filter((control) => !control.disabled && control.getClientRects().length);
    const first = controls[0];
    const last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
});

let paused = false;
let lastPhaseIndex = -1;
const actuatorEls = [...document.querySelectorAll('.act-led')];
const statusDot = document.querySelector('.status-dot');

function refresh() {
  const state = sim.state;
  for (const [key, , , digits] of readings) {
    el(`m-${key}`).textContent = format(state[key], digits);
  }

  // Sub-Werte & Instrumenten-Balken
  el('sub-pressure').textContent = (state.opvFlow || 0) > 0.05
    ? `OPV ${format(state.opvFlow, 1)} ml/s`
    : 'OPV 9 bar';
  el('bar-pressure').style.width = `${clamp((state.pressure || 0) / 12, 0, 1) * 100}%`;

  el('sub-blockTemperature').textContent = `PID ${format(state.heaterPowerW || 0, 0)} W`;
  el('bar-blockTemperature').style.width = `${clamp(((state.blockTemperature || 22) - 20) / 85, 0, 1) * 100}%`;

  el('sub-flow').textContent = `FM ${format(state.pumpFlow || 0, 1)} ml/s`;
  el('bar-flow').style.width = `${clamp((state.flow || 0) / 8, 0, 1) * 100}%`;

  el('sub-volume').textContent = `Ziel ${sim.settings.target} ml`;
  el('bar-volume').style.width = `${clamp((state.volume || 0) / Math.max(1, sim.settings.target), 0, 1) * 100}%`;

  for (const [key, , unit, digits] of protocol) {
    el(`p-${key}`).textContent = key === 'brewRatio'
      ? `1 : ${format(state[key] || 0, digits)}`
      : format(state[key] || 0, digits) + unit;
  }

  const phaseText = (paused ? 'Pause · ' : '') + state.phase;
  if (el('status').textContent !== phaseText) el('status').textContent = phaseText;
  if (statusDot) {
    const trouble = /nachfüllen|fehler|leeren|offen|ausgeschaltet/i.test(state.phase);
    statusDot.style.background = trouble ? '#e05a47' : state.active ? '#d97b38' : '#39c08e';
    statusDot.style.boxShadow = `0 0 8px ${trouble ? '#e05a47' : state.active ? '#d97b38' : '#39c08e'}`;
  }

  el('start').textContent = !state.active ? '▶  Bezug starten' : paused ? '▶  Fortsetzen' : 'Ⅱ  Pausieren';
  el('start').disabled = !state.powered;
  for (const [key] of specs) el(key).disabled = state.active;
  for (const button of modeButtons) {
    const action = button.dataset.action;
    if (action === 'power') button.setAttribute('aria-pressed', String(state.powered));
    else if (action === 'powder') {
      button.setAttribute('aria-pressed', String(sim.settings.powder));
      button.disabled = state.active;
    } else {
      const running = state.active && state.mode === action;
      button.classList.toggle('running', running);
      button.disabled = !state.powered || (state.active && !running);
      button.textContent = running ? 'Stopp' : modeLabels[action];
    }
  }
  renderSensors(state);
  renderService(state);

  const cooling = state.phase === 'Abkühlen';
  if (cooling || state.phase === 'Aufheizen' || state.phase === 'Bereit') {
    el('stages').firstElementChild.textContent = cooling ? 'Abkühlen' : 'Aufheizen';
  }
  const stepIndex = state.mode !== 'brew' ? -1 : cooling ? 0 : Object.keys(phases).indexOf(state.phase);
  if (state.mode !== 'brew') lastPhaseIndex = -1;
  if (stepIndex >= 0 || state.phase === 'Bereit') lastPhaseIndex = stepIndex;
  for (const [i, item] of Array.from(el('stages').children).entries()) {
    item.className = i === stepIndex ? 'current' : i < lastPhaseIndex || state.phase === 'Fertig' ? 'complete' : '';
  }

  el('phasehint').textContent = phases[state.phase] || serviceHints[state.phase] || ({
    Abkühlen: 'Spülwasser kühlt den Thermoblock über das 3-Wege-Ventil direkt in die Auffangschale.',
    Bereit: 'Starte einen Bezug, um Regelung, Hydraulik und Extraktion live zu verfolgen.',
    Fertig: 'Bezug abgeschlossen. Ausbeute, TDS und Druck-/Durchflusskurven stehen bereit.',
  }[state.phase] || 'Simulation zurücksetzen, um Wasser und Bohnen aufzufüllen.');

  el('cycleelapsed').textContent = `${format(state.elapsed, 1)} s`;

  const act = state.actuators || {};
  const actMap = {
    heater: Boolean(act.heater || (state.heaterDuty || 0) > 0.05),
    pump: Boolean(act.pump || (state.pumpFlow || 0) > 0.02),
    solenoid: Boolean(act.solenoid || state.solenoidOpen),
    opv: (state.opvFlow || 0) > 0.05,
    grinder: Boolean(act.grinder || state.phase === 'Mahlen'),
    brewMotor: Boolean(act.brewMotor || state.phase === 'Pressen'),
    fan: Boolean(act.fan || (state.fanRpm || 0) > 0),
    steamHeater: Boolean(act.steamHeater),
    steamValve: Boolean(state.steamValveOpen),
    hotValve: Boolean(state.hotValveOpen),
    cupWarmer: Boolean(act.cupWarmer),
  };
  for (const led of actuatorEls) {
    led.classList.toggle('on', Boolean(actMap[led.dataset.act]));
  }

  const view = { ...state, grind: sim.settings.grind, target: sim.settings.target, powder: sim.settings.powder };
  audio.update(view, paused || document.hidden);
  scene.update(view);
  plot.update(state);
}

// ── Maschinenfunktionen (Seitenleiste & anklickbare Tasten am 3D-Modell) ──
const modeButtons = [...document.querySelectorAll('[data-action]')];
const modeLabels = { steam: 'Dampf', hotwater: 'Heißwasser', rinse: 'Spülen' };

function handleAction(action) {
  const state = sim.state;
  if (soundRequested && !soundOn) void enableSound();
  if (action === 'power') {
    sim.setPower(!state.powered);
    paused = false;
  } else if (action === 'powder') {
    sim.setPowder(!sim.settings.powder);
  } else if (action === 'grind') {
    if (!state.active) setSetting('grind', sim.settings.grind >= 9 ? 1 : sim.settings.grind + 1);
  } else if (action === 'dial') {
    if (!state.active) setSetting('target', sim.settings.target >= 120 ? 20 : sim.settings.target + 10);
  } else if (['brew', 'steam', 'hotwater', 'rinse'].includes(action)) {
    if (state.active && state.mode === action) {
      sim.stop();
      paused = false;
    } else if (!state.active && sim.start(action)) {
      if (action === 'brew') plot.reset();
      paused = false;
    }
  }
  refresh();
}

function setSetting(key, value) {
  const input = el(key);
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

for (const button of modeButtons) button.onclick = () => handleAction(button.dataset.action);
scene.onAction?.(handleAction);

// ── Sensorik- und Wartungs-Tabs ──────────────────────────────────────────
const sensorRows = [
  ['pressure', 'Drucksensor (OPV-T-Stück)', (s) => [`${format(s.pressure, 1)} bar`, s.pressure > 10 ? 'warn' : 'ok']],
  ['ntc', 'NTC Kaffee-Thermoblock', (s) => [`${format(s.ntcTemperature, 1)} °C`, 'ok']],
  ['steamT', 'Dampf-Thermoblock', (s) => [`${format(s.steamTemperature, 1)} °C`, s.steamTemperature > 140 ? 'warn' : 'ok']],
  ['flowmeter', 'Hall-Flowmeter', (s) => [`${format(s.flowmeterPulses, 0)} Imp.`, 'ok']],
  ['reed', 'Reed-Kontakt Tank', (s) => [s.sensors.tankLow ? 'Tiefstand' : 'OK', s.sensors.tankLow ? 'alarm' : 'ok']],
  ['tray', 'Schale-voll-Schwimmer', (s) => [`${format(s.trayWater, 0)} / ${s.trayCapacity} ml`, s.sensors.trayFull ? 'alarm' : s.trayWater > s.trayCapacity * 0.8 ? 'warn' : 'ok']],
  ['trayIn', 'Kontakte Schale eingesetzt', (s) => [s.sensors.trayInserted ? 'geschlossen' : 'offen', s.sensors.trayInserted ? 'ok' : 'alarm']],
  ['trester', 'Mikroschalter Trester', (s) => [`${s.tresterCount} / ${s.tresterCapacity} Pucks`, s.sensors.tresterFull ? 'alarm' : s.tresterCount >= s.tresterCapacity - 2 ? 'warn' : 'ok']],
  ['door', 'Türkontakt Servicetür', (s) => [s.doorOpen ? 'offen' : 'geschlossen', s.doorOpen ? 'alarm' : 'ok']],
  ['hall', 'Hall-Sensor Bohnen', (s) => [s.sensors.beansEmpty ? 'leer' : `${format(s.beans, 0)} g`, s.sensors.beansEmpty ? 'alarm' : 'ok']],
  ['limit', 'Endschalter Brühgruppe', (s) => [s.phase === 'Pressen' || s.phase === 'Auswurf' ? 'fährt' : s.pistonPosition > 0.5 ? 'unten' : 'oben', 'ok']],
  ['leak', 'Aquastop-Leckage', (s) => [s.sensors.leak ? 'Leck' : 'trocken', s.sensors.leak ? 'alarm' : 'ok']],
];
el('sensorpane').innerHTML = sensorRows.map(([key, name]) =>
  `<li data-sensor="${key}"><i aria-hidden="true"></i><span>${name}</span><b id="s-${key}"></b></li>`).join('');
const sensorItems = Object.fromEntries(sensorRows.map(([key]) => [key, el('sensorpane').querySelector(`[data-sensor="${key}"]`)]));

function renderSensors(state) {
  if (el('sensorpane').hidden) return;
  for (const [key, , read] of sensorRows) {
    const [text, level] = read(state);
    el(`s-${key}`).textContent = text;
    sensorItems[key].dataset.level = level;
  }
}

const serviceRows = [
  ['tank', 'Wassertank', 'Auffüllen', (s) => [s.tank / 1250, `${format(s.tank, 0)} ml`], () => sim.maintenance.refillTank()],
  ['beans', 'Bohnenbehälter', 'Auffüllen', (s) => [s.beans / 180, `${format(s.beans, 0)} g`], () => sim.maintenance.refillBeans()],
  ['tray', 'Abtropfschale', 'Leeren', (s) => [s.trayWater / s.trayCapacity, `${format(s.trayWater, 0)} ml`], () => sim.maintenance.emptyTray()],
  ['trester', 'Tresterbehälter', 'Leeren', (s) => [s.tresterCount / s.tresterCapacity, `${s.tresterCount} Pucks`], () => sim.maintenance.emptyTrester()],
  ['door', 'Servicetür', '', (s) => [s.doorOpen ? 1 : 0, s.doorOpen ? 'offen' : 'geschlossen'], () => sim.maintenance.setDoor(!sim.state.doorOpen)],
];
el('servicepane').innerHTML = serviceRows.map(([key, name, verb]) =>
  `<div class="service-row" data-service="${key}"><div class="service-head"><span>${name}</span><b id="v-${key}"></b></div>` +
  `<div class="bar-track"><div class="bar-fill" id="f-${key}"></div></div>` +
  `<button type="button" class="btn-ghost" id="b-${key}">${verb}</button></div>`).join('');
for (const [key, , , , run] of serviceRows) {
  el(`b-${key}`).onclick = () => {
    run();
    refresh();
  };
}

function renderService(state) {
  if (el('servicepane').hidden) return;
  for (const [key, , , read] of serviceRows) {
    const [fill, text] = read(state);
    el(`v-${key}`).textContent = text;
    el(`f-${key}`).style.width = `${clamp(fill, 0, 1) * 100}%`;
  }
  el('b-door').textContent = state.doorOpen ? 'Schließen' : 'Öffnen';
}

const tabs = [['tab-protocol', 'protocol'], ['tab-sensors', 'sensorpane'], ['tab-service', 'servicepane']];
for (const [tabId, paneId] of tabs) {
  el(tabId).onclick = () => {
    for (const [otherTab, otherPane] of tabs) {
      el(otherTab).setAttribute('aria-selected', String(otherTab === tabId));
      el(otherPane).hidden = otherPane !== paneId;
    }
    refresh();
  };
}

// ── Stückliste ──────────────────────────────────────────────────────────
const bomGroups = [...new Set(BOM.map((row) => row[2]))];
el('bomgroup').insertAdjacentHTML('beforeend', bomGroups.map((g) => `<option>${g}</option>`).join(''));
const escapeHtml = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function renderBom() {
  const query = el('bomsearch').value.trim().toLowerCase();
  const group = el('bomgroup').value;
  const rows = BOM.filter(([pos, name, g, , , spec]) =>
    (!group || g === group) && (!query || `${pos} ${name} ${spec} ${g}`.toLowerCase().includes(query)));
  let lastGroup = '';
  el('bomtable').tBodies[0].innerHTML = rows.map(([pos, name, g, focus, qty, spec]) => {
    const head = g !== lastGroup ? `<tr class="bom-group"><th colspan="5">${escapeHtml(g)}</th></tr>` : '';
    lastGroup = g;
    return `${head}<tr><td>${pos}</td><td>${escapeHtml(name)}</td><td>${qty}</td><td>${escapeHtml(spec)}</td>` +
      `<td><button type="button" class="btn-ghost" data-bomfocus="${focus}">Zeigen</button></td></tr>`;
  }).join('');
  const parts = rows.reduce((sum, row) => sum + row[4], 0);
  el('bomcount').textContent = `${rows.length} Positionen · ${parts} Teile`;
}
el('bomsearch').oninput = renderBom;
el('bomgroup').onchange = renderBom;
el('bomtable').onclick = (event) => {
  const button = event.target.closest('[data-bomfocus]');
  if (!button) return;
  el('bom').close();
  inspect(button.dataset.bomfocus);
};
el('bomopen').onclick = () => {
  renderBom();
  el('bom').showModal();
};
el('bomclose').onclick = () => el('bom').close();


el('start').onclick = () => {
  if (soundRequested && !soundOn) void enableSound();
  if (sim.state.active) paused = !paused;
  else if (sim.start()) {
    plot.reset();
    paused = false;
  }
  refresh();
};

el('reset').onclick = () => {
  sim.reset();
  paused = false;
  plot.reset();
  refresh();
};

for (const id of ['outer', 'inner', 'xray']) {
  el(id).onclick = () => setView(id);
}
el('home').onclick = () => inspect('');

document.addEventListener('visibilitychange', () => {
  previous = performance.now();
  audio.update({ ...sim.state, grind: sim.settings.grind }, paused || document.hidden);
});

el('info').onclick = () => el('knowledge').showModal();
el('close').onclick = () => el('knowledge').close();
el('labtab').onclick = (event) => {
  event.preventDefault();
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

let previous = performance.now();
let painted = previous;
function tick(now) {
  requestAnimationFrame(tick);
  try {
    if (!paused && !document.hidden) sim.step(Math.max(0, (now - previous) / 1000));
  } catch (error) {
    console.error('Simulationsschritt fehlgeschlagen', error);
  }
  previous = now;
  if (now - painted >= 80) {
    refresh();
    painted = now;
  }
}

setView('xray');
refresh();
requestAnimationFrame(tick);
