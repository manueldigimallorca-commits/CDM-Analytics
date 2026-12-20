/* CDM Analytics · visor local del CDM (Chrome, sin instalación, sin servidor) */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);

  const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const PRODUCT_ORDER = ['fib', 'mov', 'p', 'tv'];
  const PRODUCTS = {
    fib: { label: 'Fibra', short: 'Fibra', color: '#00a9d6' },
    mov: { label: 'Móvil pospago', short: 'Pospago', color: '#0057b8' },
    p: { label: 'Prepago', short: 'Prepago', color: '#d48a00' },
    tv: { label: 'TV', short: 'TV', color: '#7c3aed' }
  };

  const DIMENSIONS = {
    subzona: { label: 'Subzona', get: (d) => d.subzona },
    municipio: { label: 'Municipio', get: (d) => d.municipio },
    huella: { label: 'Huella', get: (d) => d.huella },
    catFib: { label: 'Categoría Fibra', get: (d) => d.cat_f },
    catPrep: { label: 'Categoría Prepago', get: (d) => d.cat_p }
  };
  const GROUP_COLORS = ['#0057b8', '#00a9d6', '#d48a00', '#7c3aed', '#087f5b', '#b42318', '#0e7490', '#be185d', '#4d7c0f', '#64748b'];

  const METRICS = {
    act: { label: 'Ventas actuales (ACT)', short: 'ACT' },
    growthM1: { label: 'Crecimiento vs M-1', short: 'Var. M-1' },
    growthLy: { label: 'Crecimiento vs LY', short: 'Var. LY' },
    obj: { label: 'Cumplimiento objetivo', short: '% Obj.' }
  };

  const ALERT_TYPE_LABELS = {
    zero: 'Ventas a cero',
    low: 'Objetivo bajo',
    bonos: 'Bonos altos con Prepago bajo'
  };

  const state = {
    fileName: '',
    period: '',
    uploadedAt: '',
    comercial: '',
    coordinador: '',
    dealers: [],
    dealerById: new Map(),
    portada: null,
    backoffice: null,
    monthKeys: [],
    monthLabels: [],
    currentView: 'empty',
    activeDealerId: null,
    dealerOrigin: 'dealers',
    portfolioProduct: 'fib',
    dealerProduct: 'fib',
    filters: { q: '', subzona: '', municipio: '', huella: '', status: 'Activ' },
    sort: { key: 'id', dir: 1 },
    boFilters: { q: '', validity: 'valid', product: '', orderStatus: '', installStatus: '', subzona: '', from: '', to: '' },
    boSort: { key: 'insertDate', dir: -1 },
    compare: {
      a: null,
      b: null,
      product: 'fib',
      dim: 'subzona',
      filters: { q: '', subzona: '', huella: '', change: '' },
      dealerSort: { key: 'delta', dir: -1 },
      groupSort: { key: 'actB', dir: -1 }
    },
    analysis: {
      dim: 'subzona',
      product: 'fib',
      tableSort: { key: 'act', dir: -1 },
      rankingProduct: 'fib',
      rankingMetric: 'act',
      alertFilter: 'all',
      alertQuery: ''
    },
    charts: { portfolio: null, dealer: null, evo: null, compare: null }
  };

  // ---------- Utilidades ----------
  function norm(v) {
    return String(v == null ? '' : v)
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function escapeHtml(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function formatInt(v) {
    return typeof v === 'number' && Number.isFinite(v) ? Math.round(v).toLocaleString('es-ES') : 's/d';
  }

  function formatGoal(v) {
    if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
    const digits = v < 1 ? 2 : v < 10 ? 1 : 0;
    return v.toLocaleString('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: digits });
  }

  function formatPct(ratio, digits) {
    if (typeof ratio !== 'number' || !Number.isFinite(ratio)) return '—';
    const d = typeof digits === 'number' ? digits : 1;
    return (ratio * 100).toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d }) + ' %';
  }

  function formatSignedPct(ratio) {
    if (typeof ratio !== 'number' || !Number.isFinite(ratio)) return '—';
    const pct = ratio * 100;
    return (pct > 0 ? '+' : '') + pct.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' %';
  }

  function formatDays(v) {
    if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
    const unit = Math.abs(v - 1) < 0.005 ? ' día' : ' días';
    return formatGoal(v) + unit;
  }

  function formatFecha(v) {
    if (v == null || v === '') return '';
    if (v instanceof Date) {
      if (isNaN(v.getTime())) return '';
      return MONTHS[v.getUTCMonth()] + ' ' + v.getUTCFullYear();
    }
    const s = String(v).trim();
    const n = parseInt(s, 10);
    if (!isNaN(n) && n >= 30000 && n <= 65000) {
      const d = new Date((n - 25569) * 86400000);
      return MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
    }
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (m) return (MONTHS[parseInt(m[2], 10) - 1] || '') + ' ' + m[1];
    return s;
  }

  function nowLabel() {
    const d = new Date();
    return `${d.getDate()}/${d.getMonth() + 1} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function isActive(d) {
    return String(d && d.status || '').toLowerCase().startsWith('activ');
  }

  function activeDealers() {
    return state.dealers.filter(isActive);
  }

  function sumActive(getter) {
    let total = 0;
    for (const d of activeDealers()) {
      const v = getter(d);
      if (typeof v === 'number' && Number.isFinite(v)) total += v;
    }
    return total;
  }

  function zeroClass(d, pk) {
    const m = d[pk] || {};
    if (m.act !== 0) return '';
    const hasActivity = ['act', 'm1', 'm2', 'm3', 'ly'].some((k) => typeof m[k] === 'number' && m[k] > 0);
    return hasActivity ? 'zero-alert' : 'zero-muted';
  }

  function displayDimValue(v) {
    const s = String(v == null ? '' : v).trim();
    return s && s !== 's/d' ? s : 'Sin dato';
  }

  function isNum(v) {
    return typeof v === 'number' && Number.isFinite(v);
  }

  function varClass(ratio) {
    if (!isNum(ratio)) return '';
    if (ratio > 0.0005) return 'var-pos';
    if (ratio < -0.0005) return 'var-neg';
    return 'var-neutral';
  }

  function aggregateGroup(dimKey, pk) {
    const dim = DIMENSIONS[dimKey] || DIMENSIONS.subzona;
    const map = new Map();
    const active = activeDealers();
    let totalAct = 0;
    for (const d of active) {
      const p = d[pk] || {};
      if (isNum(p.act)) totalAct += p.act;
    }
    for (const d of active) {
      const raw = dim.get(d);
      const key = raw == null || String(raw).trim() === '' ? 's/d' : String(raw).trim();
      let g = map.get(key);
      if (!g) {
        g = {
          key: key,
          label: displayDimValue(key),
          dealers: 0,
          act: 0, hasAct: false,
          proy: 0, hasProy: false,
          obj: 0, hasObj: false,
          m1: 0, hasM1: false,
          m2: 0, hasM2: false,
          m3: 0, hasM3: false,
          ly: 0, hasLy: false,
          bonos: 0, hasBonos: false,
          hist: state.monthKeys.map(() => 0),
          histHas: state.monthKeys.map(() => false)
        };
        map.set(key, g);
      }
      g.dealers++;
      const p = d[pk] || {};
      const add = (field, value, hasField) => {
        if (isNum(value)) { g[field] += value; g[hasField] = true; }
      };
      add('act', p.act, 'hasAct');
      add('proy', p.proy, 'hasProy');
      add('obj', p.obj, 'hasObj');
      add('m1', p.m1, 'hasM1');
      add('m2', p.m2, 'hasM2');
      add('m3', p.m3, 'hasM3');
      add('ly', p.ly, 'hasLy');
      add('bonos', d.bonos, 'hasBonos');
      if (Array.isArray(p.hist)) {
        p.hist.forEach((v, i) => {
          if (isNum(v) && i < g.hist.length) { g.hist[i] += v; g.histHas[i] = true; }
        });
      }
    }
    return Array.from(map.values()).map((g) => {
      const cump = g.hasObj && g.obj > 0 && g.hasProy ? g.proy / g.obj : null;
      const varM1 = g.hasM1 && g.m1 > 0 ? (g.act - g.m1) / g.m1 : null;
      const varLy = g.hasLy && g.ly > 0 ? (g.act - g.ly) / g.ly : null;
      const share = totalAct > 0 && g.hasAct ? g.act / totalAct : null;
      const histArray = g.hist.map((v, i) => (g.histHas[i] ? v : null));
      const histTotal = g.hist.reduce((t, v, i) => t + (g.histHas[i] ? v : 0), 0);
      return Object.assign({}, g, {
        cump: cump,
        varM1: varM1,
        varLy: varLy,
        share: share,
        hist: histArray,
        histTotal: histTotal
      });
    });
  }

  function hexToRgba(hex, alpha) {
    const h = String(hex || '#0057b8').replace('#', '');
    const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
    const r = parseInt(full.slice(0, 2), 16) || 0;
    const g = parseInt(full.slice(2, 4), 16) || 0;
    const b = parseInt(full.slice(4, 6), 16) || 0;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  let noticeTimer = null;
  function showNotice(msg, kind) {
    const el = $('notice');
    if (!el) return;
    el.textContent = msg;
    el.className = 'notice' + (kind ? ' ' + kind : '');
    el.classList.remove('hidden');
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => el.classList.add('hidden'), kind === 'error' ? 6500 : 3500);
  }

  function setLoading(on) {
    const el = $('loadingOverlay');
    if (el) el.classList.toggle('hidden', !on);
    const label = $('openCdmLabel');
    if (label) label.textContent = on ? 'Leyendo…' : (state.dealers.length ? 'Cambiar CDM' : 'Abrir CDM');
  }

  // ---------- Excel: hojas y periodo ----------
  function findSheetName(workbook, wanted) {
    const names = (workbook && workbook.SheetNames) || [];
    const target = norm(wanted);
    return names.find((n) => norm(n) === target) || null;
  }

  function pickDealerSheet(workbook) {
    const names = (workbook && workbook.SheetNames) || [];
    const baseName = names.find((n) => norm(n) === 'base general');
    if (baseName) return { sheet: workbook.Sheets[baseName], name: baseName };
    for (const n of names) {
      const ws = workbook.Sheets[n];
      if (!ws) continue;
      try {
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
        const heads = ((rows && rows[0]) || []).map(norm);
        if (heads.includes('id') && (heads.includes('nombre distribuidor') || heads.includes('distribuidor'))) {
          return { sheet: ws, name: n };
        }
      } catch (e) { /* ignorar hoja */ }
    }
    const fallback = names[0];
    return fallback ? { sheet: workbook.Sheets[fallback], name: fallback } : null;
  }

  function monthIndexFromFileName(name) {
    if (!name) return null;
    const tokens = norm(name).split(/[^a-z]+/).filter(Boolean);
    const map = {
      ene: 0, enero: 0, jan: 0, january: 0,
      feb: 1, febrero: 1, february: 1,
      mar: 2, marzo: 2, march: 2,
      abr: 3, abril: 3, apr: 3, april: 3,
      may: 4, mayo: 4,
      jun: 5, junio: 5, june: 5,
      jul: 6, julio: 6, july: 6,
      ago: 7, agosto: 7, aug: 7, august: 7,
      sep: 8, sept: 8, septiembre: 8, september: 8,
      oct: 9, octubre: 9, october: 9,
      nov: 10, noviembre: 10, november: 10,
      dic: 11, diciembre: 11, dec: 11, december: 11
    };
    for (const t of tokens) {
      if (map[t] != null) return map[t];
    }
    return null;
  }

  function monthDateFromKeyOffset(key, offset) {
    if (!key || key.length !== 4) return null;
    const yy = parseInt(key.slice(0, 2), 10);
    const mm = parseInt(key.slice(2, 4), 10);
    if (!Number.isFinite(yy) || !Number.isFinite(mm) || mm < 1 || mm > 12) return null;
    const d = new Date(2000 + yy, mm - 1 + offset, 1);
    return isNaN(d.getTime()) ? null : d;
  }

  function inferPeriodDateFromWorkbook(workbook) {
    if (!workbook || typeof XLSX === 'undefined') return null;
    const histRe = /^(?:fibra|pospago|posp|prepago|prep|digi tv)\.(\d{4})$/;
    // 1) Hoja Evolutivo: su último mes equivale al mes cerrado anterior (M-1); el CDM es el siguiente.
    const evName = findSheetName(workbook, 'evolutivo');
    if (evName && workbook.Sheets[evName]) {
      try {
        const rows = XLSX.utils.sheet_to_json(workbook.Sheets[evName], { header: 1, defval: '', blankrows: false });
        let maxKey = '';
        const limit = Math.min(rows.length, 20);
        for (let r = 0; r < limit; r++) {
          const row = rows[r] || [];
          for (const cell of row) {
            const m = histRe.exec(norm(cell));
            if (m && m[1] > maxKey) maxKey = m[1];
          }
        }
        if (maxKey) {
          const d = monthDateFromKeyOffset(maxKey, 1);
          if (d) return d;
        }
      } catch (e) { /* seguir con otros métodos */ }
    }
    // 2) Base General: el histórico *.YYMM termina 4 meses antes del mes del CDM.
    const sheetInfo = pickDealerSheet(workbook);
    if (sheetInfo && sheetInfo.sheet) {
      try {
        const ws = sheetInfo.sheet;
        if (ws['!ref']) {
          const range = XLSX.utils.decode_range(ws['!ref']);
          range.s.r = 0;
          range.e.r = 0;
          const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', range: range });
          let maxKey = '';
          ((rows && rows[0]) || []).forEach((h) => {
            const m = histRe.exec(norm(h));
            if (m && m[1] > maxKey) maxKey = m[1];
          });
          if (maxKey) {
            const d = monthDateFromKeyOffset(maxKey, 4);
            if (d) return d;
          }
        }
      } catch (e) { /* seguir con otros métodos */ }
    }
    return null;
  }

  function getWorkbookDate(workbook, file) {
    let date = null;
    const props = workbook && workbook.Props;
    if (props && props.ModifiedDate) {
      const parsed = new Date(props.ModifiedDate);
      if (!isNaN(parsed.getTime())) date = parsed;
    }
    if (!date && file && typeof file.lastModified === 'number') {
      const parsed = new Date(file.lastModified);
      if (!isNaN(parsed.getTime())) date = parsed;
    }
    const inferred = inferPeriodDateFromWorkbook(workbook);
    if (inferred) return inferred;
    const nameMonth = monthIndexFromFileName(file && file.name);
    if (date && nameMonth != null) {
      let year = date.getFullYear();
      let candidate = new Date(year, nameMonth, 1);
      if (candidate.getTime() > date.getTime()) {
        candidate = new Date(year - 1, nameMonth, 1);
      }
      return candidate;
    }
    return date;
  }

  function formatPeriodLabel(date) {
    return date ? `${MONTHS[date.getMonth()]} ${date.getFullYear()}` : '';
  }

  function getWorkbookPeriod(workbook, file) {
    return formatPeriodLabel(getWorkbookDate(workbook, file));
  }

  function monthKeyOffset(date, offset) {
    if (!date || isNaN(date.getTime())) return null;
    const d = new Date(date.getFullYear(), date.getMonth() + offset, 1);
    return String(d.getFullYear() % 100).padStart(2, '0') + String(d.getMonth() + 1).padStart(2, '0');
  }

  // ---------- Portada ----------
  const PORTADA_LABELS = {
    'proy fibra': ['fib', 'proy'], 'obj fibra': ['fib', 'obj'], 'cump fibra': ['fib', 'cump'],
    'proy movil': ['mov', 'proy'], 'obj movil': ['mov', 'obj'], 'cump movil': ['mov', 'cump'],
    'proy prepago': ['p', 'proy'], 'obj prepago': ['p', 'obj'], 'cump prepago': ['p', 'cump'],
    'proy tv': ['tv', 'proy'], 'obj tv': ['tv', 'obj'], 'cump tv': ['tv', 'cump'],

    '% smart': ['extra', 'fibSmart'], '% converg': ['extra', 'fibConverg'],
    'fibra.ytd': ['extra', 'fibYtd'], 'obj fibra ytd': ['extra', 'fibObjYtd'], 'cump fibra ytd': ['extra', 'fibCumpYtd'],
    'fibra vs ma': ['extra', 'fibVsMa'], 'fibra vs ly': ['extra', 'fibVsLy'], 'fibra vs ly ytd': ['extra', 'fibVsLyYtd'],

    'mov ind': ['extra', 'movInd'], 'mov conv': ['extra', 'movConv'],
    'movil.ytd': ['extra', 'movYtd'], 'obj movil ytd': ['extra', 'movObjYtd'], 'cump movil ytd': ['extra', 'movCumpYtd'],
    'movil vs ma': ['extra', 'movVsMa'], 'movil vs ly': ['extra', 'movVsLy'], 'movil vs ly ytd': ['extra', 'movVsLyYtd'],

    'prepago.ytd': ['extra', 'pYtd'], 'obj prepago ytd': ['extra', 'pObjYtd'], 'cump prepago ytd': ['extra', 'pCumpYtd'],
    'prepago vs ma': ['extra', 'pVsMa'], 'prepago vs ly': ['extra', 'pVsLy'], 'prepago vs ly ytd': ['extra', 'pVsLyYtd'],

    '% tv vs fibra': ['extra', 'tvVsFibra'], 'digi tv.ytd': ['extra', 'tvYtd'],
    'tv vs ma': ['extra', 'tvVsMa'], 'tv vs ly': ['extra', 'tvVsLy'], 'tv vs ly ytd': ['extra', 'tvVsLyYtd'],

    'numero dealers': ['extra', 'numDealers'], 'aperturas 3m': ['extra', 'aperturas3m'], 'cierres 3m': ['extra', 'cierres3m'],
    'dealers efec total 3m': ['extra', 'efecTotal3m'], 'dealers efec fibra 3m': ['extra', 'efecFibra3m']
  };

  function parsePortadaSheet(ws) {
    if (!ws) return null;
    const result = {
      products: {
        fib: { proy: null, obj: null, cump: null },
        mov: { proy: null, obj: null, cump: null },
        p: { proy: null, obj: null, cump: null },
        tv: { proy: null, obj: null, cump: null }
      },
      extra: {}
    };
    let matrix;
    try { matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', blankrows: true }); }
    catch (e) { return null; }
    for (let r = 0; r < matrix.length; r++) {
      const row = matrix[r] || [];
      for (let c = 0; c < row.length; c++) {
        const key = norm(row[c]);
        if (!key) continue;
        const target = PORTADA_LABELS[key];
        if (!target) continue;
        const below = matrix[r + 1] ? matrix[r + 1][c] : '';
        if (below == null || String(below).trim() === '') continue;
        const n = Number(String(below).trim().replace(',', '.'));
        if (!Number.isFinite(n)) continue;
        const section = target[0], field = target[1];
        if (section === 'extra') {
          if (result.extra[field] == null) result.extra[field] = n;
        } else if (result.products[section][field] == null) {
          result.products[section][field] = n;
        }
      }
    }
    const hasAny = Object.values(result.products).some((p) => p.proy != null || p.obj != null || p.cump != null) ||
      Object.keys(result.extra).length > 0;
    return hasAny ? result : null;
  }

  // ---------- Backoffice ----------
  function parseBackofficeSheet(ws, sheetName) {
    if (!ws) return null;
    let matrix;
    try { matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', blankrows: true }); }
    catch (e) { return null; }
    if (!matrix || matrix.length < 2) return null;
    const headers = (matrix[0] || []).map((h) => norm(h));
    const find = (names) => {
      for (const name of names) {
        const i = headers.indexOf(norm(name));
        if (i !== -1) return i;
      }
      return -1;
    };
    const idx = {
      coord: find(['coordinador']),
      comercial: find(['comercial db5', 'comercial']),
      orderId: find(['order id', 'id pedido', 'pedido']),
      orderStatus: find(['order status', 'estado pedido', 'estado']),
      dealerId: find(['dealer id', 'id dealer', 'id distribuidor']),
      dealerName: find(['dealer name', 'nombre distribuidor', 'distribuidor']),
      insertDate: find(['insert date', 'fecha alta', 'fecha pedido']),
      validationDate: find(['validation date', 'fecha validacion', 'fecha validación']),
      packageTemplate: find(['package template', 'paquete', 'plantilla']),
      coverageAddress: find(['coverage address', 'direccion', 'dirección']),
      installStatus: find(['installation status', 'estado instalacion', 'estado instalación']),
      postal: find(['codigo postal', 'código postal', 'cp']),
      noDuplicado: find(['no duplicado']),
      noCancelado: find(['no cancelado']),
      validado: find(['validado']),
      product: find(['tipo producto', 'producto'])
    };
    if (idx.orderId === -1 && idx.dealerId === -1) return null;

    const cellStr = (row, i) => {
      if (i === -1 || i == null || row[i] == null) return '';
      return String(row[i]).trim();
    };
    const cellFlag = (row, i) => {
      if (i === -1 || i == null || row[i] == null || String(row[i]).trim() === '') return null;
      const s = String(row[i]).trim().toLowerCase();
      if (['0', 'no', 'false'].includes(s)) return false;
      if (['1', 'si', 'sí', 'yes', 'true'].includes(s)) return true;
      const n = Number(s.replace(',', '.'));
      return Number.isFinite(n) ? n !== 0 : null;
    };
    const parseDate = (v) => {
      if (v == null || v === '') return null;
      if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
      if (typeof v === 'number' && v >= 30000 && v <= 70000) {
        return new Date(Math.round((v - 25569) * 86400000));
      }
      const s = String(v).trim();
      if (!s) return null;
      const n = Number(s.replace(',', '.'));
      if (Number.isFinite(n) && n >= 30000 && n <= 70000) {
        return new Date(Math.round((n - 25569) * 86400000));
      }
      let m = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(s);
      if (m) return new Date(Date.UTC(parseInt(m[3], 10), parseInt(m[2], 10) - 1, parseInt(m[1], 10)));
      const d = new Date(s);
      return isNaN(d.getTime()) ? null : d;
    };
    const isoDate = (d) => {
      if (!d) return '';
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    };
    const dayLabel = (d) => {
      if (!d) return '';
      return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${String(d.getUTCFullYear()).slice(-2)}`;
    };

    const orders = [];
    for (let r = 1; r < matrix.length; r++) {
      const row = matrix[r];
      if (!row || !row.some((v) => v !== '' && v != null)) continue;
      const orderId = cellStr(row, idx.orderId);
      const dealerId = cellStr(row, idx.dealerId);
      if (!orderId && !dealerId) continue;
      const insert = parseDate(idx.insertDate !== -1 ? row[idx.insertDate] : null);
      const validation = parseDate(idx.validationDate !== -1 ? row[idx.validationDate] : null);
      const noDup = cellFlag(row, idx.noDuplicado);
      const noCanc = cellFlag(row, idx.noCancelado);
      const validado = cellFlag(row, idx.validado);
      const orderStatus = cellStr(row, idx.orderStatus) || 'Sin estado';
      const installStatus = cellStr(row, idx.installStatus);
      const isDuplicate = noDup === false;
      const isCancelled = /cancel/i.test(orderStatus) || noCanc === false;
      const isValid = !isDuplicate && !isCancelled;
      let daysToValidation = null;
      if (insert && validation) {
        daysToValidation = Math.max(0, Math.round((validation.getTime() - insert.getTime()) / 86400000));
      }
      orders.push({
        coord: cellStr(row, idx.coord),
        comercial: cellStr(row, idx.comercial),
        orderId: orderId || ('#' + r),
        orderStatus: orderStatus,
        dealerId: dealerId,
        dealerName: cellStr(row, idx.dealerName) || ('Dealer ' + (dealerId || 's/d')),
        product: (cellStr(row, idx.product) || 's/d').toUpperCase(),
        packageTemplate: cellStr(row, idx.packageTemplate),
        coverageAddress: cellStr(row, idx.coverageAddress),
        postal: cellStr(row, idx.postal),
        installStatus: installStatus,
        insertDate: insert,
        validationDate: validation,
        insertIso: isoDate(insert),
        validationIso: isoDate(validation),
        insertLabel: dayLabel(insert),
        validationLabel: dayLabel(validation),
        daysToValidation: daysToValidation,
        noDuplicado: noDup,
        noCancelado: noCanc,
        validado: validado,
        isDuplicate: isDuplicate,
        isCancelled: isCancelled,
        isValid: isValid,
        subzona: 's/d',
        municipio: 's/d'
      });
    }
    if (!orders.length) return null;
    return { orders: orders, sheetName: sheetName || 'Backoffice' };
  }

  // ---------- Base General ----------
  function parseBaseGeneral(workbook, periodDate) {
    const sheetInfo = pickDealerSheet(workbook);
    if (!sheetInfo || !sheetInfo.sheet) return null;
    const matrix = XLSX.utils.sheet_to_json(sheetInfo.sheet, { header: 1, defval: '' });
    if (!matrix || matrix.length < 2) throw new Error('La hoja de cartera está vacía.');
    const headers = (matrix[0] || []).map((h) => norm(h));
    const find = (names) => {
      for (const name of names) {
        const i = headers.indexOf(norm(name));
        if (i !== -1) return i;
      }
      return -1;
    };

    const baseDef = {
      id: ['id', 'id distribuidor'], name: ['nombre distribuidor', 'distribuidor'], cp: ['codigo postal', 'cp'],
      status: ['status dealer', 'estado dealer', 'estado'], fAcc: ['acceso a fibra', 'acceso fibra'],
      ff: ['fecha firma', 'alta'], franquicia: ['franquicia'], municipio: ['municipio'], provincia: ['provincia'],
      subzona: ['nombre subzona', 'subzona'], comunidad: ['comunidad autonoma'],
      comercial: ['comercial db5', 'comercial'], coordinador: ['coordinador'],
      catFib: ['categoria fibra 2026', 'categoria fibra'], catPrep: ['categoria prepago 2026', 'categoria prepago'],
      huella: ['tipo huella.1', 'tipo huella', 'huella'], bonos: ['recuento', 'bonos activados']
    };
    const baseIdx = {};
    for (const k of Object.keys(baseDef)) baseIdx[k] = find(baseDef[k]);

    const productDef = {
      fib: { act: ['fibra'], proy: ['proy fibra'], m1: ['fibra m-1'], m2: ['fibra m-2'], m3: ['fibra m-3'], ly: ['fibra.ly', 'fibra ly'], obj: ['obj fibra'] },
      mov: { act: ['movil', 'pospago'], proy: ['proy pospago', 'proy movil'], m1: ['posp m-1', 'movil m-1'], m2: ['posp m-2', 'movil m-2'], m3: ['posp m-3', 'movil m-3'], ly: ['posp.ly', 'posp ly', 'movil ly'], obj: ['obj pospago', 'obj movil'] },
      p: { act: ['prepago'], proy: ['proy prepago'], m1: ['prep m-1'], m2: ['prep m-2'], m3: ['prep m-3'], ly: ['prep ly', 'prep.ly'], obj: ['obj prepago'] },
      tv: { act: ['digi tv', 'tv'], proy: ['proy tv'], m1: ['digi tv m-1', 'tv m-1'], m2: ['digi tv m-2', 'tv m-2'], m3: ['digi tv m-3', 'tv m-3'], ly: [], obj: ['obj digi tv', 'obj tv'] }
    };
    const pIdx = {};
    for (const pk of PRODUCT_ORDER) {
      pIdx[pk] = {};
      for (const f of ['act', 'proy', 'm1', 'm2', 'm3', 'ly', 'obj']) pIdx[pk][f] = find(productDef[pk][f]);
    }

    // Histórico mensual: Fibra.2501..., Pospago.2509 / Posp.2501..., etc.
    const histCols = { fib: {}, mov: {}, p: {}, tv: {} };
    headers.forEach((h, i) => {
      let m;
      if ((m = /^fibra\.(\d{4})$/.exec(h))) histCols.fib[m[1]] = i;
      else if ((m = /^(?:pospago|posp)\.(\d{4})$/.exec(h))) histCols.mov[m[1]] = i;
      else if ((m = /^(?:prepago|prep)\.(\d{4})$/.exec(h))) histCols.p[m[1]] = i;
      else if ((m = /^digi tv\.(\d{4})$/.exec(h))) histCols.tv[m[1]] = i;
    });
    const monthKeySet = new Set();
    PRODUCT_ORDER.forEach((pk) => Object.keys(histCols[pk]).forEach((k) => monthKeySet.add(k)));
    const existingMonthKeys = Array.from(monthKeySet).sort();
    const lastExistingKey = existingMonthKeys.length ? existingMonthKeys[existingMonthKeys.length - 1] : null;
    // Completar meses cerrados recientes (M-3, M-2, M-1) si Base General no trae columnas *.YYMM para ellos.
    // No se añade el mes en curso (ACT): la serie termina en el último mes completo.
    const extraMonthFields = {};
    if (periodDate && !isNaN(periodDate.getTime())) {
      const targets = [
        { key: monthKeyOffset(periodDate, -3), field: 'm3' },
        { key: monthKeyOffset(periodDate, -2), field: 'm2' },
        { key: monthKeyOffset(periodDate, -1), field: 'm1' }
      ];
      targets.forEach((t) => {
        if (!t.key || monthKeySet.has(t.key)) return;
        if (lastExistingKey && t.key <= lastExistingKey) return;
        monthKeySet.add(t.key);
        extraMonthFields[t.key] = t.field;
      });
    }
    const monthKeys = Array.from(monthKeySet).sort();
    const monthLabels = monthKeys.map((k) => {
      const yy = parseInt(k.slice(0, 2), 10);
      const mm = parseInt(k.slice(2, 4), 10);
      return `${MONTHS[mm - 1] || '?'} ${String(2000 + yy).slice(-2)}`;
    });

    if (baseIdx.id === -1) throw new Error('No se encuentra la columna ID en la hoja de cartera.');

    const num = (row, idx) => {
      if (idx === -1 || idx == null || row[idx] == null || String(row[idx]).trim() === '') return null;
      const n = Number(String(row[idx]).trim().replace(',', '.'));
      return Number.isFinite(n) ? n : null;
    };
    const int = (row, idx) => { const n = num(row, idx); return n == null ? null : Math.round(n); };
    const str = (row, idx, fallback) => {
      const fb = typeof fallback === 'string' ? fallback : '';
      if (idx === -1 || idx == null || row[idx] == null) return fb;
      const s = String(row[idx]).trim();
      return s || fb;
    };

    const dealers = [];
    const comercialesSet = new Set();
    let coordinador = '';
    for (let r = 1; r < matrix.length; r++) {
      const row = matrix[r];
      if (!row || row.length === 0) continue;
      const rawId = String(row[baseIdx.id] == null ? '' : row[baseIdx.id]).trim();
      if (!rawId || isNaN(Number(rawId))) continue;

      const statusRaw = baseIdx.status !== -1 ? str(row, baseIdx.status) : '';
      const status = statusRaw || 'Activ'; // Excel antiguo sin Status Dealer: se tratan como activos
      const comercial = str(row, baseIdx.comercial);
      if (comercial) comercialesSet.add(comercial);
      if (!coordinador && baseIdx.coordinador !== -1 && row[baseIdx.coordinador]) {
        coordinador = String(row[baseIdx.coordinador]).trim();
      }
      const rawAcc = str(row, baseIdx.fAcc).toLowerCase();
      const hasFibra = rawAcc === 'yes' || rawAcc === 'y' || rawAcc === 'si' || rawAcc === 'sí' || rawAcc === '1' || rawAcc === 'true' || rawAcc.startsWith('y') || rawAcc.startsWith('s');

      const cpRaw = str(row, baseIdx.cp);
      const dealer = {
        id: rawId,
        n: str(row, baseIdx.name, 'Dealer ' + rawId),
        cp: cpRaw ? cpRaw.padStart(5, '0') : 's/d',
        status: status,
        f_acc: hasFibra,
        ff: baseIdx.ff !== -1 ? formatFecha(row[baseIdx.ff]) : '',
        franquicia: str(row, baseIdx.franquicia),
        municipio: str(row, baseIdx.municipio, 's/d'),
        provincia: str(row, baseIdx.provincia),
        subzona: str(row, baseIdx.subzona, 's/d'),
        comunidad: str(row, baseIdx.comunidad),
        comercial: comercial,
        coordinador: str(row, baseIdx.coordinador),
        cat_f: str(row, baseIdx.catFib, 'Beginner'),
        cat_p: str(row, baseIdx.catPrep, 'Beginner'),
        huella: str(row, baseIdx.huella, 's/d'),
        bonos: baseIdx.bonos !== -1 ? (int(row, baseIdx.bonos) == null ? 0 : int(row, baseIdx.bonos)) : null,
        fib: null, mov: null, p: null, tv: null
      };
      for (const pk of PRODUCT_ORDER) {
        const pi = pIdx[pk];
        const rawProy = num(row, pi.proy);
        const obj = num(row, pi.obj);
        dealer[pk] = {
          act: int(row, pi.act),
          proy: rawProy == null ? null : Math.round(rawProy),
          m1: int(row, pi.m1),
          m2: int(row, pi.m2),
          m3: int(row, pi.m3),
          ly: int(row, pi.ly),
          obj: obj,
          cump: (obj != null && obj > 0 && rawProy != null) ? rawProy / obj : null,
          hist: monthKeys.map((k) => {
            const idx = histCols[pk][k];
            if (idx != null) return num(row, idx);
            const field = extraMonthFields[k];
            return field ? num(row, pi[field]) : null;
          })
        };
      }
      dealers.push(dealer);
    }

    const comerciales = Array.from(comercialesSet).sort();
    return {
      dealers: dealers,
      monthKeys: monthKeys,
      monthLabels: monthLabels,
      comercial: comerciales.length === 1 ? comerciales[0] : comerciales.join(', '),
      comerciales: comerciales,
      coordinador: coordinador,
      sheetName: sheetInfo.name
    };
  }

  // ---------- Avisos por dealer (mismas reglas que GPV) ----------
  function getDealerAlerts(d) {
    const items = [];
    const zero = [];
    const low = [];
    for (const pk of PRODUCT_ORDER) {
      const m = d[pk] || {};
      const label = PRODUCTS[pk].label;
      if (m.act === 0 && typeof m.m1 === 'number' && m.m1 > 0) {
        zero.push(`${label}: 0 este mes (M-1: ${formatInt(m.m1)})`);
      }
      if (typeof m.obj === 'number' && m.obj > 0 && typeof m.proy === 'number' && m.proy > 0 &&
          typeof m.cump === 'number' && m.cump < 0.6) {
        low.push(`${label}: ${Math.round(m.cump * 100)} % (Proy ${formatInt(m.proy)} / Obj ${formatGoal(m.obj)})`);
      }
    }
    if (zero.length) items.push({ type: 'zero', label: 'Ventas a cero', detail: zero.join(' · ') });
    if (low.length) items.push({ type: 'low', label: 'Objetivo bajo', detail: low.join(' · ') });
    if (typeof d.bonos === 'number' && d.bonos >= 100 && d.p && typeof d.p.act === 'number' && d.p.act <= 5) {
      items.push({ type: 'bonos', label: 'Bonos altos con Prepago bajo', detail: `${formatInt(d.bonos)} bonos · Prepago ${formatInt(d.p.act)}` });
    }
    return items;
  }

  // ---------- Lectura del archivo ----------
  function parseCdmWorkbook(workbook, file) {
    const periodDate = getWorkbookDate(workbook, file);
    const base = parseBaseGeneral(workbook, periodDate);
    if (!base || base.dealers.length === 0) throw new Error('No se han encontrado distribuidores en el Excel.');
    const portadaName = findSheetName(workbook, 'portada');
    const portada = portadaName ? parsePortadaSheet(workbook.Sheets[portadaName]) : null;
    const boName = findSheetName(workbook, 'backoffice');
    const backoffice = boName ? parseBackofficeSheet(workbook.Sheets[boName], boName) : null;
    const dealerById = new Map(base.dealers.map((d) => [String(d.id), d]));
    if (backoffice) {
      backoffice.orders.forEach((o) => {
        const d = dealerById.get(String(o.dealerId));
        if (d) { o.subzona = d.subzona; o.municipio = d.municipio; }
      });
    }
    return {
      fileName: file && file.name ? file.name : '',
      periodDate: periodDate,
      period: formatPeriodLabel(periodDate),
      comercial: base.comercial || '',
      coordinador: base.coordinador || '',
      dealers: base.dealers,
      dealerById: dealerById,
      monthKeys: base.monthKeys,
      monthLabels: base.monthLabels,
      portada: portada,
      backoffice: backoffice
    };
  }

  async function loadFile(file) {
    if (!file) return;
    if (!/\.(xlsx|xls)$/i.test(file.name)) {
      showNotice('Selecciona un archivo Excel (.xlsx o .xls).', 'error');
      return;
    }
    if (typeof XLSX === 'undefined') {
      showNotice('No se ha cargado el lector de Excel (assets/vendor/xlsx.full.min.js).', 'error');
      return;
    }
    setLoading(true);
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const dataset = parseCdmWorkbook(workbook, file);

      state.fileName = dataset.fileName;
      state.period = dataset.period;
      state.uploadedAt = nowLabel();
      state.comercial = dataset.comercial;
      state.coordinador = dataset.coordinador;
      state.dealers = dataset.dealers;
      state.dealerById = dataset.dealerById;
      state.backoffice = dataset.backoffice;
      state.monthKeys = dataset.monthKeys;
      state.monthLabels = dataset.monthLabels;
      state.portada = dataset.portada;
      state.activeDealerId = null;
      state.dealerOrigin = 'dealers';
      state.portfolioProduct = 'fib';
      state.dealerProduct = 'fib';
      state.filters = { q: '', subzona: '', municipio: '', huella: '', status: 'Activ' };
      state.sort = { key: 'id', dir: 1 };
      state.boFilters = { q: '', validity: 'valid', product: '', orderStatus: '', installStatus: '', subzona: '', from: '', to: '' };
      state.boSort = { key: 'insertDate', dir: -1 };
      state.analysis = {
        dim: 'subzona',
        product: 'fib',
        tableSort: { key: 'act', dir: -1 },
        rankingProduct: 'fib',
        rankingMetric: 'act',
        alertFilter: 'all',
        alertQuery: ''
      };
      destroyCharts();

      updateSidebar();
      populateFilters();
      resetFilterControls();
      ['navDashboard', 'navDealers', 'navEvolutivos', 'navRankings', 'navAlertas'].forEach((id) => {
        if ($(id)) $(id).disabled = false;
      });
      const navBo = $('navBackoffice');
      if (navBo) {
        navBo.disabled = !state.backoffice;
        navBo.title = state.backoffice ? '' : 'Este CDM no incluye la hoja Backoffice';
      }
      populateBackofficeFilters();
      resetBackofficeControls();
      if ($('evoDimSelect')) $('evoDimSelect').value = 'subzona';
      if ($('rankingMetric')) $('rankingMetric').value = 'act';
      if ($('alertSearch')) $('alertSearch').value = '';
      $('openCdmLabel').textContent = 'Cambiar CDM';

      updateNavAlertBadge();
      showView('dashboard');
      renderDashboard();
      renderDealersTable();
      showNotice(`CDM cargado: ${formatInt(activeDealers().length)} activos${state.period ? ' · CDM ' + state.period : ''}`, 'ok');
    } catch (err) {
      console.error(err);
      showNotice('No se pudo leer el CDM: ' + (err && err.message ? err.message : 'archivo no válido'), 'error');
    } finally {
      setLoading(false);
    }
  }

  function updateSidebar() {
    const pb = $('periodBadge');
    if (pb) {
      pb.textContent = state.period ? `CDM ${state.period}` : 'CDM cargado';
      pb.classList.toggle('hidden', state.dealers.length === 0);
    }
    const sf = $('sidebarFile');
    if (sf) {
      sf.textContent = state.fileName || '';
      sf.classList.toggle('hidden', !state.fileName);
    }
    const meta = $('topbarMeta');
    if (meta) {
      if (state.dealers.length === 0) {
        meta.textContent = '';
        meta.title = '';
      } else {
        const active = activeDealers().length;
        meta.textContent = `${state.comercial || 'Comercial'}${state.coordinador ? ' · ' + state.coordinador : ''} · ${active} activos · Importado ${state.uploadedAt}`;
        meta.title = state.fileName || '';
      }
    }
  }

  function uniqueSorted(arr) {
    return Array.from(new Set(arr.filter((v) => v != null && String(v).trim() !== '' && v !== 's/d')))
      .sort((a, b) => String(a).localeCompare(String(b), 'es'));
  }

  function fillSelect(id, values, placeholder) {
    const sel = $(id);
    if (!sel) return;
    sel.innerHTML = `<option value="">${escapeHtml(placeholder)}</option>` +
      values.map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
  }

  function populateFilters() {
    fillSelect('filterSubzona', uniqueSorted(state.dealers.map((d) => d.subzona)), 'Todas las subzonas');
    fillSelect('filterMunicipio', uniqueSorted(state.dealers.map((d) => d.municipio)), 'Todos los municipios');
    fillSelect('filterHuella', uniqueSorted(state.dealers.map((d) => d.huella)), 'Todas las huellas');
    const st = $('filterStatus');
    if (st) st.innerHTML = '<option value="Activ">Activos</option><option value="Inactiv">Inactivos</option><option value="">Todos</option>';
  }

  function resetFilterControls() {
    if ($('dealerSearch')) $('dealerSearch').value = '';
    if ($('filterSubzona')) $('filterSubzona').value = '';
    if ($('filterMunicipio')) $('filterMunicipio').value = '';
    if ($('filterHuella')) $('filterHuella').value = '';
    if ($('filterStatus')) $('filterStatus').value = 'Activ';
  }

  // ---------- Vistas ----------
  function showView(view) {
    state.currentView = view;
    const viewEls = {
      empty: 'emptyState',
      dashboard: 'dashboardView',
      dealers: 'dealersView',
      dealer: 'dealerView',
      evolutivos: 'evolutivosView',
      rankings: 'rankingsView',
      alertas: 'alertasView',
      backoffice: 'backofficeView',
      compare: 'compareView'
    };
    Object.keys(viewEls).forEach((key) => {
      const el = $(viewEls[key]);
      if (el) el.classList.toggle('hidden', key !== view);
    });
    let activeNav = null;
    if (view === 'dashboard') activeNav = 'navDashboard';
    else if (view === 'evolutivos') activeNav = 'navEvolutivos';
    else if (view === 'rankings') activeNav = 'navRankings';
    else if (view === 'alertas') activeNav = 'navAlertas';
    else if (view === 'backoffice') activeNav = 'navBackoffice';
    else if (view === 'compare') activeNav = 'navCompare';
    else if (view === 'dealers' || view === 'dealer') {
      if (view === 'dealer' && state.dealerOrigin === 'rankings') activeNav = 'navRankings';
      else if (view === 'dealer' && state.dealerOrigin === 'alertas') activeNav = 'navAlertas';
      else if (view === 'dealer' && state.dealerOrigin === 'backoffice') activeNav = 'navBackoffice';
      else activeNav = 'navDealers';
    }
    ['navDashboard', 'navDealers', 'navEvolutivos', 'navRankings', 'navAlertas', 'navBackoffice', 'navCompare'].forEach((id) => {
      const btn = $(id);
      if (btn) btn.classList.toggle('active', id === activeNav);
    });
    if (view === 'dashboard') $('topbarTitle').textContent = 'Portada';
    else if (view === 'dealers') $('topbarTitle').textContent = 'Cartera';
    else if (view === 'evolutivos') $('topbarTitle').textContent = 'Evolutivos';
    else if (view === 'rankings') $('topbarTitle').textContent = 'Rankings';
    else if (view === 'alertas') $('topbarTitle').textContent = 'Alertas';
    else if (view === 'backoffice') $('topbarTitle').textContent = 'Backoffice';
    else if (view === 'compare') $('topbarTitle').textContent = 'Comparar CDMs';
    else if (view === 'dealer') {
      const d = state.dealers.find((x) => x.id === state.activeDealerId);
      $('topbarTitle').textContent = d ? d.n : 'Distribuidor';
    } else if (view === 'empty') {
      $('topbarTitle').textContent = 'Portada';
    }
  }

  function openView(view) {
    if (view === 'compare') {
      state.activeDealerId = null;
      showView('compare');
      renderCompare();
      window.scrollTo({ top: 0 });
      return;
    }
    if (!state.dealers.length) return;
    state.activeDealerId = null;
    if (view === 'dashboard') {
      state.dealerOrigin = 'dealers';
      showView('dashboard');
      renderDashboard();
    } else if (view === 'dealers') {
      state.dealerOrigin = 'dealers';
      showView('dealers');
      renderDealersTable();
    } else if (view === 'evolutivos') {
      state.dealerOrigin = 'evolutivos';
      showView('evolutivos');
      renderEvolutivo();
    } else if (view === 'rankings') {
      state.dealerOrigin = 'rankings';
      showView('rankings');
      renderRankings();
    } else if (view === 'alertas') {
      state.dealerOrigin = 'alertas';
      showView('alertas');
      renderAlertas();
    } else if (view === 'backoffice') {
      state.dealerOrigin = 'backoffice';
      showView('backoffice');
      renderBackoffice();
    }
    window.scrollTo({ top: 0 });
  }

  // ---------- Portada / dashboard ----------
  function tabsHtml(selected) {
    return PRODUCT_ORDER.map((pk) =>
      `<button type="button" class="ptab${pk === selected ? ' active' : ''}" data-product="${pk}">${escapeHtml(PRODUCTS[pk].short)}</button>`
    ).join('');
  }

  function pctLevel(ratio) {
    if (typeof ratio !== 'number' || !Number.isFinite(ratio)) return '';
    const pct = ratio * 100;
    return pct >= 85 ? 'high' : pct >= 60 ? 'medium' : 'low';
  }

  function renderDashboard() {
    const active = activeDealers();
    const port = state.portada;
    const extra = port ? port.extra : {};

    $('dashboardHeader').innerHTML = `
      <div>
        <h1>Portada de la cartera</h1>
        <p>${escapeHtml(state.comercial || 'Comercial')}${state.coordinador ? ' · Coordinador: ' + escapeHtml(state.coordinador) : ''} · ${active.length} distribuidores activos${state.period ? ' · CDM ' + escapeHtml(state.period) : ''}${state.fileName ? ' · ' + escapeHtml(state.fileName) : ''}</p>
      </div>
      <button type="button" class="btn ghost" id="printDashboardBtn">Imprimir / PDF</button>`;

    const extraKeys = {
      fib: { ytd: 'fibYtd', cumpYtd: 'fibCumpYtd', vsMa: 'fibVsMa', vsLy: 'fibVsLy' },
      mov: { ytd: 'movYtd', cumpYtd: 'movCumpYtd', vsMa: 'movVsMa', vsLy: 'movVsLy' },
      p: { ytd: 'pYtd', cumpYtd: 'pCumpYtd', vsMa: 'pVsMa', vsLy: 'pVsLy' },
      tv: { ytd: 'tvYtd', cumpYtd: 'tvCumpYtd', vsMa: 'tvVsMa', vsLy: 'tvVsLy' }
    };

    $('productCards').innerHTML = PRODUCT_ORDER.map((pk) => {
      const info = PRODUCTS[pk];
      const pPort = port && port.products ? port.products[pk] : null;
      const act = sumActive((d) => d[pk].act);
      const proySum = sumActive((d) => d[pk].proy);
      const hasProy = active.some((d) => typeof d[pk].proy === 'number');
      const proy = pPort && typeof pPort.proy === 'number' ? pPort.proy : (hasProy ? proySum : null);
      const objSum = sumActive((d) => d[pk].obj);
      const hasObj = active.some((d) => typeof d[pk].obj === 'number');
      const obj = pPort && typeof pPort.obj === 'number' ? pPort.obj : (hasObj ? objSum : null);
      const cump = pPort && typeof pPort.cump === 'number' ? pPort.cump : (obj != null && obj > 0 && proy != null ? proy / obj : null);
      const keys = extraKeys[pk];
      const level = pctLevel(cump);
      return `<article class="product-card" style="--pc:${info.color}">
        <div class="pc-head">
          <span class="pc-dot"></span>
          <h3>${escapeHtml(info.label)}</h3>
          <span class="pc-cump${level ? ' lvl-' + level : ''}">${formatPct(cump)}</span>
        </div>
        <div class="pc-main"><span>Ventas actuales</span><strong>${formatInt(act)}</strong></div>
        <div class="pc-sub">
          <div><span>Proyección</span><b>${formatInt(proy)}</b></div>
          <div><span>Objetivo</span><b>${formatInt(obj)}</b></div>
        </div>
        <div class="pc-metrics">
          <div><span>YTD</span><b>${formatInt(extra[keys.ytd])}</b></div>
          <div><span>Cumpl. YTD</span><b>${formatPct(extra[keys.cumpYtd])}</b></div>
          <div><span>vs MA</span><b>${formatSignedPct(extra[keys.vsMa])}</b></div>
          <div><span>vs LY</span><b>${formatSignedPct(extra[keys.vsLy])}</b></div>
        </div>
      </article>`;
    }).join('');

    const bonosTotal = sumActive((d) => d.bonos);
    $('summaryStats').innerHTML = `
      <div class="stat-chip"><span>Dealers activos</span><strong>${formatInt(active.length)}</strong></div>
      <div class="stat-chip"><span>Bonos activados</span><strong>${formatInt(bonosTotal)}</strong></div>
      <div class="stat-chip"><span>Aperturas 3m</span><strong>${formatInt(extra.aperturas3m)}</strong></div>
      <div class="stat-chip"><span>Cierres 3m</span><strong>${formatInt(extra.cierres3m)}</strong></div>
      <div class="stat-chip"><span>Dealers efec. total 3m</span><strong>${formatInt(extra.efecTotal3m)}</strong></div>
      <div class="stat-chip"><span>Dealers efec. Fibra 3m</span><strong>${formatInt(extra.efecFibra3m)}</strong></div>`;

    renderDashboardAlertBanner();
    $('portfolioTabs').innerHTML = tabsHtml(state.portfolioProduct);
    renderPortfolioChart();
  }

  function renderDashboardAlertBanner() {
    const el = $('dashboardAlerts');
    if (!el) return;
    const data = globalAlertData();
    if (!data.counts.dealers) {
      el.className = 'dash-alert-banner ok';
      el.innerHTML = '<div class="dab-text"><strong>Sin avisos en distribuidores activos</strong><span>No hay ventas a cero con actividad previa, objetivos bajos ni bonos altos con Prepago bajo.</span></div>';
      return;
    }
    el.className = 'dash-alert-banner';
    el.innerHTML = `<div class="dab-text">
        <strong>${formatInt(data.counts.dealers)} dealers activos con avisos</strong>
        <span>${formatInt(data.counts.zero)} ventas a cero · ${formatInt(data.counts.low)} objetivo bajo · ${formatInt(data.counts.bonos)} bonos altos con Prepago bajo</span>
      </div>
      <button type="button" class="btn" id="dashAlertsBtn">Ver alertas →</button>`;
  }

  // ---------- Gráficas ----------
  function destroyCharts() {
    if (state.charts.portfolio) { try { state.charts.portfolio.destroy(); } catch (e) {} state.charts.portfolio = null; }
    if (state.charts.dealer) { try { state.charts.dealer.destroy(); } catch (e) {} state.charts.dealer = null; }
    if (state.charts.evo) { try { state.charts.evo.destroy(); } catch (e) {} state.charts.evo = null; }
    if (state.charts.compare) { try { state.charts.compare.destroy(); } catch (e) {} state.charts.compare = null; }
  }

  function chartAvailable() {
    return typeof Chart !== 'undefined';
  }

  function baseChartOptions() {
    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#001e4d',
          padding: 10,
          titleFont: { weight: '700' },
          displayColors: false
        }
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#64748b', font: { size: 11 }, maxRotation: 0, autoSkipPadding: 12 } },
        y: { beginAtZero: true, grid: { color: '#edf2f8' }, ticks: { color: '#64748b', font: { size: 11 }, precision: 0 } }
      }
    };
  }

  function sumMonthly(pk) {
    const active = activeDealers();
    return state.monthKeys.map((k, i) => {
      let total = 0;
      let has = false;
      for (const d of active) {
        const v = d[pk] && d[pk].hist ? d[pk].hist[i] : null;
        if (typeof v === 'number' && Number.isFinite(v)) { total += v; has = true; }
      }
      return has ? total : null;
    });
  }

  function renderPortfolioChart() {
    const canvas = $('portfolioChart');
    const emptyEl = $('portfolioChartEmpty');
    if (!canvas || !emptyEl) return;
    if (state.charts.portfolio) { try { state.charts.portfolio.destroy(); } catch (e) {} state.charts.portfolio = null; }
    const hasHist = state.monthKeys.length > 0;
    if (!hasHist || !chartAvailable()) {
      canvas.classList.add('hidden');
      emptyEl.textContent = hasHist ? 'No se ha podido cargar la librería de gráficas.' : 'Este Excel no incluye histórico mensual.';
      emptyEl.classList.remove('hidden');
      return;
    }
    canvas.classList.remove('hidden');
    emptyEl.classList.add('hidden');
    const info = PRODUCTS[state.portfolioProduct];
    const data = sumMonthly(state.portfolioProduct);
    const options = baseChartOptions();
    options.plugins.tooltip.callbacks = {
      label: (ctx) => `${info.label}: ${formatInt(ctx.parsed.y)}`
    };
    state.charts.portfolio = new Chart(canvas.getContext('2d'), {
      type: 'line',
      data: {
        labels: state.monthLabels,
        datasets: [{
          label: info.label,
          data: data,
          borderColor: info.color,
          backgroundColor: hexToRgba(info.color, 0.12),
          fill: true,
          tension: 0.25,
          borderWidth: 2.5,
          pointRadius: 2.5,
          pointHoverRadius: 4.5,
          pointBackgroundColor: info.color,
          spanGaps: true
        }]
      },
      options: options
    });
  }

  function renderDealerChart() {
    const d = state.dealers.find((x) => x.id === state.activeDealerId);
    const canvas = $('dealerChart');
    const emptyEl = $('dealerChartEmpty');
    if (!d || !canvas || !emptyEl) return;
    const pk = state.dealerProduct;
    const info = PRODUCTS[pk];
    $('dealerChartTitle').textContent = `Evolución mensual · ${info.label}`;
    $('dealerTabs').innerHTML = tabsHtml(pk);
    if (state.charts.dealer) { try { state.charts.dealer.destroy(); } catch (e) {} state.charts.dealer = null; }
    const hasHist = state.monthKeys.length > 0;
    if (!hasHist || !chartAvailable()) {
      canvas.classList.add('hidden');
      emptyEl.textContent = hasHist ? 'No se ha podido cargar la librería de gráficas.' : 'Este Excel no incluye histórico mensual.';
      emptyEl.classList.remove('hidden');
      return;
    }
    canvas.classList.remove('hidden');
    emptyEl.classList.add('hidden');
    const data = d[pk] && d[pk].hist ? d[pk].hist : state.monthKeys.map(() => null);
    const options = baseChartOptions();
    options.plugins.tooltip.callbacks = {
      label: (ctx) => `${info.label}: ${formatInt(ctx.parsed.y)}`
    };
    state.charts.dealer = new Chart(canvas.getContext('2d'), {
      type: 'line',
      data: {
        labels: state.monthLabels,
        datasets: [{
          label: info.label,
          data: data,
          borderColor: info.color,
          backgroundColor: hexToRgba(info.color, 0.12),
          fill: true,
          tension: 0.25,
          borderWidth: 2.5,
          pointRadius: 2.5,
          pointHoverRadius: 4.5,
          pointBackgroundColor: info.color,
          spanGaps: true
        }]
      },
      options: options
    });
  }

  // ---------- Evolutivos ----------
  function sortEvoGroups(groups) {
    const sort = state.analysis.tableSort;
    const getters = {
      label: (g) => String(g.label).toLowerCase(),
      dealers: (g) => g.dealers,
      act: (g) => (g.hasAct ? g.act : null),
      proy: (g) => (g.hasProy ? g.proy : null),
      obj: (g) => (g.hasObj ? g.obj : null),
      cump: (g) => g.cump,
      m1: (g) => (g.hasM1 ? g.m1 : null),
      varM1: (g) => g.varM1,
      m3: (g) => (g.hasM3 ? g.m3 : null),
      ly: (g) => (g.hasLy ? g.ly : null),
      varLy: (g) => g.varLy,
      share: (g) => g.share
    };
    const get = getters[sort.key] || getters.act;
    const dir = sort.dir;
    return groups.slice().sort((a, b) => {
      const va = get(a);
      const vb = get(b);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      let cmp;
      if (typeof va === 'number' && typeof vb === 'number') cmp = va - vb;
      else cmp = String(va).localeCompare(String(vb), 'es');
      return cmp * dir;
    });
  }

  function sumGroupField(groups, field, hasField) {
    let total = 0;
    let has = false;
    for (const g of groups) {
      if (g[hasField]) { total += g[field]; has = true; }
    }
    return { total: total, has: has };
  }

  function renderEvolutivo() {
    const dimKey = state.analysis.dim;
    const dim = DIMENSIONS[dimKey] || DIMENSIONS.subzona;
    const pk = state.analysis.product;
    const info = PRODUCTS[pk];
    const dimSelect = $('evoDimSelect');
    if (dimSelect) dimSelect.value = dimKey;
    $('evoProductTabs').innerHTML = tabsHtml(pk);
    $('evoSubtitle').textContent = `Evolución mensual agregada de los ${formatInt(activeDealers().length)} distribuidores activos · ${state.monthKeys.length ? state.monthKeys.length + ' meses disponibles' : 'sin histórico'}`;
    $('evoTitle').textContent = `Evolución mensual por ${dim.label.toLowerCase()} · ${info.label}`;
    $('evoChartSub').textContent = `Suma de ventas mensuales de distribuidores activos agrupados por ${dim.label.toLowerCase()}`;

    const groups = aggregateGroup(dimKey, pk);
    renderEvoChart(groups, pk, dim);
    renderEvoTable(groups, pk);
  }

  function renderEvoChart(groups, pk, dim) {
    const canvas = $('evoChart');
    const emptyEl = $('evoChartEmpty');
    if (!canvas || !emptyEl) return;
    if (state.charts.evo) { try { state.charts.evo.destroy(); } catch (e) {} state.charts.evo = null; }
    const hasHist = state.monthKeys.length > 0;
    const hasGroups = groups.length > 0;
    if (!hasHist || !hasGroups || !chartAvailable()) {
      canvas.classList.add('hidden');
      emptyEl.textContent = !hasHist
        ? 'Este Excel no incluye histórico mensual.'
        : (!chartAvailable() ? 'No se ha podido cargar la librería de gráficas.' : 'No hay datos para los filtros seleccionados.');
      emptyEl.classList.remove('hidden');
      return;
    }
    canvas.classList.remove('hidden');
    emptyEl.classList.add('hidden');

    let chartGroups = groups.slice().sort((a, b) => b.histTotal - a.histTotal);
    if (chartGroups.length > 9) {
      const top = chartGroups.slice(0, 8);
      const rest = chartGroups.slice(8);
      const otherHist = state.monthKeys.map((_, i) => {
        let total = 0;
        let has = false;
        for (const g of rest) {
          if (isNum(g.hist[i])) { total += g.hist[i]; has = true; }
        }
        return has ? total : null;
      });
      top.push({ label: `Otros (${rest.length})`, hist: otherHist });
      chartGroups = top;
    }

    const datasets = chartGroups.map((g, idx) => {
      const color = GROUP_COLORS[idx % GROUP_COLORS.length];
      return {
        label: g.label,
        data: g.hist,
        borderColor: color,
        backgroundColor: color,
        fill: false,
        tension: 0.25,
        borderWidth: 2.2,
        pointRadius: 2,
        pointHoverRadius: 4.5,
        pointBackgroundColor: color,
        spanGaps: true
      };
    });

    const options = baseChartOptions();
    options.plugins.tooltip.displayColors = true;
    options.plugins.tooltip.boxPadding = 3;
    options.plugins.legend = {
      display: true,
      position: 'bottom',
      labels: {
        usePointStyle: true,
        pointStyle: 'circle',
        boxWidth: 7,
        boxHeight: 7,
        padding: 14,
        color: '#334155',
        font: { size: 11.5, weight: '600' }
      }
    };
    options.plugins.tooltip.callbacks = {
      label: (ctx) => `${ctx.dataset.label}: ${formatInt(ctx.parsed.y)}`
    };
    state.charts.evo = new Chart(canvas.getContext('2d'), {
      type: 'line',
      data: { labels: state.monthLabels, datasets: datasets },
      options: options
    });
  }

  function renderEvoTable(groups, pk) {
    const body = $('evoTableBody');
    const foot = $('evoTableFoot');
    if (!body || !foot) return;
    const rows = sortEvoGroups(groups);
    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="12" class="rank-empty">No hay distribuidores activos para mostrar.</td></tr>';
      foot.innerHTML = '';
      return;
    }
    body.innerHTML = rows.map((g) => `<tr>
        <td class="cell-name">${escapeHtml(g.label)}</td>
        <td class="num">${formatInt(g.dealers)}</td>
        <td class="num">${g.hasAct ? formatInt(g.act) : '—'}</td>
        <td class="num">${g.hasProy ? formatInt(g.proy) : '—'}</td>
        <td class="num">${g.hasObj ? formatGoal(g.obj) : '—'}</td>
        <td class="num">${formatPct(g.cump)}</td>
        <td class="num">${g.hasM1 ? formatInt(g.m1) : '—'}</td>
        <td class="num ${varClass(g.varM1)}">${formatSignedPct(g.varM1)}</td>
        <td class="num">${g.hasM3 ? formatInt(g.m3) : '—'}</td>
        <td class="num">${g.hasLy ? formatInt(g.ly) : '—'}</td>
        <td class="num ${varClass(g.varLy)}">${formatSignedPct(g.varLy)}</td>
        <td class="num">${formatPct(g.share)}</td>
      </tr>`).join('');

    const act = sumGroupField(groups, 'act', 'hasAct');
    const proy = sumGroupField(groups, 'proy', 'hasProy');
    const obj = sumGroupField(groups, 'obj', 'hasObj');
    const m1 = sumGroupField(groups, 'm1', 'hasM1');
    const m3 = sumGroupField(groups, 'm3', 'hasM3');
    const ly = sumGroupField(groups, 'ly', 'hasLy');
    const dealers = groups.reduce((t, g) => t + g.dealers, 0);
    const totalCump = obj.has && obj.total > 0 && proy.has ? proy.total / obj.total : null;
    const totalVarM1 = m1.has && m1.total > 0 ? (act.total - m1.total) / m1.total : null;
    const totalVarLy = ly.has && ly.total > 0 ? (act.total - ly.total) / ly.total : null;
    foot.innerHTML = `<tr>
        <td>TOTAL CARTERA</td>
        <td class="num">${formatInt(dealers)}</td>
        <td class="num">${act.has ? formatInt(act.total) : '—'}</td>
        <td class="num">${proy.has ? formatInt(proy.total) : '—'}</td>
        <td class="num">${obj.has ? formatGoal(obj.total) : '—'}</td>
        <td class="num">${formatPct(totalCump)}</td>
        <td class="num">${m1.has ? formatInt(m1.total) : '—'}</td>
        <td class="num ${varClass(totalVarM1)}">${formatSignedPct(totalVarM1)}</td>
        <td class="num">${m3.has ? formatInt(m3.total) : '—'}</td>
        <td class="num">${ly.has ? formatInt(ly.total) : '—'}</td>
        <td class="num ${varClass(totalVarLy)}">${formatSignedPct(totalVarLy)}</td>
        <td class="num">${act.has ? '100,0 %' : '—'}</td>
      </tr>`;

    document.querySelectorAll('#evoTable thead th[data-evo-sort]').forEach((th) => {
      th.classList.remove('sort-asc', 'sort-desc');
      if (th.getAttribute('data-evo-sort') === state.analysis.tableSort.key) {
        th.classList.add(state.analysis.tableSort.dir === 1 ? 'sort-asc' : 'sort-desc');
      }
    });
  }

  // ---------- Rankings ----------
  function median(values) {
    if (!values.length) return null;
    const arr = values.slice().sort((a, b) => a - b);
    const mid = Math.floor(arr.length / 2);
    return arr.length % 2 ? arr[mid] : (arr[mid - 1] + arr[mid]) / 2;
  }

  function buildRankingRows(pk, metric) {
    const rows = [];
    for (const d of activeDealers()) {
      const p = d[pk] || {};
      let value = null;
      let sub = '';
      if (metric === 'act') {
        if (isNum(p.act)) value = p.act;
      } else if (metric === 'growthM1') {
        if (isNum(p.act) && isNum(p.m1) && p.m1 > 0) {
          value = (p.act - p.m1) / p.m1;
          sub = `M-1: ${formatInt(p.m1)}`;
        }
      } else if (metric === 'growthLy') {
        if (isNum(p.act) && isNum(p.ly) && p.ly > 0) {
          value = (p.act - p.ly) / p.ly;
          sub = `LY: ${formatInt(p.ly)}`;
        }
      } else if (metric === 'obj') {
        if (isNum(p.cump)) {
          value = p.cump;
          sub = `Proy ${formatInt(p.proy)} / Obj ${formatGoal(p.obj)}`;
        }
      }
      if (!isNum(value)) continue;
      rows.push({ dealer: d, value: value, sub: sub });
    }
    rows.sort((a, b) => {
      if (b.value !== a.value) return b.value - a.value;
      return a.dealer.n.localeCompare(b.dealer.n, 'es');
    });
    return rows;
  }

  function renderRankingSummary(rows, pk, metric) {
    const el = $('rankingSummary');
    if (!el) return;
    const chips = [];
    if (metric === 'act') {
      const total = rows.reduce((t, r) => t + r.value, 0);
      const withSales = rows.filter((r) => r.value > 0).length;
      const avg = rows.length ? total / rows.length : null;
      chips.push(['Dealers con dato', formatInt(rows.length)]);
      chips.push(['Total cartera', formatInt(total)]);
      chips.push(['Media por dealer', formatGoal(avg)]);
      chips.push(['Con ventas > 0', `${formatInt(withSales)} · ${formatPct(rows.length ? withSales / rows.length : null, 0)}`]);
    } else if (metric === 'growthM1' || metric === 'growthLy') {
      const field = metric === 'growthM1' ? 'm1' : 'ly';
      const label = metric === 'growthM1' ? 'M-1' : 'LY';
      const base = sumActive((d) => d[pk][field]);
      const totalAct = sumActive((d) => d[pk].act);
      const portfolioGrowth = base > 0 ? (totalAct - base) / base : null;
      const pos = rows.filter((r) => r.value > 0.0005).length;
      const neg = rows.filter((r) => r.value < -0.0005).length;
      chips.push([`Cartera vs ${label}`, formatSignedPct(portfolioGrowth)]);
      chips.push(['Dealers con dato', formatInt(rows.length)]);
      chips.push(['En positivo', `${formatInt(pos)} · ${formatPct(rows.length ? pos / rows.length : null, 0)}`]);
      chips.push(['En negativo', `${formatInt(neg)} · ${formatPct(rows.length ? neg / rows.length : null, 0)}`]);
    } else if (metric === 'obj') {
      const avg = rows.length ? rows.reduce((t, r) => t + r.value, 0) / rows.length : null;
      const ge100 = rows.filter((r) => r.value >= 1).length;
      const lt60 = rows.filter((r) => r.value < 0.6).length;
      chips.push(['Dealers con objetivo', formatInt(rows.length)]);
      chips.push(['Cumpl. medio', formatPct(avg)]);
      chips.push(['≥ 100 %', `${formatInt(ge100)} · ${formatPct(rows.length ? ge100 / rows.length : null, 0)}`]);
      chips.push(['< 60 %', `${formatInt(lt60)} · ${formatPct(rows.length ? lt60 / rows.length : null, 0)}`]);
    }
    el.innerHTML = chips.map((c) => `<div class="mini-stat"><span>${escapeHtml(c[0])}</span><strong>${escapeHtml(c[1])}</strong></div>`).join('');
  }

  function formatRankValue(metric, value) {
    if (metric === 'act') return formatInt(value);
    if (metric === 'obj') return formatPct(value, 1);
    return formatSignedPct(value);
  }

  function renderRankList(rows, metric, maxAbs) {
    if (!rows.length) return '<div class="rank-empty">No hay distribuidores con datos para esta métrica.</div>';
    return rows.map((r, idx) => {
      const d = r.dealer;
      const growth = metric === 'growthM1' || metric === 'growthLy';
      const valCls = growth ? varClass(r.value) : metric === 'obj' ? ('lvl-' + pctLevel(r.value)) : '';
      const width = r.value === 0 ? 0 : Math.max(3, Math.min(100, (Math.abs(r.value) / maxAbs) * 100));
      const subHtml = r.sub ? `<small>${escapeHtml(r.sub)}</small>` : '';
      return `<button type="button" class="rank-row${valCls ? ' ' + valCls : ''}" data-dealer-id="${escapeHtml(d.id)}">
        <span class="rank-pos">${idx + 1}</span>
        <span class="rank-main">
          <span class="rank-name" title="${escapeHtml(d.n)}">${escapeHtml(d.n)}</span>
          <span class="rank-meta">ID ${escapeHtml(d.id)} · ${escapeHtml(d.subzona)} · ${escapeHtml(d.municipio)}</span>
          <span class="rank-bar"><i style="width:${width.toFixed(1)}%"></i></span>
        </span>
        <span class="rank-val${valCls ? ' ' + valCls : ''}">${formatRankValue(metric, r.value)}${subHtml}</span>
      </button>`;
    }).join('');
  }

  function renderRankings() {
    const pk = state.analysis.rankingProduct;
    const metric = state.analysis.rankingMetric;
    const info = PRODUCTS[pk];
    const metricInfo = METRICS[metric] || METRICS.act;
    $('rankingTabs').innerHTML = tabsHtml(pk);
    const metricSelect = $('rankingMetric');
    if (metricSelect) metricSelect.value = metric;
    $('rankingSubtitle').textContent = `Top 10 y dealers a vigilar de ${info.label} según ${metricInfo.label.toLowerCase()}${state.period ? ' · CDM ' + state.period : ''}`;

    const rows = buildRankingRows(pk, metric);
    renderRankingSummary(rows, pk, metric);

    const top = rows.slice(0, 10);
    const bottom = rows.slice().sort((a, b) => {
      if (a.value !== b.value) return a.value - b.value;
      return a.dealer.n.localeCompare(b.dealer.n, 'es');
    }).slice(0, 10);
    const maxVal = rows.reduce((m, r) => Math.max(m, Math.abs(r.value)), 0);
    const maxAbs = metric === 'obj' ? Math.max(1, maxVal) : Math.max(maxVal, 1e-9);

    const topEl = $('rankingTop');
    const bottomEl = $('rankingBottom');
    const bottomPanel = $('rankingBottomPanel');
    const hideBottom = rows.length <= 10;
    if (bottomPanel) bottomPanel.classList.toggle('hidden', hideBottom);
    const grid = topEl ? topEl.closest('.rank-grid') : null;
    if (grid) grid.classList.toggle('single', hideBottom);

    if (!rows.length) {
      $('rankingTopSub').textContent = (metric === 'growthLy' && pk === 'tv')
        ? 'El CDM no incluye datos LY para TV.'
        : 'Sin datos para esta combinación de producto y métrica.';
      $('rankingBottomSub').textContent = '';
      topEl.innerHTML = renderRankList([], metric, maxAbs);
      bottomEl.innerHTML = '';
      return;
    }
    $('rankingTopSub').textContent = `${metricInfo.label} · mejores ${top.length} de ${rows.length} dealers con dato`;
    $('rankingBottomSub').textContent = `${metricInfo.label} · ${bottom.length} valores más bajos de ${rows.length} dealers con dato`;
    topEl.innerHTML = renderRankList(top, metric, maxAbs);
    bottomEl.innerHTML = hideBottom ? '' : renderRankList(bottom, metric, maxAbs);
  }

  // ---------- Alertas globales ----------
  function globalAlertData() {
    const items = [];
    const counts = { dealers: 0, zero: 0, low: 0, bonos: 0, total: 0 };
    let bonosRisk = 0;
    for (const d of activeDealers()) {
      const alerts = getDealerAlerts(d);
      if (!alerts.length) continue;
      items.push({ dealer: d, alerts: alerts });
      counts.dealers++;
      counts.total += alerts.length;
      alerts.forEach((a) => {
        if (counts[a.type] != null) counts[a.type]++;
        if (a.type === 'bonos' && isNum(d.bonos)) bonosRisk += d.bonos;
      });
    }
    return { items: items, counts: counts, bonosRisk: bonosRisk };
  }

  function updateNavAlertBadge() {
    const badge = $('navAlertCount');
    if (!badge) return;
    if (!state.dealers.length) {
      badge.classList.add('hidden');
      badge.textContent = '';
      return;
    }
    const count = globalAlertData().counts.dealers;
    badge.textContent = formatInt(count);
    badge.classList.toggle('hidden', count === 0);
  }

  function renderAlertZones(data) {
    const el = $('alertZones');
    if (!el) return;
    const zones = new Map();
    for (const d of activeDealers()) {
      const key = d.subzona && String(d.subzona).trim() ? String(d.subzona).trim() : 's/d';
      let z = zones.get(key);
      if (!z) {
        z = { key: key, label: displayDimValue(key), totalDealers: 0, affected: 0, zero: 0, low: 0, bonos: 0 };
        zones.set(key, z);
      }
      z.totalDealers++;
    }
    for (const item of data.items) {
      const key = item.dealer.subzona && String(item.dealer.subzona).trim() ? String(item.dealer.subzona).trim() : 's/d';
      let z = zones.get(key);
      if (!z) {
        z = { key: key, label: displayDimValue(key), totalDealers: 0, affected: 0, zero: 0, low: 0, bonos: 0 };
        zones.set(key, z);
      }
      z.affected++;
      item.alerts.forEach((a) => { if (z[a.type] != null) z[a.type]++; });
    }
    const list = Array.from(zones.values()).sort((a, b) => b.affected - a.affected || a.label.localeCompare(b.label, 'es'));
    if (!list.length) {
      el.innerHTML = '<div class="rank-empty">Sin datos de subzona.</div>';
      return;
    }
    el.innerHTML = list.map((z) => {
      const totalAlerts = z.zero + z.low + z.bonos;
      const seg = (cls, value) => (totalAlerts > 0 && value > 0 ? `<i class="${cls}" style="width:${((value / totalAlerts) * 100).toFixed(1)}%"></i>` : '');
      return `<div class="zone-row">
        <div class="zone-row-head">
          <span class="zone-name">${escapeHtml(z.label)}</span>
          <span class="zone-count">${formatInt(z.affected)} / ${formatInt(z.totalDealers)} dealers</span>
        </div>
        <div class="zone-bar">${seg('seg-zero', z.zero)}${seg('seg-low', z.low)}${seg('seg-bonos', z.bonos)}</div>
        <div class="zone-legend">Cero ${formatInt(z.zero)} · Obj. ${formatInt(z.low)} · Bonos ${formatInt(z.bonos)}</div>
      </div>`;
    }).join('');
  }

  function renderAlertas() {
    if (!state.dealers.length) return;
    const data = globalAlertData();
    const active = activeDealers();
    const counts = data.counts;
    const pctAffected = active.length ? counts.dealers / active.length : null;
    $('alertKpis').innerHTML = `
      <div class="alert-kpi kpi-dealers">
        <span>Dealers con avisos</span>
        <strong>${formatInt(counts.dealers)}</strong>
        <small>${formatInt(counts.total)} avisos · ${formatPct(pctAffected, 0)} de los activos</small>
      </div>
      <div class="alert-kpi kpi-zero">
        <span>Ventas a cero</span>
        <strong>${formatInt(counts.zero)}</strong>
        <small>ACT = 0 con M-1 &gt; 0</small>
      </div>
      <div class="alert-kpi kpi-low">
        <span>Objetivo bajo</span>
        <strong>${formatInt(counts.low)}</strong>
        <small>&lt; 60 % con proyección &gt; 0</small>
      </div>
      <div class="alert-kpi kpi-bonos">
        <span>Bonos altos / Prepago bajo</span>
        <strong>${formatInt(counts.bonos)}</strong>
        <small>${formatInt(data.bonosRisk)} bonos en esos dealers</small>
      </div>`;

    const filterDefs = [
      ['all', 'Todos', counts.dealers],
      ['zero', ALERT_TYPE_LABELS.zero, counts.zero],
      ['low', ALERT_TYPE_LABELS.low, counts.low],
      ['bonos', ALERT_TYPE_LABELS.bonos, counts.bonos]
    ];
    if (!filterDefs.some((f) => f[0] === state.analysis.alertFilter)) state.analysis.alertFilter = 'all';
    $('alertFilters').innerHTML = filterDefs.map((f) =>
      `<button type="button" class="filter-chip${state.analysis.alertFilter === f[0] ? ' active' : ''}" data-alert-filter="${f[0]}">${escapeHtml(f[1])} · ${formatInt(f[2])}</button>`
    ).join('');
    const searchInput = $('alertSearch');
    if (searchInput && searchInput.value !== state.analysis.alertQuery) searchInput.value = state.analysis.alertQuery;

    const list = filteredAlertItems(data);

    $('alertResultCount').textContent = `Mostrando ${formatInt(list.length)} de ${formatInt(data.items.length)} dealers activos con avisos · ${formatInt(active.length)} activos en cartera`;
    const listEl = $('alertList');
    if (!list.length) {
      listEl.innerHTML = `<div class="alert-empty">${data.items.length ? 'No hay avisos que coincidan con el filtro o la búsqueda.' : 'Sin avisos en los distribuidores activos.'}</div>`;
    } else {
      listEl.innerHTML = list.map((item) => {
        const d = item.dealer;
        const tags = item.alerts.map((a) => `<span class="alert-tag tag-${a.type}">${escapeHtml(a.label)}</span>`).join('');
        const details = item.alerts.map((a) =>
          `<div class="alert-detail-line"><span class="alert-detail-label">${escapeHtml(a.label)}:</span> ${escapeHtml(a.detail)}</div>`
        ).join('');
        return `<button type="button" class="alert-card" data-dealer-id="${escapeHtml(d.id)}">
          <div class="alert-card-head">
            <div>
              <div class="alert-card-name">${escapeHtml(d.n)}</div>
              <div class="alert-card-meta">ID ${escapeHtml(d.id)} · ${escapeHtml(displayDimValue(d.subzona))} · ${escapeHtml(displayDimValue(d.municipio))}${d.huella && d.huella !== 's/d' ? ' · ' + escapeHtml(d.huella) : ''}</div>
            </div>
            <div class="alert-tags">${tags}</div>
          </div>
          <div class="alert-card-detail">${details}</div>
        </button>`;
      }).join('');
    }
    renderAlertZones(data);
    renderBackofficeAlerts();
  }

  function filteredAlertItems(data) {
    const filter = state.analysis.alertFilter;
    const q = norm(state.analysis.alertQuery);
    return data.items.filter((item) => {
      if (filter !== 'all' && !item.alerts.some((a) => a.type === filter)) return false;
      if (q) {
        const d = item.dealer;
        const hay = norm(`${d.id} ${d.n} ${d.subzona} ${d.municipio} ${d.huella}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => b.alerts.length - a.alerts.length || a.dealer.n.localeCompare(b.dealer.n, 'es'));
  }

  // ---------- Backoffice ----------
  function populateBackofficeFilters() {
    const orders = state.backoffice ? state.backoffice.orders : [];
    const products = uniqueSorted(orders.map((o) => o.product)).filter((v) => v !== 's/d');
    fillSelect('boProduct', products, 'Todos los productos');
    fillSelect('boOrderStatus', uniqueSorted(orders.map((o) => o.orderStatus)), 'Todos los estados');
    const iSel = $('boInstallStatus');
    if (iSel) {
      const values = uniqueSorted(orders.map((o) => o.installStatus));
      let html = '<option value="">Todas las instalaciones</option>' +
        values.map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
      if (orders.some((o) => !o.installStatus)) html += '<option value="__none__">Sin estado</option>';
      iSel.innerHTML = html;
    }
    fillSelect('boSubzona', uniqueSorted(state.dealers.map((d) => d.subzona)), 'Todas las subzonas');
  }

  function resetBackofficeControls() {
    const defaults = {
      boSearch: '', boValidity: 'valid', boProduct: '', boOrderStatus: '',
      boInstallStatus: '', boSubzona: '', boDateFrom: '', boDateTo: ''
    };
    Object.keys(defaults).forEach((id) => {
      const el = $(id);
      if (el) el.value = defaults[id];
    });
  }

  function backofficeStats(orders) {
    const s = { total: orders.length, validated: 0, unvalidated: 0, finished: 0, pending: 0, failed: 0, excluded: 0, avgDays: null };
    let sumDays = 0;
    let nDays = 0;
    for (const o of orders) {
      if (!o.isValid) s.excluded++;
      const os = norm(o.orderStatus);
      const ins = norm(o.installStatus);
      if (os === 'validated') s.validated++;
      if (os === 'new' || os === 'incomplete') s.unvalidated++;
      if (ins.includes('finished')) s.finished++;
      else if (ins.includes('failed')) s.failed++;
      else if (ins.includes('pending') || ins === 'scheduled') s.pending++;
      if (o.daysToValidation != null) { sumDays += o.daysToValidation; nDays++; }
    }
    if (nDays) s.avgDays = sumDays / nDays;
    return s;
  }

  function orderStatusClass(status) {
    const n = norm(status);
    if (n === 'validated') return 'pill-active';
    if (n === 'cancelled') return 'pill-danger';
    if (n === 'incomplete') return 'pill-warn';
    if (n === 'new') return 'pill-info';
    return 'pill-inactive';
  }

  function installStatusClass(status) {
    const n = norm(status);
    if (!n) return 'pill-inactive';
    if (n.includes('finished')) return 'pill-active';
    if (n.includes('failed')) return 'pill-danger';
    if (n.includes('pending') || n.includes('scheduled')) return 'pill-warn';
    return 'pill-inactive';
  }

  function orderFlagsHtml(o) {
    let html = '';
    if (o.isDuplicate) html += ' <span class="pill pill-danger">Duplicado</span>';
    if (o.noCancelado === false && !/cancel/i.test(o.orderStatus)) html += ' <span class="pill pill-danger">Excluido</span>';
    return html;
  }

  function filteredSortedOrders() {
    const all = state.backoffice ? state.backoffice.orders : [];
    const f = state.boFilters;
    const q = norm(f.q);
    const list = all.filter((o) => {
      if (f.validity === 'valid' && !o.isValid) return false;
      if (f.product && o.product !== f.product) return false;
      if (f.orderStatus && o.orderStatus !== f.orderStatus) return false;
      if (f.installStatus) {
        if (f.installStatus === '__none__') { if (o.installStatus) return false; }
        else if (o.installStatus !== f.installStatus) return false;
      }
      if (f.subzona && o.subzona !== f.subzona) return false;
      if (f.from || f.to) {
        if (!o.insertIso) return false;
        if (f.from && o.insertIso < f.from) return false;
        if (f.to && o.insertIso > f.to) return false;
      }
      if (q) {
        const hay = norm(`${o.orderId} ${o.dealerId} ${o.dealerName} ${o.product} ${o.packageTemplate} ${o.coverageAddress} ${o.postal} ${o.subzona} ${o.municipio} ${o.orderStatus} ${o.installStatus}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const dir = state.boSort.dir;
    const getters = {
      orderId: (o) => Number(o.orderId) || 0,
      insertDate: (o) => o.insertIso || '',
      dealer: (o) => norm(o.dealerName),
      subzona: (o) => norm(o.subzona),
      product: (o) => norm(o.product),
      orderStatus: (o) => norm(o.orderStatus),
      installStatus: (o) => norm(o.installStatus),
      validationDate: (o) => o.validationIso || '',
      days: (o) => (o.daysToValidation == null ? -1 : o.daysToValidation),
      package: (o) => norm(o.packageTemplate)
    };
    const get = getters[state.boSort.key] || getters.insertDate;
    return list.slice().sort((a, b) => {
      const va = get(a);
      const vb = get(b);
      let cmp;
      if (typeof va === 'number' && typeof vb === 'number') cmp = va - vb;
      else cmp = String(va).localeCompare(String(vb), 'es');
      if (cmp === 0) cmp = String(a.orderId).localeCompare(String(b.orderId), 'es');
      return cmp * dir;
    });
  }

  function renderBackoffice() {
    if (!state.backoffice) return;
    const all = state.backoffice.orders;
    const validCount = all.filter((o) => o.isValid).length;
    $('backofficeSubtitle').textContent = `Pedidos e instalaciones del CDM${state.period ? ' · CDM ' + state.period : ''} · ${formatInt(all.length)} pedidos en la hoja (${formatInt(validCount)} válidos)`;
    const list = filteredSortedOrders();
    const stats = backofficeStats(list);
    $('boKpis').innerHTML = `
      <div class="stat-chip"><span>Pedidos</span><strong>${formatInt(stats.total)}</strong><small>de ${formatInt(all.length)} en la hoja</small></div>
      <div class="stat-chip"><span>Validados</span><strong>${formatInt(stats.validated)}</strong><small>${formatPct(stats.total ? stats.validated / stats.total : null, 0)} · ${formatInt(stats.unvalidated)} sin validar</small></div>
      <div class="stat-chip"><span>Instalados</span><strong>${formatInt(stats.finished)}</strong><small>${formatPct(stats.total ? stats.finished / stats.total : null, 0)} de los pedidos</small></div>
      <div class="stat-chip"><span>Pendientes inst.</span><strong>${formatInt(stats.pending)}</strong><small>Scheduled / TE Pending</small></div>
      <div class="stat-chip"><span>Fallidos</span><strong>${formatInt(stats.failed)}</strong><small>Failed Installation</small></div>
      <div class="stat-chip"><span>Tiempo medio validación</span><strong>${formatDays(stats.avgDays)}</strong><small>Alta → validación</small></div>`;

    $('boCount').textContent = `Mostrando ${formatInt(list.length)} de ${formatInt(all.length)} pedidos · ${formatInt(validCount)} válidos (sin duplicados ni cancelados)`;
    const body = $('boTableBody');
    if (!list.length) {
      body.innerHTML = '<tr><td colspan="10" class="rank-empty">No hay pedidos que coincidan con los filtros.</td></tr>';
    } else {
      body.innerHTML = list.map((o) => {
        const dealer = state.dealerById.get(String(o.dealerId));
        return `<tr data-dealer-id="${escapeHtml(dealer ? dealer.id : o.dealerId)}" class="${o.isValid ? '' : 'excluded-row'}">
          <td class="cell-id">${escapeHtml(o.orderId)}</td>
          <td class="num">${escapeHtml(o.insertLabel || '—')}</td>
          <td class="cell-name" title="${escapeHtml(o.dealerName)}">
            <div>${escapeHtml(dealer ? dealer.n : o.dealerName)}</div>
            <div class="cell-sub">ID ${escapeHtml(o.dealerId || '—')}</div>
          </td>
          <td>${escapeHtml(displayDimValue(o.subzona))}</td>
          <td>${escapeHtml(o.product)}</td>
          <td><span class="pill ${orderStatusClass(o.orderStatus)}">${escapeHtml(o.orderStatus)}</span>${orderFlagsHtml(o)}</td>
          <td>${o.installStatus ? `<span class="pill ${installStatusClass(o.installStatus)}">${escapeHtml(o.installStatus)}</span>` : '<span class="muted">—</span>'}</td>
          <td class="num">${escapeHtml(o.validationLabel || '—')}</td>
          <td class="num">${o.daysToValidation == null ? '—' : formatInt(o.daysToValidation)}</td>
          <td title="${escapeHtml(o.packageTemplate || '')}">${escapeHtml(o.packageTemplate || '—')}</td>
        </tr>`;
      }).join('');
    }
    document.querySelectorAll('#boTable thead th[data-bo-sort]').forEach((th) => {
      th.classList.remove('sort-asc', 'sort-desc');
      if (th.getAttribute('data-bo-sort') === state.boSort.key) {
        th.classList.add(state.boSort.dir === 1 ? 'sort-asc' : 'sort-desc');
      }
    });
  }

  function renderDealerBackoffice(d) {
    const el = $('dealerBackoffice');
    if (!el) return;
    if (!state.backoffice) {
      el.classList.add('hidden');
      el.innerHTML = '';
      return;
    }
    const all = state.backoffice.orders.filter((o) => String(o.dealerId) === String(d.id));
    if (!all.length) {
      el.classList.add('hidden');
      el.innerHTML = '';
      return;
    }
    const valid = all.filter((o) => o.isValid);
    const stats = backofficeStats(valid);
    const sorted = all.slice().sort((a, b) =>
      String(b.insertIso || '').localeCompare(String(a.insertIso || '')) ||
      String(b.orderId).localeCompare(String(a.orderId), 'es')
    );
    el.innerHTML = `<div class="panel-head">
        <div>
          <h3>Backoffice · pedidos</h3>
          <p class="panel-sub">${formatInt(valid.length)} pedido(s) válido(s)${all.length !== valid.length ? ' · ' + formatInt(all.length - valid.length) + ' excluido(s)' : ''}</p>
        </div>
        <div class="bo-mini-stats">
          <span>Validados <b>${formatInt(stats.validated)}</b></span>
          <span>Instalados <b>${formatInt(stats.finished)}</b></span>
          <span>Pendientes <b>${formatInt(stats.pending)}</b></span>
          <span>Fallidos <b>${formatInt(stats.failed)}</b></span>
        </div>
      </div>
      <div class="table-wrap table-wrap-auto">
        <table class="data-table bo-dealer-table">
          <thead><tr>
            <th>Pedido</th><th>Fecha</th><th>Producto</th><th>Estado pedido</th>
            <th>Instalación</th><th>Validación</th><th class="num">Días</th><th>Paquete</th>
          </tr></thead>
          <tbody>${sorted.map((o) => `<tr class="${o.isValid ? '' : 'excluded-row'}">
            <td class="cell-id">${escapeHtml(o.orderId)}</td>
            <td>${escapeHtml(o.insertLabel || '—')}</td>
            <td>${escapeHtml(o.product)}</td>
            <td><span class="pill ${orderStatusClass(o.orderStatus)}">${escapeHtml(o.orderStatus)}</span>${orderFlagsHtml(o)}</td>
            <td>${o.installStatus ? `<span class="pill ${installStatusClass(o.installStatus)}">${escapeHtml(o.installStatus)}</span>` : '<span class="muted">—</span>'}</td>
            <td>${escapeHtml(o.validationLabel || '—')}</td>
            <td class="num">${o.daysToValidation == null ? '—' : formatInt(o.daysToValidation)}</td>
            <td>${escapeHtml(o.packageTemplate || '—')}</td>
          </tr>`).join('')}</tbody>
        </table>
      </div>`;
    el.classList.remove('hidden');
  }

  function renderBackofficeAlerts() {
    const el = $('alertBackoffice');
    if (!el) return;
    if (!state.backoffice) {
      el.classList.add('hidden');
      el.innerHTML = '';
      return;
    }
    const valid = state.backoffice.orders.filter((o) => o.isValid);
    const unvalidated = valid.filter((o) => ['new', 'incomplete'].includes(norm(o.orderStatus)));
    const pending = valid.filter((o) => {
      const n = norm(o.installStatus);
      return n === 'scheduled' || n.includes('pending');
    });
    const failed = valid.filter((o) => norm(o.installStatus).includes('failed'));
    if (!unvalidated.length && !pending.length && !failed.length) {
      el.classList.add('hidden');
      el.innerHTML = '';
      return;
    }
    const card = (title, sub, items) => {
      const links = items.slice(0, 12).map((o) =>
        `<button type="button" class="bo-order-link" data-dealer-id="${escapeHtml(o.dealerId)}">
          <b>${escapeHtml(o.orderId)}</b>
          <span>${escapeHtml(o.dealerName)} · ${escapeHtml(o.insertLabel || '')}</span>
        </button>`
      ).join('');
      const more = items.length > 12 ? `<div class="panel-sub">+${formatInt(items.length - 12)} más</div>` : '';
      return `<div class="bo-alert-card">
        <div class="bo-alert-card-head">
          <span class="bo-alert-count">${formatInt(items.length)}</span>
          <span class="bo-alert-card-title">${escapeHtml(title)}</span>
        </div>
        <p class="bo-alert-card-sub">${escapeHtml(sub)}</p>
        <div class="bo-order-links">${links || '<span class="muted">Sin pedidos</span>'}${more}</div>
      </div>`;
    };
    el.innerHTML = `<div class="panel-head">
        <div>
          <h3>Avisos de Backoffice</h3>
          <p class="panel-sub">Pedidos válidos que requieren seguimiento</p>
        </div>
      </div>
      <div class="bo-alert-grid">
        ${card('Pedidos sin validar', 'Estado New o Incomplete', unvalidated)}
        ${card('Pendientes de instalación', 'Scheduled o TE Pending', pending)}
        ${card('Instalaciones fallidas', 'Failed Installation', failed)}
      </div>`;
    el.classList.remove('hidden');
  }

  // ---------- Exportaciones CSV ----------
  function csvEscape(v) {
    const s = String(v == null ? '' : v);
    return /[;"\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function downloadCsv(filename, rows) {
    const csv = '\uFEFF' + rows.map((r) => r.map(csvEscape).join(';')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function fileStamp() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
  }

  function csvPct(ratio) {
    return isNum(ratio) ? (ratio * 100).toFixed(1).replace('.', ',') : '';
  }

  function csvRaw(v) {
    return v == null ? '' : v;
  }

  function exportDealersCsv() {
    const { list, alertCounts } = filteredSortedDealers();
    const rows = [['ID', 'Distribuidor', 'CP', 'Subzona', 'Municipio', 'Huella', 'Estado', 'Categoria Fibra', 'Categoria Prepago', 'Fibra', 'Pospago', 'Prepago', 'TV', 'Bonos', 'Avisos']];
    list.forEach((d) => rows.push([
      d.id, d.n, d.cp, d.subzona, d.municipio, d.huella, d.status, d.cat_f, d.cat_p,
      csvRaw(d.fib.act), csvRaw(d.mov.act), csvRaw(d.p.act), csvRaw(d.tv.act),
      csvRaw(d.bonos), alertCounts.get(d.id) || 0
    ]));
    downloadCsv(`CDM_Cartera_${fileStamp()}.csv`, rows);
    showNotice(`Exportados ${formatInt(list.length)} distribuidores a CSV`, 'ok');
  }

  function exportEvoCsv() {
    const dimKey = state.analysis.dim;
    const dim = DIMENSIONS[dimKey] || DIMENSIONS.subzona;
    const pk = state.analysis.product;
    const groups = aggregateGroup(dimKey, pk);
    const sorted = sortEvoGroups(groups);
    const rows = [['Grupo', 'Dealers', 'ACT', 'Proyeccion', 'Objetivo', '% Objetivo', 'M-1', 'Var M-1 %', 'M-3', 'LY', 'Var LY %', 'Cuota %']];
    sorted.forEach((g) => rows.push([
      g.label, g.dealers,
      g.hasAct ? g.act : '', g.hasProy ? g.proy : '', g.hasObj ? g.obj : '',
      csvPct(g.cump), g.hasM1 ? g.m1 : '', csvPct(g.varM1),
      g.hasM3 ? g.m3 : '', g.hasLy ? g.ly : '', csvPct(g.varLy), csvPct(g.share)
    ]));
    const act = sumGroupField(groups, 'act', 'hasAct');
    const proy = sumGroupField(groups, 'proy', 'hasProy');
    const obj = sumGroupField(groups, 'obj', 'hasObj');
    const m1 = sumGroupField(groups, 'm1', 'hasM1');
    const m3 = sumGroupField(groups, 'm3', 'hasM3');
    const ly = sumGroupField(groups, 'ly', 'hasLy');
    const dealers = groups.reduce((t, g) => t + g.dealers, 0);
    const totalCump = obj.has && obj.total > 0 && proy.has ? proy.total / obj.total : null;
    const totalVarM1 = m1.has && m1.total > 0 ? (act.total - m1.total) / m1.total : null;
    const totalVarLy = ly.has && ly.total > 0 ? (act.total - ly.total) / ly.total : null;
    rows.push([
      'TOTAL CARTERA', dealers,
      act.has ? act.total : '', proy.has ? proy.total : '', obj.has ? obj.total : '',
      csvPct(totalCump), m1.has ? m1.total : '', csvPct(totalVarM1),
      m3.has ? m3.total : '', ly.has ? ly.total : '', csvPct(totalVarLy), act.has ? '100,0' : ''
    ]);
    downloadCsv(`CDM_Evolutivo_${dimKey}_${pk}_${fileStamp()}.csv`, rows);
    showNotice(`Exportado evolutivo de ${dim.label} · ${PRODUCTS[pk].label}`, 'ok');
  }

  function exportRankingsCsv() {
    const pk = state.analysis.rankingProduct;
    const metric = state.analysis.rankingMetric;
    const metricInfo = METRICS[metric] || METRICS.act;
    const rows = buildRankingRows(pk, metric);
    const out = [['Posicion', 'ID', 'Distribuidor', 'Subzona', 'Municipio', 'Metrica', 'Valor', 'Detalle']];
    rows.forEach((r, i) => out.push([
      i + 1, r.dealer.id, r.dealer.n, r.dealer.subzona, r.dealer.municipio,
      metricInfo.label, metric === 'act' ? r.value : csvPct(r.value), r.sub
    ]));
    downloadCsv(`CDM_Ranking_${state.analysis.rankingProduct}_${metric}_${fileStamp()}.csv`, out);
    showNotice(`Exportados ${formatInt(rows.length)} dealers del ranking`, 'ok');
  }

  function exportAlertsCsv() {
    const data = globalAlertData();
    const list = filteredAlertItems(data);
    const out = [['ID', 'Distribuidor', 'Subzona', 'Municipio', 'Huella', 'Avisos', 'Detalle']];
    list.forEach((item) => out.push([
      item.dealer.id, item.dealer.n, item.dealer.subzona, item.dealer.municipio, item.dealer.huella,
      item.alerts.map((a) => a.label).join(' | '),
      item.alerts.map((a) => a.label + ': ' + a.detail).join(' | ')
    ]));
    downloadCsv(`CDM_Alertas_${fileStamp()}.csv`, out);
    showNotice(`Exportados ${formatInt(list.length)} dealers con avisos`, 'ok');
  }

  function exportBackofficeCsv() {
    if (!state.backoffice) return;
    const list = filteredSortedOrders();
    const out = [['Pedido', 'Fecha alta', 'Validacion', 'Dias hasta validacion', 'Dealer ID', 'Dealer', 'Subzona', 'Municipio', 'Producto', 'Estado pedido', 'Estado instalacion', 'Paquete', 'Direccion', 'CP', 'Valido']];
    list.forEach((o) => out.push([
      o.orderId, o.insertLabel, o.validationLabel, csvRaw(o.daysToValidation),
      o.dealerId, o.dealerName, displayDimValue(o.subzona), displayDimValue(o.municipio),
      o.product, o.orderStatus, o.installStatus, o.packageTemplate, o.coverageAddress,
      o.postal, o.isValid ? 'Si' : 'No'
    ]));
    downloadCsv(`CDM_Backoffice_${fileStamp()}.csv`, out);
    showNotice(`Exportados ${formatInt(list.length)} pedidos a CSV`, 'ok');
  }

  // ---------- Comparar CDMs ----------
  function formatSignedInt(v) {
    if (!isNum(v)) return '—';
    const r = Math.round(v);
    return (r > 0 ? '+' : '') + formatInt(r);
  }

  function compareAct(d, pk) {
    return d && d[pk] && isNum(d[pk].act) ? d[pk].act : 0;
  }

  function compareActive(ds) {
    return ds ? ds.dealers.filter(isActive) : [];
  }

  function populateCompareFilters() {
    const datasets = [state.compare.a, state.compare.b].filter(Boolean);
    const dealers = [];
    datasets.forEach((ds) => ds.dealers.forEach((d) => dealers.push(d)));
    fillSelect('compareSubzona', uniqueSorted(dealers.map((d) => d.subzona)), 'Todas las subzonas');
    fillSelect('compareHuella', uniqueSorted(dealers.map((d) => d.huella)), 'Todas las huellas');
  }

  function resetCompareControls() {
    state.compare.filters = { q: '', subzona: '', huella: '', change: '' };
    [['compareSearch', ''], ['compareSubzona', ''], ['compareHuella', ''], ['compareChange', '']].forEach((pair) => {
      const el = $(pair[0]);
      if (el) el.value = pair[1];
    });
  }

  function isCurrentMonthDataset(ds) {
    if (!ds || !ds.periodDate) return false;
    const now = new Date();
    return ds.periodDate.getFullYear() === now.getFullYear() && ds.periodDate.getMonth() === now.getMonth();
  }

  function updateCompareFileCards() {
    const defs = [
      { slot: 'a', card: 'compareCardA', name: 'compareNameA', meta: 'compareMetaA', empty: 'Selecciona un CDM cerrado.' },
      { slot: 'b', card: 'compareCardB', name: 'compareNameB', meta: 'compareMetaB', empty: 'Selecciona un CDM cerrado.' }
    ];
    defs.forEach((def) => {
      const ds = state.compare[def.slot];
      const card = $(def.card);
      if (!card) return;
      if (!ds) {
        card.classList.remove('loaded', 'warn');
        $(def.name).textContent = 'Sin cargar';
        $(def.meta).textContent = def.empty;
        return;
      }
      const current = isCurrentMonthDataset(ds);
      card.classList.add('loaded');
      card.classList.toggle('warn', current);
      $(def.name).textContent = ds.fileName || 'CDM cargado';
      $(def.meta).textContent = `${ds.period || 'Periodo ?'} · ${formatInt(compareActive(ds).length)} activos · ${formatInt(ds.dealers.length)} dealers${current ? ' · ⚠ CDM del mes en curso' : ''}`;
    });
  }

  async function loadCompareFile(slot, file) {
    if (!file) return;
    if (!/\.(xlsx|xls)$/i.test(file.name)) {
      showNotice('Selecciona un archivo Excel (.xlsx o .xls).', 'error');
      return;
    }
    if (typeof XLSX === 'undefined') {
      showNotice('No se ha cargado el lector de Excel (assets/vendor/xlsx.full.min.js).', 'error');
      return;
    }
    setLoading(true);
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const dataset = parseCdmWorkbook(workbook, file);
      state.compare[slot] = dataset;
      populateCompareFilters();
      resetCompareControls();
      renderCompare();
      showNotice(`CDM ${slot === 'a' ? '1' : '2'} cargado: ${dataset.period || dataset.fileName}`, 'ok');
    } catch (err) {
      console.error(err);
      showNotice('No se pudo leer el CDM: ' + (err && err.message ? err.message : 'archivo no válido'), 'error');
    } finally {
      setLoading(false);
    }
  }

  function buildCompareGroupRows(dimKey, pk) {
    const a = state.compare.a;
    const b = state.compare.b;
    if (!a || !b) return [];
    const dim = DIMENSIONS[dimKey] || DIMENSIONS.subzona;
    const map = new Map();
    const add = (ds, side) => {
      for (const d of compareActive(ds)) {
        const raw = dim.get(d);
        const key = raw == null || String(raw).trim() === '' ? 's/d' : String(raw).trim();
        let g = map.get(key);
        if (!g) {
          g = { key: key, label: displayDimValue(key), dealersA: 0, dealersB: 0, actA: 0, actB: 0 };
          map.set(key, g);
        }
        if (side === 'A') {
          g.dealersA++;
          g.actA += compareAct(d, pk);
        } else {
          g.dealersB++;
          g.actB += compareAct(d, pk);
        }
      }
    };
    add(a, 'A');
    add(b, 'B');
    return Array.from(map.values()).map((g) => {
      const delta = g.actB - g.actA;
      return Object.assign({}, g, { delta: delta, var: g.actA > 0 ? delta / g.actA : null });
    });
  }

  function buildCompareDealerRows(pk) {
    const a = state.compare.a;
    const b = state.compare.b;
    if (!a || !b) return [];
    const ids = new Set([...a.dealerById.keys(), ...b.dealerById.keys()]);
    const rows = [];
    for (const id of ids) {
      const dA = a.dealerById.get(id);
      const dB = b.dealerById.get(id);
      const activeA = !!dA && isActive(dA);
      const activeB = !!dB && isActive(dB);
      const prev = compareAct(dA, pk);
      const curr = compareAct(dB, pk);
      if (!activeA && !activeB && prev === 0 && curr === 0) continue;
      const meta = dB || dA;
      const delta = curr - prev;
      const varPct = prev > 0 ? delta / prev : null;
      let statusKey = 'igual';
      let statusLabel = 'Igual';
      let statusClass = 'pill-inactive';
      if (!dA) {
        statusKey = 'nuevo'; statusLabel = 'Nuevo'; statusClass = 'pill-info';
      } else if (!dB) {
        statusKey = 'salida'; statusLabel = 'Sale'; statusClass = 'pill-danger';
      } else if (prev === 0 && curr > 0) {
        statusKey = 'nuevo'; statusLabel = 'Nuevo'; statusClass = 'pill-info';
      } else if (prev > 0 && curr === 0) {
        statusKey = 'perdido'; statusLabel = 'Cae a 0'; statusClass = 'pill-danger';
      } else if (delta > 0) {
        statusKey = 'sube'; statusLabel = 'Sube'; statusClass = 'pill-active';
      } else if (delta < 0) {
        statusKey = 'baja'; statusLabel = 'Baja'; statusClass = 'pill-danger';
      }
      rows.push({
        id: id,
        n: meta.n,
        subzona: meta.subzona,
        municipio: meta.municipio,
        huella: meta.huella,
        prev: prev,
        curr: curr,
        delta: delta,
        var: varPct,
        statusKey: statusKey,
        statusLabel: statusLabel,
        statusClass: statusClass
      });
    }
    return rows;
  }

  function sortCompareRows(rows, sort, getters) {
    const get = getters[sort.key] || Object.values(getters)[0];
    const dir = sort.dir;
    return rows.slice().sort((a, b) => {
      const va = get(a);
      const vb = get(b);
      const aMissing = va == null || (typeof va === 'number' && !Number.isFinite(va));
      const bMissing = vb == null || (typeof vb === 'number' && !Number.isFinite(vb));
      if (aMissing && bMissing) return 0;
      if (aMissing) return 1;
      if (bMissing) return -1;
      let cmp;
      if (typeof va === 'number' && typeof vb === 'number') cmp = va - vb;
      else cmp = String(va).localeCompare(String(vb), 'es');
      return cmp * dir;
    });
  }

  function renderCompareChart(groupRows, pk, dim, labelA, labelB) {
    const canvas = $('compareChart');
    const emptyEl = $('compareChartEmpty');
    if (!canvas || !emptyEl) return;
    if (state.charts.compare) { try { state.charts.compare.destroy(); } catch (e) {} state.charts.compare = null; }
    if (!groupRows.length || !chartAvailable()) {
      canvas.classList.add('hidden');
      emptyEl.textContent = !chartAvailable() ? 'No se ha podido cargar la librería de gráficas.' : 'Sin datos para comparar.';
      emptyEl.classList.remove('hidden');
      return;
    }
    canvas.classList.remove('hidden');
    emptyEl.classList.add('hidden');
    const topRows = groupRows.slice()
      .sort((a, b) => Math.max(b.actA, b.actB) - Math.max(a.actA, a.actB))
      .slice(0, 10);
    const info = PRODUCTS[pk];
    const options = baseChartOptions();
    options.plugins.tooltip.displayColors = true;
    options.plugins.tooltip.boxPadding = 3;
    options.plugins.legend = {
      display: true,
      position: 'bottom',
      labels: {
        usePointStyle: true,
        pointStyle: 'rectRounded',
        boxWidth: 10,
        boxHeight: 10,
        padding: 14,
        color: '#334155',
        font: { size: 11.5, weight: '600' }
      }
    };
    options.plugins.tooltip.callbacks = {
      label: (ctx) => `${ctx.dataset.label}: ${formatInt(ctx.parsed.y)}`
    };
    state.charts.compare = new Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: topRows.map((r) => r.label),
        datasets: [
          {
            label: `CDM 1 (${labelA})`,
            data: topRows.map((r) => r.actA),
            backgroundColor: '#94a3b8',
            borderRadius: 5,
            maxBarThickness: 34
          },
          {
            label: `CDM 2 (${labelB})`,
            data: topRows.map((r) => r.actB),
            backgroundColor: info.color,
            borderRadius: 5,
            maxBarThickness: 34
          }
        ]
      },
      options: options
    });
  }

  function renderCompareAlerts() {
    const panel = $('compareAlertsPanel');
    const grid = $('compareAlertsGrid');
    if (!panel || !grid) return;
    const a = state.compare.a;
    const b = state.compare.b;
    if (!a || !b) { panel.classList.add('hidden'); return; }
    const collect = (ds) => {
      const map = new Map();
      for (const d of compareActive(ds)) {
        for (const alert of getDealerAlerts(d)) {
          map.set(`${d.id}|${alert.type}`, { id: d.id, n: d.n, type: alert.type, label: alert.label, detail: alert.detail });
        }
      }
      return map;
    };
    const mapA = collect(a);
    const mapB = collect(b);
    const nuevos = [];
    const resueltos = [];
    mapB.forEach((v, k) => { if (!mapA.has(k)) nuevos.push(v); });
    mapA.forEach((v, k) => { if (!mapB.has(k)) resueltos.push(v); });
    const col = (title, items) => {
      const shown = items.slice(0, 40);
      const more = items.length > shown.length ? `<li class="muted">+${formatInt(items.length - shown.length)} avisos más</li>` : '';
      const lis = shown.map((x) => `<li><strong>${escapeHtml(x.n)}</strong> · ${escapeHtml(x.label)}: ${escapeHtml(x.detail)}</li>`).join('');
      return `<div class="compare-alert-col">
        <h4><b>${formatInt(items.length)}</b> ${escapeHtml(title)}</h4>
        <ul>${lis || '<li class="muted">Sin avisos</li>'}${more}</ul>
      </div>`;
    };
    grid.innerHTML = col('Avisos nuevos en el CDM 2', nuevos) + col('Avisos resueltos respecto al CDM 1', resueltos);
    panel.classList.remove('hidden');
  }

  function renderCompareBackoffice() {
    const panel = $('compareBackofficePanel');
    const body = $('compareBackofficeBody');
    if (!panel || !body) return;
    const a = state.compare.a;
    const b = state.compare.b;
    if (!a || !b || !a.backoffice || !b.backoffice) {
      panel.classList.add('hidden');
      body.innerHTML = '';
      return;
    }
    const statsFor = (ds) => backofficeStats(ds.backoffice.orders.filter((o) => o.isValid));
    const sa = statsFor(a);
    const sb = statsFor(b);
    const metrics = [
      ['Pedidos válidos', sa.total, sb.total, 'int'],
      ['Validados', sa.validated, sb.validated, 'int'],
      ['Instalados', sa.finished, sb.finished, 'int'],
      ['Pendientes de instalación', sa.pending, sb.pending, 'int'],
      ['Fallidos', sa.failed, sb.failed, 'int'],
      ['Tiempo medio validación (días)', sa.avgDays, sb.avgDays, 'days']
    ];
    body.innerHTML = metrics.map((m) => {
      const va = m[1], vb = m[2], kind = m[3];
      const delta = isNum(va) && isNum(vb) ? vb - va : null;
      const fmt = (v) => kind === 'days' ? formatDays(v) : (v == null ? '—' : formatInt(v));
      const deltaTxt = delta == null ? '—' : (kind === 'days'
        ? (delta > 0 ? '+' : '') + formatGoal(delta) + ' días'
        : formatSignedInt(delta));
      const cls = delta != null && delta !== 0 ? (delta > 0 ? 'var-pos' : 'var-neg') : '';
      return `<tr>
        <td>${escapeHtml(m[0])}</td>
        <td class="num">${fmt(va)}</td>
        <td class="num">${fmt(vb)}</td>
        <td class="num ${cls}">${deltaTxt}</td>
      </tr>`;
    }).join('');
    panel.classList.remove('hidden');
  }

  function renderCompare() {
    updateCompareFileCards();
    const a = state.compare.a;
    const b = state.compare.b;
    const hasBoth = !!(a && b);
    $('compareEmpty').classList.toggle('hidden', hasBoth);
    $('compareContent').classList.toggle('hidden', !hasBoth);
    if (!hasBoth) {
      if (state.charts.compare) { try { state.charts.compare.destroy(); } catch (e) {} state.charts.compare = null; }
      const msg = (!a && !b)
        ? 'Carga el CDM 1 (más antiguo) y el CDM 2 (más reciente) para ver la comparativa. Ambos archivos se leen solo en este equipo y no se suben a ningún sitio.'
        : (!a ? 'Falta cargar el CDM 1 (más antiguo).' : 'Falta cargar el CDM 2 (más reciente).') + ' Ambos archivos se leen solo en este equipo y no se suben a ningún sitio.';
      $('compareEmpty').textContent = msg;
      return;
    }

    const pk = state.compare.product;
    const dimKey = state.compare.dim;
    const dim = DIMENSIONS[dimKey] || DIMENSIONS.subzona;
    const info = PRODUCTS[pk];
    const labelA = a.period || a.fileName || 'Anterior';
    const labelB = b.period || b.fileName || 'Actual';
    $('compareProductTabs').innerHTML = tabsHtml(pk);
    if ($('compareDimSelect')) $('compareDimSelect').value = dimKey;

    const activeA = compareActive(a);
    const activeB = compareActive(b);
    const actA = activeA.reduce((t, d) => t + compareAct(d, pk), 0);
    const actB = activeB.reduce((t, d) => t + compareAct(d, pk), 0);
    const delta = actB - actA;
    const varPct = actA > 0 ? delta / actA : null;
    const idsA = new Set(activeA.map((d) => String(d.id)));
    const idsB = new Set(activeB.map((d) => String(d.id)));
    let nuevos = 0;
    let salidas = 0;
    idsB.forEach((id) => { if (!idsA.has(id)) nuevos++; });
    idsA.forEach((id) => { if (!idsB.has(id)) salidas++; });
    const deltaClass = delta > 0 ? 'var-pos' : delta < 0 ? 'var-neg' : '';
    $('compareKpis').innerHTML = `
      <div class="stat-chip"><span>ACT CDM 1 · ${escapeHtml(labelA)}</span><strong>${formatInt(actA)}</strong><small>${formatInt(activeA.length)} dealers activos</small></div>
      <div class="stat-chip"><span>ACT CDM 2 · ${escapeHtml(labelB)}</span><strong>${formatInt(actB)}</strong><small>${formatInt(activeB.length)} dealers activos</small></div>
      <div class="stat-chip"><span>Diferencia</span><strong class="${deltaClass}">${formatSignedInt(delta)}</strong><small>${escapeHtml(info.label)}</small></div>
      <div class="stat-chip"><span>Variación</span><strong class="${deltaClass}">${formatSignedPct(varPct)}</strong><small>${escapeHtml(info.label)}</small></div>
      <div class="stat-chip"><span>Dealers activos</span><strong>${formatInt(activeA.length)} → ${formatInt(activeB.length)}</strong><small>${formatSignedInt(activeB.length - activeA.length)} dealers</small></div>
      <div class="stat-chip"><span>Altas / salidas</span><strong>+${formatInt(nuevos)} / -${formatInt(salidas)}</strong><small>Dealers activos nuevos / que salen</small></div>`;

    // Chart + group table
    const groupRows = buildCompareGroupRows(dimKey, pk);
    $('compareChartTitle').textContent = `Comparativa por ${dim.label.toLowerCase()} · ${info.label}`;
    $('compareChartSub').textContent = `${labelA} vs ${labelB} · ACT de distribuidores activos`;
    $('compareGroupTitle').textContent = `Comparativa por ${dim.label.toLowerCase()} · ${info.label}`;
    renderCompareChart(groupRows, pk, dim, labelA, labelB);
    const sortedGroups = sortCompareRows(groupRows, state.compare.groupSort, {
      label: (g) => String(g.label).toLowerCase(),
      dealersA: (g) => g.dealersA,
      dealersB: (g) => g.dealersB,
      actA: (g) => g.actA,
      actB: (g) => g.actB,
      delta: (g) => g.delta,
      var: (g) => g['var']
    });
    const groupBody = $('compareGroupBody');
    if (!sortedGroups.length) {
      groupBody.innerHTML = '<tr><td colspan="7" class="rank-empty">No hay datos para comparar.</td></tr>';
    } else {
      groupBody.innerHTML = sortedGroups.map((g) => {
        const cls = g.delta > 0 ? 'var-pos' : g.delta < 0 ? 'var-neg' : '';
        return `<tr>
          <td class="cell-name">${escapeHtml(g.label)}</td>
          <td class="num">${formatInt(g.dealersA)}</td>
          <td class="num">${formatInt(g.dealersB)}</td>
          <td class="num">${formatInt(g.actA)}</td>
          <td class="num">${formatInt(g.actB)}</td>
          <td class="num ${cls}">${formatSignedInt(g.delta)}</td>
          <td class="num ${cls}">${formatSignedPct(g.var)}</td>
        </tr>`;
      }).join('');
    }
    document.querySelectorAll('#compareGroupTable thead th[data-cmpg-sort]').forEach((th) => {
      th.classList.remove('sort-asc', 'sort-desc');
      if (th.getAttribute('data-cmpg-sort') === state.compare.groupSort.key) {
        th.classList.add(state.compare.groupSort.dir === 1 ? 'sort-asc' : 'sort-desc');
      }
    });

    // Dealer comparison
    const allDealerRows = buildCompareDealerRows(pk);
    const f = state.compare.filters;
    const q = norm(f.q);
    const filtered = allDealerRows.filter((r) => {
      if (f.subzona && r.subzona !== f.subzona) return false;
      if (f.huella && r.huella !== f.huella) return false;
      if (q && !norm(`${r.id} ${r.n} ${r.subzona} ${r.municipio}`).includes(q)) return false;
      if (f.change === 'suben' && !(r.delta > 0)) return false;
      if (f.change === 'bajan' && !(r.delta < 0)) return false;
      if (f.change === 'nuevos' && r.statusKey !== 'nuevo') return false;
      if (f.change === 'salidas' && !['salida', 'perdido'].includes(r.statusKey)) return false;
      return true;
    });
    const sortedDealers = sortCompareRows(filtered, state.compare.dealerSort, {
      id: (r) => Number(r.id) || 0,
      n: (r) => norm(r.n),
      subzona: (r) => norm(r.subzona),
      municipio: (r) => norm(r.municipio),
      prev: (r) => r.prev,
      curr: (r) => r.curr,
      delta: (r) => r.delta,
      var: (r) => r['var'],
      status: (r) => r.statusLabel
    });
    $('compareDealerTitle').textContent = `Comparativa por dealer · ${info.label}`;
    $('compareDealerCount').textContent = `Mostrando ${formatInt(sortedDealers.length)} de ${formatInt(allDealerRows.length)} dealers comparables · ${labelA} → ${labelB}`;
    const dealerBody = $('compareDealerBody');
    if (!sortedDealers.length) {
      dealerBody.innerHTML = '<tr><td colspan="9" class="rank-empty">No hay dealers que coincidan con los filtros.</td></tr>';
    } else {
      dealerBody.innerHTML = sortedDealers.map((r) => {
        const cls = r.delta > 0 ? 'var-pos' : r.delta < 0 ? 'var-neg' : '';
        return `<tr>
          <td class="cell-id">${escapeHtml(r.id)}</td>
          <td class="cell-name" title="${escapeHtml(r.n)}">${escapeHtml(r.n)}</td>
          <td>${escapeHtml(displayDimValue(r.subzona))}</td>
          <td>${escapeHtml(displayDimValue(r.municipio))}</td>
          <td class="num">${formatInt(r.prev)}</td>
          <td class="num">${formatInt(r.curr)}</td>
          <td class="num ${cls}">${formatSignedInt(r.delta)}</td>
          <td class="num ${cls}">${formatSignedPct(r.var)}</td>
          <td class="num"><span class="pill ${r.statusClass}">${escapeHtml(r.statusLabel)}</span></td>
        </tr>`;
      }).join('');
    }
    document.querySelectorAll('#compareDealerTable thead th[data-cmpd-sort]').forEach((th) => {
      th.classList.remove('sort-asc', 'sort-desc');
      if (th.getAttribute('data-cmpd-sort') === state.compare.dealerSort.key) {
        th.classList.add(state.compare.dealerSort.dir === 1 ? 'sort-asc' : 'sort-desc');
      }
    });

    renderCompareAlerts();
    renderCompareBackoffice();
  }

  function exportCompareCsv() {
    const a = state.compare.a;
    const b = state.compare.b;
    if (!a || !b) {
      showNotice('Carga los dos CDM para exportar la comparativa.', 'error');
      return;
    }
    const pk = state.compare.product;
    const labelA = a.period || a.fileName;
    const labelB = b.period || b.fileName;
    const all = buildCompareDealerRows(pk);
    const f = state.compare.filters;
    const q = norm(f.q);
    const filtered = all.filter((r) => {
      if (f.subzona && r.subzona !== f.subzona) return false;
      if (f.huella && r.huella !== f.huella) return false;
      if (q && !norm(`${r.id} ${r.n} ${r.subzona} ${r.municipio}`).includes(q)) return false;
      if (f.change === 'suben' && !(r.delta > 0)) return false;
      if (f.change === 'bajan' && !(r.delta < 0)) return false;
      if (f.change === 'nuevos' && r.statusKey !== 'nuevo') return false;
      if (f.change === 'salidas' && !['salida', 'perdido'].includes(r.statusKey)) return false;
      return true;
    });
    const sorted = sortCompareRows(filtered, state.compare.dealerSort, {
      id: (r) => Number(r.id) || 0,
      n: (r) => norm(r.n),
      subzona: (r) => norm(r.subzona),
      municipio: (r) => norm(r.municipio),
      prev: (r) => r.prev,
      curr: (r) => r.curr,
      delta: (r) => r.delta,
      var: (r) => r['var'],
      status: (r) => r.statusLabel
    });
    const rows = [[
      'ID', 'Distribuidor', 'Subzona', 'Municipio', 'ACT CDM 1 (' + labelA + ')',
      'ACT CDM 2 (' + labelB + ')', 'Diferencia', 'Var %', 'Estado'
    ]];
    sorted.forEach((r) => rows.push([
      r.id, r.n, displayDimValue(r.subzona), displayDimValue(r.municipio),
      r.prev, r.curr, r.delta, csvPct(r['var']), r.statusLabel
    ]));
    downloadCsv(`CDM_Comparativa_${pk}_${fileStamp()}.csv`, rows);
    showNotice(`Exportados ${formatInt(sorted.length)} dealers de la comparativa`, 'ok');
  }

  // ---------- Cartera (tabla) ----------
  function filteredSortedDealers() {
    const f = state.filters;
    const q = norm(f.q);
    const list = state.dealers.filter((d) => {
      if (f.status === 'Activ' && !isActive(d)) return false;
      if (f.status === 'Inactiv' && isActive(d)) return false;
      if (f.subzona && d.subzona !== f.subzona) return false;
      if (f.municipio && d.municipio !== f.municipio) return false;
      if (f.huella && d.huella !== f.huella) return false;
      if (q) {
        const hay = norm(`${d.id} ${d.n} ${d.cp} ${d.subzona} ${d.municipio} ${d.huella}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const alertCounts = new Map();
    list.forEach((d) => alertCounts.set(d.id, getDealerAlerts(d).length));
    const key = state.sort.key;
    const dir = state.sort.dir;
    const getVal = {
      id: (d) => Number(d.id) || 0,
      n: (d) => norm(d.n),
      z: (d) => norm(d.subzona),
      m: (d) => norm(d.municipio),
      h: (d) => norm(d.huella),
      status: (d) => (isActive(d) ? 0 : 1),
      fib: (d) => d.fib.act == null ? -1 : d.fib.act,
      mov: (d) => d.mov.act == null ? -1 : d.mov.act,
      p: (d) => d.p.act == null ? -1 : d.p.act,
      tv: (d) => d.tv.act == null ? -1 : d.tv.act,
      bonos: (d) => d.bonos == null ? -1 : d.bonos,
      alerts: (d) => alertCounts.get(d.id) || 0
    }[key] || ((d) => norm(d.n));
    const sorted = list.slice().sort((a, b) => {
      const va = getVal(a), vb = getVal(b);
      const cmp = (typeof va === 'number' && typeof vb === 'number')
        ? va - vb
        : String(va).localeCompare(String(vb), 'es');
      return cmp * dir;
    });
    return { list: sorted, alertCounts: alertCounts };
  }

  function renderDealersTable() {
    const body = $('dealersBody');
    if (!body) return;
    const { list, alertCounts } = filteredSortedDealers();
    const activeCount = activeDealers().length;
    $('dealersCount').textContent = `Mostrando ${list.length} de ${state.dealers.length} distribuidores · ${activeCount} activos`;

    body.innerHTML = list.map((d) => {
      const alerts = alertCounts.get(d.id) || 0;
      return `<tr data-dealer-id="${escapeHtml(d.id)}">
        <td class="cell-id">${escapeHtml(d.id)}</td>
        <td class="cell-name" title="${escapeHtml(d.n)}">${escapeHtml(d.n)}</td>
        <td>${escapeHtml(d.subzona)}</td>
        <td>${escapeHtml(d.municipio)}</td>
        <td>${escapeHtml(d.huella)}</td>
        <td><span class="pill ${isActive(d) ? 'pill-active' : 'pill-inactive'}">${escapeHtml(d.status || '—')}</span></td>
        <td class="num ${zeroClass(d, 'fib')}">${formatInt(d.fib.act)}</td>
        <td class="num ${zeroClass(d, 'mov')}">${formatInt(d.mov.act)}</td>
        <td class="num ${zeroClass(d, 'p')}">${formatInt(d.p.act)}</td>
        <td class="num ${zeroClass(d, 'tv')}">${formatInt(d.tv.act)}</td>
        <td class="num">${d.bonos == null ? '—' : formatInt(d.bonos)}</td>
        <td class="alerts-cell">${alerts ? '<span class="alert-dot" title="Tiene avisos"></span> ' + alerts : ''}</td>
      </tr>`;
    }).join('');

    document.querySelectorAll('#dealersTable thead th[data-sort]').forEach((th) => {
      th.classList.remove('sort-asc', 'sort-desc');
      if (th.getAttribute('data-sort') === state.sort.key) {
        th.classList.add(state.sort.dir === 1 ? 'sort-asc' : 'sort-desc');
      }
    });
  }

  // ---------- Ficha del dealer ----------
  function openDealer(id, origin) {
    const d = state.dealers.find((x) => x.id === id);
    if (!d) return;
    state.activeDealerId = id;
    state.dealerOrigin = origin || 'dealers';
    state.dealerProduct = 'fib';
    renderDealerDetail(d);
    showView('dealer');
    renderDealerChart();
    window.scrollTo({ top: 0 });
  }

  function backFromDealer() {
    const origin = state.dealerOrigin || 'dealers';
    state.activeDealerId = null;
    openView(origin);
  }

  function renderDealerDetail(d) {
    const backLabels = {
      dealers: '← Volver a la cartera',
      rankings: '← Volver a rankings',
      alertas: '← Volver a alertas',
      backoffice: '← Volver a Backoffice'
    };
    const backBtn = $('backToDealers');
    if (backBtn) backBtn.textContent = backLabels[state.dealerOrigin] || backLabels.dealers;
    $('detailId').textContent = 'ID ' + d.id;
    const alerts = getDealerAlerts(d);
    const act = isActive(d);
    const badges = [];
    badges.push(`<span class="badge ${act ? 'badge-ok' : 'badge-muted'}">${escapeHtml(d.status || '—')}</span>`);
    badges.push(`<span class="badge ${d.f_acc ? 'badge-ok' : 'badge-muted'}">${d.f_acc ? 'Fibra habilitada' : 'Sin acceso Fibra'}</span>`);
    if (d.huella && d.huella !== 's/d') badges.push(`<span class="badge">${escapeHtml(d.huella)}</span>`);
    if (d.cat_f) badges.push(`<span class="badge">Fibra ${escapeHtml(d.cat_f)}</span>`);
    if (d.cat_p) badges.push(`<span class="badge">Prepago ${escapeHtml(d.cat_p)}</span>`);
    if (d.ff) badges.push(`<span class="badge">Alta ${escapeHtml(d.ff)}</span>`);
    if (d.franquicia) badges.push(`<span class="badge">${escapeHtml(d.franquicia)}</span>`);

    $('dealerHeader').innerHTML = `
      <h1>${escapeHtml(d.n)}</h1>
      <p class="dealer-loc">${escapeHtml(d.cp)} · ${escapeHtml(d.subzona)} (${escapeHtml(d.municipio)})${d.provincia ? ' · ' + escapeHtml(d.provincia) : ''}</p>
      <div class="badges">${badges.join('')}</div>
      <div class="dealer-quick">
        <div><span>Bonos activados</span><strong>${d.bonos == null ? '—' : formatInt(d.bonos)}</strong></div>
        <div><span>Avisos</span><strong>${alerts.length}</strong></div>
      </div>`;

    const alertsBox = $('dealerAlerts');
    if (alerts.length) {
      alertsBox.innerHTML = `<div class="dealer-alerts-title"><span aria-hidden="true">⚠️</span><span>Avisos</span></div>
        <ul>${alerts.map((a) => `<li><strong>${escapeHtml(a.label)}:</strong> ${escapeHtml(a.detail)}</li>`).join('')}</ul>`;
      alertsBox.classList.remove('hidden');
    } else {
      alertsBox.innerHTML = '';
      alertsBox.classList.add('hidden');
    }
    renderDealerBackoffice(d);

    $('dealerProducts').innerHTML = PRODUCT_ORDER.map((pk) => {
      const p = d[pk] || {};
      const info = PRODUCTS[pk];
      let objPill = '';
      if (typeof p.obj === 'number' && p.obj > 0 && typeof p.cump === 'number' && Number.isFinite(p.cump)) {
        const level = pctLevel(p.cump);
        objPill = `<span class="obj-pill${level ? ' lvl-' + level : ''}">Objetivo ${formatGoal(p.obj)} · ${Math.round(p.cump * 100).toLocaleString('es-ES')} %</span>`;
      }
      const cell = (k, v, cls) => `<div class="dp-cell${cls ? ' ' + cls : ''}"><span class="k">${k}</span><span class="v">${v}</span></div>`;
      const pct = (typeof p.cump === 'number' && Number.isFinite(p.cump)) ? Math.round(p.cump * 100).toLocaleString('es-ES') + ' %' : '—';
      return `<article class="dealer-product" style="--pc:${info.color}">
        <div class="dp-head">
          <div class="dp-title"><span class="pc-dot"></span>${escapeHtml(info.label)}</div>
          ${objPill}
        </div>
        <div class="dp-grid">
          ${cell('ACT', formatInt(p.act), zeroClass(d, pk))}
          ${cell('PROY', formatInt(p.proy))}
          ${cell('Objetivo', formatInt(p.obj))}
          ${cell('% Obj.', pct)}
          ${cell('M-1', formatInt(p.m1))}
          ${cell('M-2', formatInt(p.m2))}
          ${cell('M-3', formatInt(p.m3))}
          ${cell('LY', formatInt(p.ly))}
        </div>
      </article>`;
    }).join('');
  }

  // ---------- Eventos ----------
  function bindEvents() {
    const fileInput = $('cdmFileInput');
    if (fileInput) {
      fileInput.addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        if (f) loadFile(f);
        e.target.value = '';
      });
    }

    $('navDashboard').addEventListener('click', () => openView('dashboard'));
    $('navDealers').addEventListener('click', () => openView('dealers'));
    $('navEvolutivos').addEventListener('click', () => openView('evolutivos'));
    $('navRankings').addEventListener('click', () => openView('rankings'));
    $('navAlertas').addEventListener('click', () => openView('alertas'));
    $('navBackoffice').addEventListener('click', () => openView('backoffice'));
    $('navCompare').addEventListener('click', () => openView('compare'));
    $('backToDealers').addEventListener('click', backFromDealer);

    const printDealerBtn = $('printDealerBtn');
    if (printDealerBtn) printDealerBtn.addEventListener('click', () => window.print());
    const dashboardHeader = $('dashboardHeader');
    if (dashboardHeader) {
      dashboardHeader.addEventListener('click', (e) => {
        if (e.target.closest('#printDashboardBtn')) window.print();
      });
    }

    const dashAlerts = $('dashboardAlerts');
    if (dashAlerts) {
      dashAlerts.addEventListener('click', (e) => {
        if (e.target.closest('#dashAlertsBtn')) openView('alertas');
      });
    }

    // Evolutivos
    const evoDim = $('evoDimSelect');
    if (evoDim) {
      evoDim.addEventListener('change', (e) => {
        state.analysis.dim = e.target.value;
        state.analysis.tableSort = { key: 'act', dir: -1 };
        renderEvolutivo();
      });
    }
    const evoProductTabs = $('evoProductTabs');
    if (evoProductTabs) {
      evoProductTabs.addEventListener('click', (e) => {
        const b = e.target.closest('[data-product]');
        if (!b) return;
        state.analysis.product = b.getAttribute('data-product');
        renderEvolutivo();
      });
    }
    const evoTable = $('evoTable');
    if (evoTable) {
      evoTable.addEventListener('click', (e) => {
        const th = e.target.closest('thead th[data-evo-sort]');
        if (!th) return;
        const key = th.getAttribute('data-evo-sort');
        if (state.analysis.tableSort.key === key) {
          state.analysis.tableSort.dir *= -1;
        } else {
          state.analysis.tableSort.key = key;
          state.analysis.tableSort.dir = ['label', 'dealers'].includes(key) ? 1 : -1;
        }
        renderEvolutivo();
      });
    }

    // Rankings
    const rankingTabs = $('rankingTabs');
    if (rankingTabs) {
      rankingTabs.addEventListener('click', (e) => {
        const b = e.target.closest('[data-product]');
        if (!b) return;
        state.analysis.rankingProduct = b.getAttribute('data-product');
        renderRankings();
      });
    }
    const rankingMetric = $('rankingMetric');
    if (rankingMetric) {
      rankingMetric.addEventListener('change', (e) => {
        state.analysis.rankingMetric = e.target.value;
        renderRankings();
      });
    }
    ['rankingTop', 'rankingBottom'].forEach((id) => {
      const el = $(id);
      if (!el) return;
      el.addEventListener('click', (e) => {
        const row = e.target.closest('[data-dealer-id]');
        if (row) openDealer(row.getAttribute('data-dealer-id'), 'rankings');
      });
    });

    // Alertas globales
    const alertFilters = $('alertFilters');
    if (alertFilters) {
      alertFilters.addEventListener('click', (e) => {
        const chip = e.target.closest('[data-alert-filter]');
        if (!chip) return;
        state.analysis.alertFilter = chip.getAttribute('data-alert-filter');
        renderAlertas();
      });
    }
    const alertSearch = $('alertSearch');
    if (alertSearch) {
      alertSearch.addEventListener('input', (e) => {
        state.analysis.alertQuery = e.target.value;
        renderAlertas();
      });
    }
    const alertList = $('alertList');
    if (alertList) {
      alertList.addEventListener('click', (e) => {
        const card = e.target.closest('[data-dealer-id]');
        if (card) openDealer(card.getAttribute('data-dealer-id'), 'alertas');
      });
    }
    const alertBackoffice = $('alertBackoffice');
    if (alertBackoffice) {
      alertBackoffice.addEventListener('click', (e) => {
        const link = e.target.closest('[data-dealer-id]');
        if (link) openDealer(link.getAttribute('data-dealer-id'), 'alertas');
      });
    }

    // Backoffice
    const boSearch = $('boSearch');
    if (boSearch) {
      boSearch.addEventListener('input', (e) => {
        state.boFilters.q = e.target.value;
        renderBackoffice();
      });
    }
    const boFilterMap = {
      boValidity: 'validity', boProduct: 'product', boOrderStatus: 'orderStatus',
      boInstallStatus: 'installStatus', boSubzona: 'subzona', boDateFrom: 'from', boDateTo: 'to'
    };
    Object.keys(boFilterMap).forEach((id) => {
      const el = $(id);
      if (!el) return;
      el.addEventListener('change', (e) => {
        const key = boFilterMap[id];
        state.boFilters[key] = e.target.value;
        if (key === 'orderStatus' && norm(e.target.value) === 'cancelled' && state.boFilters.validity === 'valid') {
          state.boFilters.validity = 'all';
          const validitySelect = $('boValidity');
          if (validitySelect) validitySelect.value = 'all';
        }
        if (key === 'validity' && e.target.value === 'valid' && norm(state.boFilters.orderStatus) === 'cancelled') {
          state.boFilters.orderStatus = '';
          const statusSelect = $('boOrderStatus');
          if (statusSelect) statusSelect.value = '';
        }
        renderBackoffice();
      });
    });
    const boClear = $('boClearFilters');
    if (boClear) {
      boClear.addEventListener('click', () => {
        state.boFilters = { q: '', validity: 'valid', product: '', orderStatus: '', installStatus: '', subzona: '', from: '', to: '' };
        resetBackofficeControls();
        renderBackoffice();
      });
    }
    document.querySelectorAll('#boTable thead th[data-bo-sort]').forEach((th) => {
      th.addEventListener('click', () => {
        const key = th.getAttribute('data-bo-sort');
        if (state.boSort.key === key) {
          state.boSort.dir *= -1;
        } else {
          state.boSort.key = key;
          state.boSort.dir = ['orderId', 'insertDate', 'dealer', 'subzona', 'product', 'package'].includes(key) ? -1 : 1;
        }
        renderBackoffice();
      });
    });
    const boTableBody = $('boTableBody');
    if (boTableBody) {
      boTableBody.addEventListener('click', (e) => {
        const tr = e.target.closest('tr[data-dealer-id]');
        if (!tr) return;
        const id = tr.getAttribute('data-dealer-id');
        if (state.dealerById.get(String(id))) openDealer(id, 'backoffice');
      });
    }

    // Comparar CDMs
    [['compareFileA', 'a'], ['compareFileB', 'b']].forEach((pair) => {
      const input = $(pair[0]);
      if (!input) return;
      input.addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        if (f) loadCompareFile(pair[1], f);
        e.target.value = '';
      });
    });
    const compareProductTabs = $('compareProductTabs');
    if (compareProductTabs) {
      compareProductTabs.addEventListener('click', (e) => {
        const b = e.target.closest('[data-product]');
        if (!b) return;
        state.compare.product = b.getAttribute('data-product');
        renderCompare();
      });
    }
    const compareDim = $('compareDimSelect');
    if (compareDim) {
      compareDim.addEventListener('change', (e) => {
        state.compare.dim = e.target.value;
        state.compare.groupSort = { key: 'actB', dir: -1 };
        renderCompare();
      });
    }
    const compareGroupTable = $('compareGroupTable');
    if (compareGroupTable) {
      compareGroupTable.addEventListener('click', (e) => {
        const th = e.target.closest('thead th[data-cmpg-sort]');
        if (!th) return;
        const key = th.getAttribute('data-cmpg-sort');
        if (state.compare.groupSort.key === key) state.compare.groupSort.dir *= -1;
        else {
          state.compare.groupSort.key = key;
          state.compare.groupSort.dir = key === 'label' ? 1 : -1;
        }
        renderCompare();
      });
    }
    const compareDealerTable = $('compareDealerTable');
    if (compareDealerTable) {
      compareDealerTable.addEventListener('click', (e) => {
        const th = e.target.closest('thead th[data-cmpd-sort]');
        if (!th) return;
        const key = th.getAttribute('data-cmpd-sort');
        if (state.compare.dealerSort.key === key) state.compare.dealerSort.dir *= -1;
        else {
          state.compare.dealerSort.key = key;
          state.compare.dealerSort.dir = ['id', 'n', 'subzona', 'municipio', 'status'].includes(key) ? 1 : -1;
        }
        renderCompare();
      });
    }
    const compareSearch = $('compareSearch');
    if (compareSearch) {
      compareSearch.addEventListener('input', (e) => {
        state.compare.filters.q = e.target.value;
        renderCompare();
      });
    }
    const compareFilterMap = { compareSubzona: 'subzona', compareHuella: 'huella', compareChange: 'change' };
    Object.keys(compareFilterMap).forEach((id) => {
      const el = $(id);
      if (!el) return;
      el.addEventListener('change', (e) => {
        state.compare.filters[compareFilterMap[id]] = e.target.value;
        renderCompare();
      });
    });
    const compareClear = $('compareClear');
    if (compareClear) {
      compareClear.addEventListener('click', () => {
        resetCompareControls();
        renderCompare();
      });
    }

    // Exportaciones
    const exportMap = {
      exportDealersBtn: exportDealersCsv,
      exportEvoBtn: exportEvoCsv,
      exportRankingsBtn: exportRankingsCsv,
      exportAlertsBtn: exportAlertsCsv,
      exportBoBtn: exportBackofficeCsv,
      exportCompareBtn: exportCompareCsv
    };
    Object.keys(exportMap).forEach((id) => {
      const el = $(id);
      if (el) el.addEventListener('click', exportMap[id]);
    });

    $('dealerSearch').addEventListener('input', (e) => {
      state.filters.q = e.target.value;
      renderDealersTable();
    });
    const filterMap = { filterSubzona: 'subzona', filterMunicipio: 'municipio', filterHuella: 'huella', filterStatus: 'status' };
    Object.keys(filterMap).forEach((id) => {
      $(id).addEventListener('change', (e) => {
        state.filters[filterMap[id]] = e.target.value;
        renderDealersTable();
      });
    });
    $('clearFilters').addEventListener('click', () => {
      state.filters = { q: '', subzona: '', municipio: '', huella: '', status: 'Activ' };
      resetFilterControls();
      renderDealersTable();
    });

    document.querySelectorAll('#dealersTable thead th[data-sort]').forEach((th) => {
      th.addEventListener('click', () => {
        const key = th.getAttribute('data-sort');
        if (state.sort.key === key) {
          state.sort.dir *= -1;
        } else {
          state.sort.key = key;
          state.sort.dir = ['id', 'n', 'z', 'm', 'h', 'status'].includes(key) ? 1 : -1;
        }
        renderDealersTable();
      });
    });
    $('dealersBody').addEventListener('click', (e) => {
      const tr = e.target.closest('tr[data-dealer-id]');
      if (tr) openDealer(tr.getAttribute('data-dealer-id'), 'dealers');
    });

    $('portfolioTabs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-product]');
      if (!b) return;
      state.portfolioProduct = b.getAttribute('data-product');
      $('portfolioTabs').innerHTML = tabsHtml(state.portfolioProduct);
      renderPortfolioChart();
    });
    $('dealerTabs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-product]');
      if (!b) return;
      state.dealerProduct = b.getAttribute('data-product');
      renderDealerChart();
    });

    // Arrastrar y soltar el Excel en cualquier parte de la ventana
    let dragDepth = 0;
    window.addEventListener('dragenter', (e) => {
      e.preventDefault();
      dragDepth++;
      document.body.classList.add('dragging');
    });
    window.addEventListener('dragover', (e) => { e.preventDefault(); });
    window.addEventListener('dragleave', (e) => {
      e.preventDefault();
      dragDepth--;
      if (dragDepth <= 0) { dragDepth = 0; document.body.classList.remove('dragging'); }
    });
    window.addEventListener('drop', (e) => {
      e.preventDefault();
      dragDepth = 0;
      document.body.classList.remove('dragging');
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) loadFile(f);
    });
  }

  function init() {
    if (chartAvailable()) {
      Chart.defaults.font.family = "'Public Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif";
      Chart.defaults.color = '#64748b';
    }
    bindEvents();
    showView('empty');
    updateSidebar();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
