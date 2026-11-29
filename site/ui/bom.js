// Brühwerk 2 — Stückliste (BOM) als Dialog. Keine externen Abhängigkeiten.
// Nutzung: const bom = mountBom({ registry, viewer, container }); bom.open(); bom.close(); bom.refresh();
// Styles: site/ui/docs.css (Klassen .bom-*), zusammen mit site/style.css.

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const nf = (v, d = 1) => Number(v || 0).toLocaleString('de-DE', { maximumFractionDigits: d });
const nfFix = (v, d = 1) => Number(v || 0).toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const collator = new Intl.Collator('de', { numeric: true, sensitivity: 'base' });

const ICON = {
  close: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  csv: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
};

// Spalten: key = Sortierschlüssel (null = nicht sortierbar), opt = auf kleinen Bildschirmen ausgeblendet
const COLS = [
  { key: 'number', label: 'Pos.-Nr.', num: true },
  { key: 'name', label: 'Benennung' },
  { key: 'qty', label: 'Menge', num: true },
  { key: 'material', label: 'Werkstoff', opt: true },
  { key: 'spec', label: 'Spezifikation', opt: true },
  { key: 'dims', label: 'Maße B×H×T (mm)', num: true },
  { key: 'mass', label: 'Masse (g)', num: true, sub: 'je Stk.' },
  { key: null, label: 'Aktion', act: true },
];

const SORT_KEY = {
  number: (r) => r.number,
  name: (r) => r.name,
  qty: (r) => r.qty,
  material: (r) => r.material,
  spec: (r) => r.spec,
  dims: (r) => r.dimVol,
  mass: (r) => r.massEach,
};

/**
 * Suchbegriffe, unter denen Nutzer Teile suchen, die anders benannt sind (nur Suche, Baugruppen bleiben unverändert).
 * [Muster auf Benennung/Spezifikation, zusätzliche Begriffe]
 */
export const ALIASES = [
  [/trester/i, 'kaffeesatz satz satzbehälter kaffeesatzbehälter puck pucks abfallbehälter'],
  [/abtropfschale|tropfschale/i, 'auffangschale tropfwasser restwasser'],
  [/wassertank/i, 'wasserbehälter tank'],
  [/bohnenbehälter/i, 'bohnen kaffeebohnen'],
  [/brühgruppe|brühkammer/i, 'brüheinheit'],
];
/** Zusätzliche Suchbegriffe für Benennung/Spezifikation (leer, wenn keine) */
export function aliasText(...fields) {
  const t = fields.filter(Boolean).join(' ');
  return ALIASES.filter(([re]) => re.test(t)).map(([, a]) => a).join(' ');
}

const asmNum = (a) => { const n = parseFloat(a && a.number); return Number.isFinite(n) ? n : 1e9; };
const dimsText = (d) => (d[0] || d[1] || d[2]) ? `${nf(d[0])} × ${nf(d[1])} × ${nf(d[2])}` : '–';

/** Stückliste aus der Registry: Zeilen je Teilnummer, angereichert um Maße und Massen. */
function collect(registry) {
  const asms = [...registry.assemblies].sort((a, b) => asmNum(a) - asmNum(b) || (a.order - b.order));
  const asmIdx = new Map(asms.map((a, i) => [a.id, i]));
  const rows = registry.bom().map((r) => {
    const first = r.parts[0];
    const dims = first ? first.dims() : [0, 0, 0];
    const massEach = first ? first.mass() : 0;
    const massSum = r.parts.reduce((s, p) => s + p.mass() * p.quantity, 0);
    const asm = registry.getAssembly(r.assembly);
    return {
      ...r,
      asmNo: asm ? asm.number : '',
      asmIdx: asmIdx.has(r.assembly) ? asmIdx.get(r.assembly) : 1e9,
      dims,
      dimVol: dims[0] * dims[1] * dims[2],
      massEach,
      massSum,
      hay: [r.number, r.name, r.material, r.spec, r.norm, r.assemblyName, aliasText(r.name, r.spec)].filter(Boolean).join(' ').toLowerCase(),
    };
  });
  return { asms, rows };
}

/**
 * onShow(row) → true, wenn die App das „Zeigen“ selbst übernimmt (z. B. Tresterbehälter: Schale herausziehen).
 * @returns {{ open(): void, close(): void, refresh(): void }}
 */
