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

  const state = {
    fileName: '',
    period: '',
    uploadedAt: '',
    comercial: '',
    coordinador: '',
    dealers: [],
    portada: null,
    monthKeys: [],
    monthLabels: [],
    currentView: 'empty',
    activeDealerId: null,
    portfolioProduct: 'fib',
    dealerProduct: 'fib',
    filters: { q: '', subzona: '', municipio: '', huella: '', status: 'Activ' },
    sort: { key: 'id', dir: 1 },
    charts: { portfolio: null, dealer: null }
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

  function getWorkbookPeriod(workbook, file) {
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
    if (date) return `${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
    return '';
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

  // ---------- Base General ----------
  function parseBaseGeneral(workbook) {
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
            return idx == null ? null : num(row, idx);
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
    if (zero.length) items.push({ label: 'Ventas a cero', detail: zero.join(' · ') });
    if (low.length) items.push({ label: 'Objetivo bajo', detail: low.join(' · ') });
    if (typeof d.bonos === 'number' && d.bonos >= 100 && d.p && typeof d.p.act === 'number' && d.p.act <= 5) {
      items.push({ label: 'Bonos altos con Prepago bajo', detail: `${formatInt(d.bonos)} bonos · Prepago ${formatInt(d.p.act)}` });
    }
    return items;
  }

  // ---------- Lectura del archivo ----------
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
      const base = parseBaseGeneral(workbook);
      if (!base || base.dealers.length === 0) throw new Error('No se han encontrado distribuidores en el Excel.');
      const portadaName = findSheetName(workbook, 'portada');
      const portada = portadaName ? parsePortadaSheet(workbook.Sheets[portadaName]) : null;

      state.fileName = file.name;
      state.period = getWorkbookPeriod(workbook, file);
      state.uploadedAt = nowLabel();
      state.comercial = base.comercial || '';
      state.coordinador = base.coordinador || '';
      state.dealers = base.dealers;
      state.monthKeys = base.monthKeys;
      state.monthLabels = base.monthLabels;
      state.portada = portada;
      state.activeDealerId = null;
      state.portfolioProduct = 'fib';
      state.dealerProduct = 'fib';
      state.filters = { q: '', subzona: '', municipio: '', huella: '', status: 'Activ' };
      state.sort = { key: 'id', dir: 1 };
      destroyCharts();

      updateSidebar();
      populateFilters();
      resetFilterControls();
      $('navDashboard').disabled = false;
      $('navDealers').disabled = false;
      $('openCdmLabel').textContent = 'Cambiar CDM';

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
    $('emptyState').classList.toggle('hidden', view !== 'empty');
    $('dashboardView').classList.toggle('hidden', view !== 'dashboard');
    $('dealersView').classList.toggle('hidden', view !== 'dealers');
    $('dealerView').classList.toggle('hidden', view !== 'dealer');
    $('navDashboard').classList.toggle('active', view === 'dashboard');
    $('navDealers').classList.toggle('active', view === 'dealers' || view === 'dealer');
    if (view === 'dashboard') $('topbarTitle').textContent = 'Portada';
    else if (view === 'dealers') $('topbarTitle').textContent = 'Cartera';
    else if (view === 'dealer') {
      const d = state.dealers.find((x) => x.id === state.activeDealerId);
      $('topbarTitle').textContent = d ? d.n : 'Distribuidor';
    }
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
      </div>`;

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

    $('portfolioTabs').innerHTML = tabsHtml(state.portfolioProduct);
    renderPortfolioChart();
  }

  // ---------- Gráficas ----------
  function destroyCharts() {
    if (state.charts.portfolio) { try { state.charts.portfolio.destroy(); } catch (e) {} state.charts.portfolio = null; }
    if (state.charts.dealer) { try { state.charts.dealer.destroy(); } catch (e) {} state.charts.dealer = null; }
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
  function openDealer(id) {
    const d = state.dealers.find((x) => x.id === id);
    if (!d) return;
    state.activeDealerId = id;
    state.dealerProduct = 'fib';
    renderDealerDetail(d);
    showView('dealer');
    renderDealerChart();
    window.scrollTo({ top: 0 });
  }

  function renderDealerDetail(d) {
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

    $('navDashboard').addEventListener('click', () => {
      if (!state.dealers.length) return;
      state.activeDealerId = null;
      showView('dashboard');
      renderDashboard();
    });
    $('navDealers').addEventListener('click', () => {
      if (!state.dealers.length) return;
      state.activeDealerId = null;
      showView('dealers');
      renderDealersTable();
    });
    $('backToDealers').addEventListener('click', () => {
      state.activeDealerId = null;
      showView('dealers');
      renderDealersTable();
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
      if (tr) openDealer(tr.getAttribute('data-dealer-id'));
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