export function mountBom({ registry, viewer, container, onShow } = {}) {
  if (!registry) throw new Error('mountBom: registry fehlt');
  const host = container || document.body;
  const uid = 'bom' + Math.random().toString(36).slice(2, 8);

  const thead = COLS.map((c) => {
    const cls = [c.num ? 'num' : '', c.opt ? 'bom-opt' : '', c.act ? 'act' : ''].filter(Boolean).join(' ');
    if (!c.key) return `<th class="${cls}">${esc(c.label)}</th>`;
    return `<th class="${cls}" data-sort="${c.key}" aria-sort="none"><button type="button">${esc(c.label)}${c.sub ? `<small>${esc(c.sub)}</small>` : ''}</button></th>`;
  }).join('');

  const root = document.createElement('div');
  root.className = 'bom-backdrop';
  root.hidden = true;
  root.innerHTML = `
    <div class="bom-dialog" role="dialog" aria-modal="true" aria-labelledby="${uid}-t">
      <header class="bom-head">
        <h2 id="${uid}-t">Stückliste</h2>
        <span class="bom-meta"></span>
        <button type="button" class="icon-btn" data-act="close" aria-label="Schließen" title="Schließen (Esc)">${ICON.close}</button>
      </header>
      <div class="bom-tools">
        <label class="bom-search"><input type="search" placeholder="Suchen: Nr., Name, Werkstoff, z. B. Kaffeesatz" aria-label="Stückliste durchsuchen"></label>
        <select class="bom-asm" aria-label="Nach Baugruppe filtern"></select>
        <button type="button" class="tbtn" data-act="csv" title="Angezeigte Zeilen als CSV (Semikolon, UTF-8 mit BOM)">${ICON.csv}CSV</button>
      </div>
      <div class="bom-scroll">
        <table class="bom-table">
          <thead><tr>${thead}</tr></thead>
          <tbody></tbody>
          <tfoot></tfoot>
        </table>
      </div>
      <footer class="bom-foot"></footer>
    </div>`;
  host.appendChild(root);

  const $ = (s) => root.querySelector(s);
  const search = $('.bom-search input');
  const asmSel = $('.bom-asm');
  const meta = $('.bom-meta');
  const tbody = $('tbody');
  const tfoot = $('tfoot');
  const foot = $('.bom-foot');
  const headRow = $('thead tr');

  const st = { open: false, sort: { key: 'number', dir: 1 }, rows: [], flat: [], dirty: true };

  function load() {
    const { asms, rows } = collect(registry);
    st.rows = rows;
    const cur = asmSel.value;
    asmSel.innerHTML = '<option value="">Alle Baugruppen</option>' +
      asms.map((a) => `<option value="${esc(a.id)}">${esc(a.number)} ${esc(a.name)}</option>`).join('');
    asmSel.value = asms.some((a) => a.id === cur) ? cur : '';
    st.dirty = false;
  }

  function visibleRows() {
    const q = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const a = asmSel.value;
    return st.rows.filter((r) => (!a || r.assembly === a) && q.every((t) => r.hay.includes(t)));
  }

  function sortRows(list) {
    const key = SORT_KEY[st.sort.key];
    const dir = st.sort.dir;
    return list.slice().sort((x, y) => {
      const ax = key(x), ay = key(y);
      const c = typeof ax === 'number' ? ax - ay : collator.compare(String(ax ?? ''), String(ay ?? ''));
      return (c * dir) || collator.compare(x.number, y.number);
    });
  }

  function updateSortHeaders() {
    headRow.querySelectorAll('th[data-sort]').forEach((th) => {
      const k = th.dataset.sort;
      th.setAttribute('aria-sort', k === st.sort.key ? (st.sort.dir > 0 ? 'ascending' : 'descending') : 'none');
    });
  }

  function markSelection() {
    if (!st.open) return;
    const sel = viewer && viewer.selected;
    tbody.querySelectorAll('tr.sel').forEach((tr) => tr.classList.remove('sel'));
    if (!sel) return;
    let first = null;
    st.flat.forEach((r, i) => {
      if (!r.parts.includes(sel)) return;
      const tr = tbody.querySelector(`tr[data-idx="${i}"]`);
      if (tr) { tr.classList.add('sel'); first = first || tr; }
    });
    if (first) first.scrollIntoView({ block: 'nearest' });
  }

  function render() {
    const list = sortRows(visibleRows());
    const groups = new Map();
    for (const r of list) {
      if (!groups.has(r.assembly)) groups.set(r.assembly, []);
      groups.get(r.assembly).push(r);
    }
    const ordered = [...groups.values()].sort((a, b) => a[0].asmIdx - b[0].asmIdx);

    st.flat = [];
    let html = '';
    for (const rs of ordered) {
      const a = rs[0];
      html += `<tr class="bom-group"><th colspan="${COLS.length}"><span class="num">${esc(a.asmNo)}</span> ${esc(a.assemblyName)} <span class="muted">· ${rs.length} Pos.</span></th></tr>`;
      for (const r of rs) {
        const idx = st.flat.push(r) - 1;
        html += `<tr data-idx="${idx}">
          <td class="num">${esc(r.number)}</td>
          <td class="bom-name">${esc(r.name)}${r.norm ? `<small>${esc(r.norm)}</small>` : ''}</td>
          <td class="num">${r.qty}</td>
          <td class="bom-opt">${esc(r.material)}</td>
          <td class="bom-opt">${esc(r.spec)}</td>
          <td class="num">${dimsText(r.dims)}</td>
          <td class="num">${nfFix(r.massEach, 1)}</td>
          <td class="act"><button type="button" class="tbtn bom-show" data-act="show" data-idx="${idx}" aria-label="${esc(r.name)} im Modell zeigen">Zeigen</button></td>
        </tr>`;
      }
    }
    tbody.innerHTML = html || `<tr><td colspan="${COLS.length}" class="bom-empty">Keine Treffer.</td></tr>`;

    const sumQty = list.reduce((s, r) => s + r.qty, 0);
    const sumMass = list.reduce((s, r) => s + r.massSum, 0);
    tfoot.innerHTML = `<tr>
      <th colspan="2">Summe: ${list.length} Pos.</th>
      <td class="num">${sumQty}</td>
      <td class="bom-opt"></td>
      <td class="bom-opt"></td>
      <td class="num"></td>
      <td class="num" title="Menge × Masse je Stück">${nfFix(sumMass, 1)} g</td>
      <td></td>
    </tr>`;

    const totQty = st.rows.reduce((s, r) => s + r.qty, 0);
    const totMass = registry.totalMass();
    meta.textContent = `Modell: ${st.rows.length} Pos. · ${totQty} Teile · ${nf(totMass, 0)} g`;
    const filtered = list.length !== st.rows.length;
    foot.textContent = filtered
      ? `Angezeigt: ${list.length} von ${st.rows.length} Positionen. Gesamtsumme oben (Modell).`
      : 'Masse über Volumen × Dichte des Werkstoffs; Maße aus der Bounding-Box je Teil.';

    updateSortHeaders();
    markSelection();
  }

  function showRow(r) {
    if (!viewer || !r || !r.parts.length) return;
    // schmale Bildschirme: Dialog deckt alles ab → schließen, damit das Teil im Modell sichtbar wird
    if (matchMedia('(max-width: 899px)').matches) close();
    if (typeof onShow === 'function' && onShow(r)) return;
    const parts = r.parts;
    const i = parts.indexOf(viewer.selected);
    viewer.select(parts[(i + 1) % parts.length], { focus: true });
  }

  function exportCsv() {
    const list = sortRows(visibleRows());
    const T = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
    const head = ['Pos.-Nr.', 'Baugruppe', 'Benennung', 'Menge', 'Werkstoff', 'Spezifikation', 'B (mm)', 'H (mm)', 'T (mm)', 'Masse je Stk. (g)', 'Masse gesamt (g)', 'Norm'];
    const lines = [head.map(T).join(';')];
    for (const r of list) {
      lines.push([
        T(r.number), T(`${r.asmNo} ${r.assemblyName}`), T(r.name), r.qty, T(r.material), T(r.spec),
        nfFix(r.dims[0], 1), nfFix(r.dims[1], 1), nfFix(r.dims[2], 1),
        nfFix(r.massEach, 1), nfFix(r.massSum, 1), T(r.norm || ''),
      ].join(';'));
    }
    const blob = new Blob(['﻿' + lines.join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stueckliste_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function open() {
    load();
    render();
    root.hidden = false;
    st.open = true;
  }

  function close() {
    root.hidden = true;
    st.open = false;
  }

  function refresh() {
    if (st.open) { load(); render(); } else st.dirty = true;
  }

  // ------------------------------------------------------------ Ereignisse
  root.addEventListener('click', (e) => {
    if (e.target === root) { close(); return; }
    const t = e.target.closest('[data-act]');
    if (!t) return;
    const act = t.dataset.act;
    if (act === 'close') close();
    else if (act === 'csv') exportCsv();
    else if (act === 'show') showRow(st.flat[+t.dataset.idx]);
  });

  headRow.addEventListener('click', (e) => {
    const th = e.target.closest('th[data-sort]');
    if (!th) return;
    const k = th.dataset.sort;
    st.sort = st.sort.key === k ? { key: k, dir: -st.sort.dir } : { key: k, dir: 1 };
    render();
  });

  search.addEventListener('input', render);
  asmSel.addEventListener('change', render);

  document.addEventListener('keydown', (e) => {
    if (st.open && e.key === 'Escape') close();
  });

  if (viewer && typeof viewer.on === 'function') viewer.on('select', () => markSelection());

  return { open, close, refresh };
}

export default mountBom;
