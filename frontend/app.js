/* Dashboard de la Estrategia de Pruebas
 *
 * Fuentes de datos:
 *   /resultados/estado.json              estado de la última ejecución (lo escribe docker/ejecutar-pruebas.sh)
 *   /resultados/build.log                log de Maven en vivo
 *   /resultados/surefire-reports/*.xml   resultado de cada prueba (JUnit / Surefire)
 *   /resultados/pit-reports/mutations.xml mutantes de PIT
 *   /resultados/pacts/*.json             contrato Pact
 *   /docker/version, /docker/containers/json   Docker Engine API (solo lectura, vía nginx)
 *   POST /docker/ejecutar                arranca el contenedor de pruebas
 */
const R = '/resultados';
const PAQ = 'ec.edu.pruebas.';
const GITHUB = 'https://github.com/mateo-cuascota/Estrategia-Pruebas-MateoCuascota/blob/main/';

const datos = { suites: [], pit: [], pact: null, estado: null, docker: null, contenedores: [], log: '' };
const eventosUI = [];          // llamadas a Docker hechas desde el dashboard
let claveEstado = null;

// =====================================================================================
// Utilidades
// =====================================================================================
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = (a, b) => (b ? Math.round((a * 1000) / b) / 10 : 0);
const seg = (s) => (s == null ? '—' : `${Number(s).toFixed(s < 10 ? 2 : 1)} s`);
const hora = (d) => new Date(d).toLocaleTimeString('es-EC');
const fecha = (d) => new Date(d).toLocaleString('es-EC', { dateStyle: 'medium', timeStyle: 'short' });

async function getJSON(url) {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(`${url} → ${r.status}`);
  return r.json();
}
async function getXML(url) {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(`${url} → ${r.status}`);
  return new DOMParser().parseFromString(await r.text(), 'application/xml');
}

function chip(estado) {
  const m = {
    ok: ['ok', '✔ Pasó'], fail: ['fail', '✘ Falló'], skip: ['skip', '⏭ Omitida'],
    KILLED: ['ok', 'Eliminado'], TIMED_OUT: ['ok', 'Eliminado'], MEMORY_ERROR: ['ok', 'Eliminado'],
    SURVIVED: ['fail', 'Vivo'], NO_COVERAGE: ['skip', 'Sin cobertura'],
    running: ['ok', '● En ejecución'], exited: ['info', 'Terminado'], created: ['info', 'Creado'], removed: ['skip', 'Ya eliminado'],
  }[estado] || ['info', estado];
  return `<span class="chip chip--${m[0]}">${esc(m[1])}</span>`;
}

function barra(ok, fail, skip = 0) {
  const t = ok + fail + skip || 1;
  return `<div class="barra" title="${ok} ok · ${fail} fallos · ${skip} omitidas">
    <span class="ok" style="width:${(ok / t) * 100}%"></span><span class="fail" style="width:${(fail / t) * 100}%"></span>
    <span class="skip" style="width:${(skip / t) * 100}%"></span></div>`;
}

// =====================================================================================
// Nombres legibles
// =====================================================================================
const PARAMETROS = {
  calculaSegunElTramo: [
    '0 → 0,00 · monto cero', '0,01 → 0,00 · primer centavo',
    '999,99 → 10,00 · uno ANTES del límite del tramo 1', '1000,00 → 10,00 · EN el límite del tramo 1',
    '1000,01 → 20,00 · uno DESPUÉS: ya es tramo 2', '9999,99 → 200,00 · uno ANTES del límite del tramo 2',
    '10000,00 → 200,00 · EN el límite del tramo 2', '10000,01 → 300,00 · uno DESPUÉS: ya es tramo 3',
    '50000,00 → 1500,00 · tramo 3'],
  redondeaHalfUp: [
    '0,50 × 1 % = 0,005 → 0,01 · la mitad sube', '1,50 × 1 % = 0,015 → 0,02',
    '0,49 × 1 % = 0,0049 → 0,00 · bajo la mitad, baja', '1000,25 × 2 % = 20,005 → 20,01',
    '333,35 × 1 % = 3,3335 → 3,33', '1234,56 × 2 % = 24,6912 → 24,69'],
  codigosInesperadosLanzanPaymentGatewayException: ['400', '401', '404', '500', '502', '503'].map((c) => `HTTP ${c} → lanza PaymentGatewayException`),
};
// Solo palabras completas: "segun" → "según", pero "segundo" no se toca
const ACENTOS = [['segun', 'según'], ['limite', 'límite'], ['excepcion', 'excepción'], ['ningun', 'ningún'], ['transaccion', 'transacción'],
  ['dia', 'día'], ['dias', 'días'], ['vacia', 'vacía'], ['vacio', 'vacío'], ['interaccion', 'interacción'], ['aprobacion', 'aprobación'], ['conexion', 'conexión'],
  ['invalido', 'inválido'], ['valida', 'válida'], ['ultimo', 'último'], ['codigos', 'códigos']];

function legible(nombreMetodo) {
  let t = nombreMetodo.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').toLowerCase();
  ACENTOS.forEach(([a, b]) => { t = t.replace(new RegExp(`\\b${a}\\b`, 'g'), b); });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** "calculaSegunElTramo(String, String)[4]" → { titulo, detalle } */
function nombrePrueba(nombre) {
  const m = nombre.match(/^([\w$]+)(?:\(.*?\))?(?:\[(\d+)\])?$/);
  if (!m) return { titulo: nombre, detalle: '' };
  const [, metodo, idx] = m;
  let detalle = '';
  if (idx) {
    if (PARAMETROS[metodo]) detalle = PARAMETROS[metodo][idx - 1] || `caso ${idx}`;
    else if (metodo === 'verificaCadaInteraccionDelContrato' && datos.pact) {
      detalle = datos.pact.interactions[idx - 1]?.description || `interacción ${idx}`;
    } else detalle = `caso ${idx}`;
  }
  return { titulo: legible(metodo), detalle };
}
const htmlPrueba = (nombre) => {
  const n = nombrePrueba(nombre);
  return `<span title="${esc(nombre)}">${esc(n.titulo)}${n.detalle ? `<span class="sub">${esc(n.detalle)}</span>` : ''}</span>`;
};

function mutacionES(d) {
  const reglas = [
    [/changed conditional boundary/, () => 'Cambia el límite de una comparación (p. ej. < por <=)'],
    [/replaced equality check with false/, () => 'Elimina una condición: la comparación ==/null siempre da falso'],
    [/replaced equality check with true/, () => 'Elimina una condición: la comparación ==/null siempre da verdadero'],
    [/replaced comparison check with false/, () => 'Elimina una condición: la comparación (<, >) siempre da falso'],
    [/replaced comparison check with true/, () => 'Elimina una condición: la comparación (<, >) siempre da verdadero'],
    [/replaced boolean return with (true|false)/, (m) => `El método devuelve siempre ${m[1]}`],
    [/replaced return value with null/, () => 'El método devuelve null en lugar del resultado'],
    [/replaced return value with Collections\.emptyList/, () => 'El método devuelve una lista vacía'],
    [/removed call to (.+)/, (m) => `Elimina la llamada a ${m[1]}`],
  ];
  for (const [re, f] of reglas) { const m = d.match(re); if (m) return f(m); }
  return d;
}

// =====================================================================================
// Carga de datos
// =====================================================================================
async function cargarSuites() {
  const lista = await getJSON(`${R}/surefire-reports/`);
  const archivos = lista.filter((f) => f.type === 'file' && /^TEST-.*\.xml$/.test(f.name));
  const suites = await Promise.all(archivos.map(async (f) => {
    const doc = await getXML(`${R}/surefire-reports/${encodeURIComponent(f.name)}`);
    const ts = doc.querySelector('testsuite');
    const casos = [...doc.querySelectorAll('testcase')].map((tc) => {
      const falla = tc.querySelector('failure, error');
      return {
        nombre: tc.getAttribute('name'),
        tiempo: parseFloat(tc.getAttribute('time') || '0'),
        estado: falla ? 'fail' : tc.querySelector('skipped') ? 'skip' : 'ok',
        mensaje: falla ? (falla.getAttribute('message') || falla.textContent || '').slice(0, 400) : '',
      };
    });
    return { clase: f.name.replace(/^TEST-/, '').replace(/\.xml$/, ''), tiempo: parseFloat(ts?.getAttribute('time') || '0'), casos };
  }));
  return suites.filter((s) => s.casos.length).sort((a, b) => a.clase.localeCompare(b.clase));
}

async function cargarPit() {
  const doc = await getXML(`${R}/pit-reports/mutations.xml`);
  return [...doc.querySelectorAll('mutation')].map((m) => {
    const t = (tag) => m.querySelector(tag)?.textContent || '';
    const kt = t('killingTest') || t('killingTests');
    return {
      estado: m.getAttribute('status'),
      detectado: m.getAttribute('detected') === 'true',
      archivo: t('sourceFile'), linea: Number(t('lineNumber')), metodo: t('mutatedMethod'), descripcion: t('description'),
      prueba: (kt.match(/(?:method|test-template):([^(\]]+)/) || [])[1] || '',
      clasePrueba: (kt.match(/class:[\w.]*?\.(\w+)\]/) || [])[1] || '',
    };
  });
}

async function cargarPact() {
  const lista = await getJSON(`${R}/pacts/`);
  const f = lista.find((x) => x.name.endsWith('.json'));
  return f ? getJSON(`${R}/pacts/${encodeURIComponent(f.name)}`) : null;
}

async function cargarCapturas() {
  const lista = await getJSON('/capturas/');
  return lista.filter((f) => f.type === 'file' && /\.(png|jpe?g)$/i.test(f.name)).map((f) => f.name);
}

async function cargarReportes() {
  const [s, p, c, k] = await Promise.allSettled([cargarSuites(), cargarPit(), cargarPact(), cargarCapturas()]);
  datos.suites = s.status === 'fulfilled' ? s.value : [];
  datos.pit = p.status === 'fulfilled' ? p.value : [];
  datos.pact = c.status === 'fulfilled' ? c.value : null;
  datos.capturas = k.status === 'fulfilled' ? k.value : [];
  renderTodo();
}

// Contenedores vistos durante la ejecución actual (los de Testcontainers viven pocos segundos)
const vistos = new Map();
let inicioVistos = null;

async function cargarDocker() {
  try {
    datos.docker = await getJSON('/docker/version');
    const lista = (await getJSON('/docker/containers/json?all=1')).filter((c) =>
      c.Labels?.['com.docker.compose.project'] === 'estrategia-pruebas' || c.Labels?.['org.testcontainers'] === 'true');
    if (datos.estado?.inicio !== inicioVistos) { vistos.clear(); inicioVistos = datos.estado?.inicio; }
    const actuales = new Set(lista.map((c) => c.Id));
    lista.forEach((c) => vistos.set(c.Id, { ...c }));
    vistos.forEach((c, id) => { if (!actuales.has(id)) { c.State = 'removed'; c.Status = 'Testcontainers lo eliminó al terminar'; } });
    datos.contenedores = [...vistos.values()];
  } catch { datos.docker = null; datos.contenedores = []; }
  renderDockerPill();
  if (vistaActual() === 'docker') renderDocker();
}

async function cargarLog() {
  try {
    const r = await fetch(`${R}/build.log`, { cache: 'no-store', headers: { Range: 'bytes=-80000' } });
    datos.log = r.ok ? await r.text() : '';
  } catch { datos.log = ''; }
}

// =====================================================================================
// Ciclo de actualización
// =====================================================================================
async function tick() {
  let estado = null;
  try { estado = await getJSON(`${R}/estado.json`); } catch { /* sin resultados */ }
  datos.estado = estado;
  const corriendo = estado?.estado === 'ejecutando';
  if (corriendo || vistaActual() === 'docker') await cargarLog();

  const clave = JSON.stringify(estado);
  if (clave !== claveEstado) {
    claveEstado = clave;
    if (estado && !corriendo) await cargarReportes(); else renderTodo();
  } else {
    renderEstado();
    if (vistaActual() === 'docker') renderDocker();
  }
  setTimeout(tick, corriendo ? 2000 : 5000);
}

async function tickDocker() {
  await cargarDocker();
  setTimeout(tickDocker, datos.estado?.estado === 'ejecutando' ? 1000 : 6000);
}

async function ejecutarPruebas() {
  const btn = $('#btn-ejecutar');
  btn.disabled = true;
  $('#ejecutar-msg').textContent = 'Llamando a Docker…';
  try {
    const r = await fetch('/docker/ejecutar', { method: 'POST' });
    const txt = { 204: 'contenedor iniciado', 304: 'ya estaba en ejecución', 404: 'el contenedor no existe' }[r.status] || `respuesta ${r.status}`;
    eventosUI.unshift({ t: new Date(), texto: `POST /containers/estrategia-pruebas-runner/start → ${r.status} (${txt})`, ok: r.status < 400 });
    $('#ejecutar-msg').innerHTML = r.status === 404
      ? 'No existe el contenedor. Ejecuta <code>docker compose up --build</code> en la terminal.'
      : `Docker respondió <b>${r.status}</b>: ${esc(txt)}. Sigue el progreso en "Etapas de la ejecución".`;
  } catch (e) {
    $('#ejecutar-msg').textContent = `No se pudo contactar a Docker: ${e.message}`;
  }
  setTimeout(() => { btn.disabled = false; }, 3000);
  cargarDocker();
}

// =====================================================================================
// Render
// =====================================================================================
const suitesDe = (fin) => datos.suites.filter((s) => s.clase.endsWith(fin));
const suitePorPaquete = (p) => datos.suites.filter((s) => s.clase.startsWith(PAQ + p));
const claseCorta = (c) => c.split('.').pop();
function contar(suites) {
  const c = { ok: 0, fail: 0, skip: 0, tiempo: 0 };
  suites.forEach((s) => { c.tiempo += s.tiempo; s.casos.forEach((x) => c[x.estado]++); });
  c.total = c.ok + c.fail + c.skip;
  return c;
}
const casosDe = (fin, metodo) => suitesDe(fin).flatMap((s) => s.casos).filter((c) => !metodo || c.nombre.startsWith(metodo));
const pitStats = () => {
  const total = datos.pit.length, muertos = datos.pit.filter((m) => m.detectado).length;
  return { total, muertos, vivos: datos.pit.filter((m) => m.estado === 'SURVIVED').length,
    sinCob: datos.pit.filter((m) => m.estado === 'NO_COVERAGE').length, pct: pct(muertos, total) };
};

function renderTodo() {
  renderEstado();
  renderResumen();
  renderDocker();
  renderA(); renderB(); renderC();
  renderSuites();
  renderRubrica();
}

function renderEstado() {
  const e = datos.estado;
  const pill = $('#estado-pill');
  if (!e) { pill.className = 'pill pill--gris'; pill.textContent = 'Sin resultados'; }
  else if (e.estado === 'ejecutando') { pill.className = 'pill pill--run'; pill.textContent = '⏳ Ejecutando pruebas…'; }
  else if (e.estado === 'ok') { pill.className = 'pill pill--ok'; pill.textContent = `✔ BUILD SUCCESS · ${fecha(e.fin)}`; }
  else { pill.className = 'pill pill--fail'; pill.textContent = `✘ BUILD FAILURE · ${fecha(e.fin)}`; }
  $('#vacio').hidden = !!e;
}

function renderDockerPill() {
  const p = $('#docker-pill');
  if (datos.docker) { p.className = 'pill pill--docker'; p.textContent = `🐳 Docker ${datos.docker.Version} conectado`; }
  else { p.className = 'pill pill--fail'; p.textContent = '🐳 Docker no disponible'; }
}

// ------------------------------------------------------------------ Resumen
function renderResumen() {
  const e = datos.estado, c = contar(datos.suites), p = pitStats();
  const hero = $('#hero');
  if (!e) {
    hero.className = 'hero hero--vacio';
    hero.innerHTML = `<div class="hero__icono">🐳</div><div class="hero__texto"><h2>Todavía no se han ejecutado las pruebas</h2>
      <p>Pulsa el botón para que Docker ejecute <code>mvn clean verify</code>.</p></div>
      <button class="boton" onclick="ejecutarPruebas()">▶ Ejecutar pruebas en Docker</button>`;
  } else if (e.estado === 'ejecutando') {
    hero.className = 'hero hero--run';
    hero.innerHTML = `<div class="hero__icono">⏳</div><div class="hero__texto"><h2>Docker está ejecutando las pruebas…</h2>
      <p>Iniciado a las ${hora(e.inicio)}. La página se actualiza sola; mira el avance en la pestaña 🐳 Docker.</p></div>
      <a class="boton" href="#docker">Ver en Docker →</a>`;
  } else {
    const ok = e.estado === 'ok' && c.fail === 0;
    hero.className = `hero ${ok ? 'hero--ok' : 'hero--fail'}`;
    hero.innerHTML = `<div class="hero__icono">${ok ? '✔' : '✘'}</div><div class="hero__texto">
      <h2>${ok ? `Todo pasa: ${c.ok} de ${c.total} pruebas` : `${c.fail} prueba(s) fallaron`} · PIT ${p.pct}%</h2>
      <p>Ejecutado dentro de Docker con <code>mvn clean verify</code> el ${fecha(e.fin)}, en ${e.duracionSeg} s.</p></div>
      <button class="boton" onclick="ejecutarPruebas()">▶ Volver a ejecutar</button>`;
  }

  $('#kpis').innerHTML = [
    ['', c.total, 'pruebas ejecutadas'], ['kpi--ok', c.ok, 'pasaron'],
    [c.fail ? 'kpi--fail' : '', c.fail, 'fallaron'], [c.skip ? 'kpi--skip' : '', c.skip, 'omitidas'],
    [p.pct >= 90 ? 'kpi--ok' : 'kpi--fail', p.total ? `${p.pct}%` : '—', `mutantes eliminados (${p.muertos}/${p.total})`],
    ['', e?.duracionSeg != null ? `${e.duracionSeg} s` : '—', 'duración en Docker'],
  ].map(([cls, v, t]) => `<div class="kpi ${cls}"><div class="kpi__valor">${esc(v)}</div><div class="kpi__etiqueta">${esc(t)}</div></div>`).join('');

  const fila = (nombre, cc) => `<li><span>${esc(nombre)}</span><span>${cc.ok}/${cc.total} ${cc.fail ? chip('fail') : cc.total && cc.skip === cc.total ? chip('skip') : chip('ok')}</span></li>`;
  const tarjetas = [
    { letra: 'A', titulo: 'Pruebas unitarias + Mockito', vista: 'a',
      desc: 'Comisión por tramos: límites, redondeo y errores. PIT comprueba que las pruebas detectan errores.',
      filas: [fila('Pruebas unitarias', contar(suitePorPaquete('commission'))),
        `<li><span>Mutation testing (PIT)</span><span>${p.muertos}/${p.total} ${chip(p.pct >= 90 ? 'ok' : 'fail')}</span></li>`],
      fallo: contar(suitePorPaquete('commission')).fail > 0 || p.pct < 90 },
    { letra: 'B', titulo: 'Integración con base de datos', vista: 'b',
      desc: 'Consultas por rango de fechas. Las mismas pruebas en H2 y en PostgreSQL real con Docker.',
      filas: [fila('H2 en memoria', contar(suitesDe('TransactionRepositoryTest'))), fila('PostgreSQL en Docker', contar(suitesDe('PostgresTest')))],
      fallo: contar(suitePorPaquete('transaction')).fail > 0, omitido: contar(suitesDe('PostgresTest')).skip > 0 },
    { letra: 'C', titulo: 'Contratos Pact + WireMock', vista: 'c',
      desc: 'Contrato de POST /payments/authorize (aprobado y rechazado) y fallos simulados del proveedor.',
      filas: [fila('Contrato (consumidor)', contar(suitesDe('PaymentClientPactTest'))), fila('Contrato (proveedor)', contar(suitesDe('PaymentProviderPactTest'))),
        fila('WireMock', contar(suitesDe('WireMockTest')))],
      fallo: contar(suitePorPaquete('payment')).fail > 0 },
  ];
  $('#tarjetas-ejercicios').innerHTML = tarjetas.map((t) => `
    <a class="tarjeta ${t.fallo ? 'tarjeta--fail' : t.omitido ? 'tarjeta--skip' : ''}" href="#${t.vista}">
      <h3><span class="letra">${t.letra}</span>${esc(t.titulo)}</h3><p>${esc(t.desc)}</p>
      <ul>${t.filas.join('')}</ul><span class="tarjeta__ver">Ver detalle →</span></a>`).join('');
}

// ------------------------------------------------------------------ Docker
const ETAPAS = [
  { t: 'Docker arranca el contenedor', d: 'Java 21 + Maven (estrategia-pruebas-runner)', docker: true, re: null },
  { t: 'Maven compila', d: 'código y pruebas', re: /Building Estrategia|Compiling \d+ source/ },
  { t: 'Ejercicio A', d: 'unitarias + Mockito', re: /Running ec\.edu\.pruebas\.commission/ },
  { t: 'Ejercicio C', d: 'Pact + WireMock', re: /Running ec\.edu\.pruebas\.payment/ },
  { t: 'Ejercicio B', d: 'Testcontainers pide a Docker un PostgreSQL', docker: true, re: /Running ec\.edu\.pruebas\.transaction|Creating container for image: postgres/ },
  { t: 'PIT', d: 'mutation testing', re: /pitest|PIT >>/ },
  { t: 'Reportes listos', d: 'el dashboard se actualiza', re: /Resultados listos|BUILD SUCCESS|BUILD FAILURE/ },
];

function etapaActual() {
  const e = datos.estado;
  if (!e) return -1;
  if (e.estado !== 'ejecutando') return ETAPAS.length;
  let idx = 0;
  ETAPAS.forEach((et, i) => { if (et.re && et.re.test(datos.log)) idx = i; });
  return idx;
}

function renderDocker() {
  const d = datos.docker;
  $('#docker-conexion').innerHTML = d ? `
    <div class="conexion"><div class="conexion__icono">🐳</div><div>
      <div class="conexion__estado conexion__estado--ok">● Conectado a Docker Engine</div>
      <div class="nota" style="margin:0">vía <code>/var/run/docker.sock</code></div></div></div>
    <dl class="datos"><dt>Plataforma</dt><dd>${esc(d.Platform?.Name || '—')}</dd><dt>Versión</dt><dd>${esc(d.Version)}</dd>
      <dt>API</dt><dd>${esc(d.ApiVersion)}</dd><dt>Sistema</dt><dd>${esc(d.Os)} / ${esc(d.Arch)}</dd></dl>`
    : `<div class="conexion"><div class="conexion__icono">🐳</div><div>
      <div class="conexion__estado conexion__estado--fail">● Sin conexión con Docker</div>
      <div class="nota" style="margin:0">Abre Docker Desktop y ejecuta <code>docker compose up</code>.</div></div></div>`;

  const e = datos.estado;
  $('#docker-ultima').innerHTML = `<h3>Última ejecución</h3>${e ? `
    <dl class="datos"><dt>Estado</dt><dd>${e.estado === 'ejecutando' ? '⏳ en curso' : e.estado === 'ok' ? '✔ BUILD SUCCESS' : '✘ BUILD FAILURE'}</dd>
    <dt>Inicio</dt><dd>${fecha(e.inicio)}</dd>${e.fin ? `<dt>Fin</dt><dd>${fecha(e.fin)}</dd><dt>Duración</dt><dd>${e.duracionSeg} s</dd>` : ''}
    <dt>Comando</dt><dd><code>mvn clean verify</code></dd></dl>` : '<p class="nota">Aún no hay ejecuciones.</p>'}`;
  const corriendo = e?.estado === 'ejecutando';
  $('#btn-ejecutar').disabled = corriendo || !d;
  $('#btn-ejecutar').textContent = corriendo ? '⏳ Ejecutando…' : '▶ Ejecutar pruebas en Docker';

  const actual = etapaActual();
  $('#pipeline').innerHTML = ETAPAS.map((et, i) => {
    const cls = i < actual ? 'paso--hecho' : i === actual ? 'paso--actual' : '';
    return `<li class="paso ${cls} ${et.docker ? 'paso--docker' : ''}"><span class="paso__num">${i < actual ? '✓' : i + 1}</span>
      <b>${esc(et.t)}</b><span>${esc(et.d)}</span></li>`;
  }).join('');

  const rol = (c) => {
    const img = c.Image || '';
    if (c.Names?.[0]?.includes('runner')) return 'Ejecuta Maven: pruebas + PIT';
    if (c.Names?.[0]?.includes('dashboard')) return 'Sirve esta página (nginx)';
    if (img.startsWith('postgres')) return 'PostgreSQL temporal de Testcontainers (Ejercicio B)';
    if (img.includes('ryuk')) return 'Limpieza automática de Testcontainers';
    return '—';
  };
  const lista = [...datos.contenedores].sort((a, b) => b.Created - a.Created);
  $('#contenedores').innerHTML = lista.length ? `<table><thead><tr><th>Contenedor</th><th>Imagen</th><th>Estado</th></tr></thead><tbody>
    ${lista.map((c) => `<tr><td><b>${esc(c.Names?.[0]?.replace('/', ''))}</b><span class="sub">${esc(rol(c))}</span></td>
      <td><code>${esc(c.Image)}</code></td><td>${chip(c.State)}<span class="sub">${esc(c.Status)}</span></td></tr>`).join('')}
    </tbody></table>` : '<p class="nota">No hay contenedores del proyecto.</p>';
  $('#contenedores-hora').textContent = d ? `· actualizado ${hora(new Date())}` : '';

  const lineasDocker = datos.log.split('\n')
    .filter((l) => /(tc\.[\w/:.-]+|Testcontainers|DockerClientProviderStrategy|Docker host|Creating container|Container .* (started|is starting)|Ryuk)/i.test(l))
    .slice(-25).reverse()
    .map((l) => ({ texto: l.replace(/^\S+\s+INFO\s+\d+\s+---\s+\[\s*\w+\]\s+/, '').replace(/^\d\d:\d\d:\d\d\.\d+ \[main\] INFO /, '').slice(0, 220) }));
  const items = [
    ...eventosUI.map((ev) => `<li><span class="chip chip--docker">dashboard</span><span>${esc(hora(ev.t))} · ${esc(ev.texto)}</span></li>`),
    ...lineasDocker.map((ev) => `<li><span class="chip chip--info">testcontainers</span><span>${esc(ev.texto)}</span></li>`),
  ];
  $('#feed').innerHTML = items.length ? items.join('') : '<li class="feed__vacio">Sin llamadas registradas todavía. Pulsa "Ejecutar pruebas en Docker".</li>';
}

// ------------------------------------------------------------------ Ejercicio A
function listaCasos(casos, vacio = 'Sin datos.') {
  return casos.length ? `<ul class="lista">${casos.map((c) => `<li>${htmlPrueba(c.nombre)}${chip(c.estado)}</li>`).join('')}</ul>` : `<p class="nota">${vacio}</p>`;
}
const ordenIdx = (a, b) => (Number((a.nombre.match(/\[(\d+)\]$/) || [])[1] || 0) - Number((b.nombre.match(/\[(\d+)\]$/) || [])[1] || 0));

function renderA() {
  const casosA = casosDe('CommissionServiceTest');
  $('#a-limites').innerHTML = listaCasos(casosA.filter((c) => c.nombre.startsWith('calculaSegunElTramo')).sort(ordenIdx));
  $('#a-redondeo').innerHTML = listaCasos(casosA.filter((c) => c.nombre.startsWith('redondeaHalfUp') || c.nombre.startsWith('siempreDevuelve')).sort(ordenIdx));
  $('#a-validaciones').innerHTML = listaCasos(casosA.filter((c) => /LanzaExcepcion$/.test(c.nombre)));
  $('#a-otras').innerHTML = listaCasos([
    ...casosA.filter((c) => /^(consulta|usaLos)/.test(c.nombre)),
    ...casosDe('CommissionTierTest'), ...casosDe('DefaultTierProviderTest')]);

  const p = pitStats();
  $('#pit-resumen').innerHTML = p.total ? `
    <div class="puntaje"><span class="puntaje__num ${p.pct < 90 ? 'puntaje__num--bajo' : ''}">${p.pct}%</span>
      <span>de mutantes eliminados<br><small class="nota">umbral exigido en el pom.xml: 90 %</small></span></div>
    ${barra(p.muertos, p.vivos, p.sinCob)}
    <p class="nota" style="margin-top:10px">${p.muertos} eliminados · ${p.vivos} vivos · ${p.sinCob} sin cobertura · ${p.total} generados</p>`
    : '<p class="nota">No hay reporte de PIT.</p>';

  const porClase = {};
  datos.pit.forEach((m) => { const c = (porClase[m.archivo] ||= { total: 0, muertos: 0 }); c.total++; if (m.detectado) c.muertos++; });
  $('#pit-clases').innerHTML = `<table><thead><tr><th>Clase</th><th class="num">Eliminados</th><th style="width:40%"></th></tr></thead><tbody>
    ${Object.entries(porClase).map(([f, c]) => `<tr><td><code>${esc(f)}</code></td><td class="num">${c.muertos}/${c.total}</td>
      <td>${barra(c.muertos, c.total - c.muertos)}</td></tr>`).join('')}</tbody></table>`;
  renderTablaPit();
}

function renderTablaPit() {
  const soloVivos = $('#solo-vivos').checked;
  const filas = datos.pit.filter((m) => !soloVivos || !m.detectado).sort((a, b) => a.archivo.localeCompare(b.archivo) || a.linea - b.linea);
  $('#pit-tabla').innerHTML = filas.length ? `<table><thead><tr><th>Resultado</th><th>Dónde</th><th>Qué cambió PIT</th><th>Prueba que lo detectó</th></tr></thead><tbody>
    ${filas.map((m) => `<tr><td>${chip(m.estado)}</td>
      <td><code>${esc(m.archivo)}:${m.linea}</code><span class="sub">método ${esc(m.metodo.replace(/^lambda\$(\w+)\$\d+$/, '$1 (lambda)'))}</span></td>
      <td title="${esc(m.descripcion)}">${esc(mutacionES(m.descripcion))}</td>
      <td>${m.prueba ? `${esc(legible(m.prueba))}<span class="sub">${esc(m.clasePrueba)}</span>` : '—'}</td></tr>`).join('')}
    </tbody></table>` : `<p class="nota">${soloVivos ? '🎉 No hay mutantes vivos: todas las mutaciones fueron detectadas.' : 'Sin datos.'}</p>`;
}

// ------------------------------------------------------------------ Ejercicio B
function renderB() {
  const h2 = suitesDe('TransactionRepositoryTest')[0], pg = suitesDe('TransactionRepositoryPostgresTest')[0];
  const tarjeta = (s, motor, icono, detalle) => {
    const c = contar(s ? [s] : []);
    return `<div class="panel bd"><div class="bd__motor">${icono} ${motor}</div><div class="bd__detalle">${detalle}</div>
      <div class="bd__cifras"><div><b>${c.ok}/${c.total}</b><span>pasaron</span></div><div><b>${s ? seg(s.tiempo) : '—'}</b><span>tiempo de las pruebas</span></div></div>
      ${barra(c.ok, c.fail, c.skip)}${c.total && c.skip === c.total ? '<p class="nota" style="margin-top:8px">⏭ Omitidas: Docker no estaba disponible.</p>' : ''}</div>`;
  };
  $('#bd-comparacion').innerHTML = tarjeta(h2, 'H2', '⚡', 'En memoria · <code>@DataJpaTest</code>')
    + tarjeta(pg, 'PostgreSQL 16', '🐳', 'Contenedor real en Docker · Testcontainers');

  const nombres = [...new Set([...(h2?.casos || []), ...(pg?.casos || [])].map((c) => c.nombre))].sort();
  const busca = (s, n) => s?.casos.find((c) => c.nombre === n);
  const celda = (x) => (x ? `${chip(x.estado)} <small class="nota">${seg(x.tiempo)}</small>` : '—');
  $('#bd-tabla').innerHTML = nombres.length ? `<table><thead><tr><th>Prueba</th><th>H2</th><th>PostgreSQL</th></tr></thead><tbody>
    ${nombres.map((n) => `<tr><td>${htmlPrueba(n)}</td><td>${celda(busca(h2, n))}</td><td>${celda(busca(pg, n))}</td></tr>`).join('')}
    </tbody></table>` : '<p class="nota">Sin datos.</p>';
}

// ------------------------------------------------------------------ Ejercicio C
function renderC() {
  const pact = datos.pact;
  if (pact) {
    $('#pact-meta').innerHTML = `Consumidor <b>${esc(pact.consumer?.name)}</b> → Proveedor <b>${esc(pact.provider?.name)}</b> ·
      Pact ${esc(pact.metadata?.pactSpecification?.version)} · ${pact.interactions.length} interacciones · archivo <code>pacts/${esc(pact.consumer?.name)}-${esc(pact.provider?.name)}.json</code>`;
    const ordenadas = [...pact.interactions].sort((a, b) => a.response.status - b.response.status);
    $('#pact-interacciones').innerHTML = ordenadas.map((i) => {
      const ok = i.response.status < 400;
      return `<div class="interaccion"><h4>${ok ? '✅ Caso de éxito' : '❌ Caso de error'}: ${esc(i.description)}</h4>
        <div class="estado-prov">Estado del proveedor: <i>${esc((i.providerStates || []).map((p) => p.name).join(', ') || '—')}</i></div>
        <div class="http"><div class="http__linea">Request <code>${esc(i.request.method)} ${esc(i.request.path)}</code></div><pre>${esc(JSON.stringify(i.request.body, null, 2))}</pre></div>
        <div class="http"><div class="http__linea">Response <span class="chip ${ok ? 'chip--ok' : 'chip--fail'}">HTTP ${esc(i.response.status)}</span></div>
          <pre>${esc(JSON.stringify(i.response.body, null, 2))}</pre></div></div>`;
    }).join('');
  } else {
    $('#pact-meta').textContent = 'No se encontró el contrato Pact.';
    $('#pact-interacciones').innerHTML = '';
  }
  const grupo = (titulo, casos) => `<p class="nota" style="margin:10px 0 2px"><b>${esc(titulo)}</b></p>${listaCasos(casos)}`;
  $('#pact-pruebas').innerHTML = grupo('Consumidor: el cliente entiende cada respuesta del contrato', casosDe('PaymentClientPactTest'))
    + grupo('Proveedor: la API real cumple cada interacción', casosDe('PaymentProviderPactTest').sort(ordenIdx));
  $('#wiremock-pruebas').innerHTML = listaCasos(casosDe('PaymentClientWireMockTest').sort((a, b) => a.nombre.localeCompare(b.nombre)));
}

// ------------------------------------------------------------------ Todas las pruebas
function renderSuites() {
  const q = ($('#buscar').value || '').toLowerCase();
  const html = datos.suites.map((s) => {
    const casos = s.casos.filter((c) => !q || c.nombre.toLowerCase().includes(q) || nombrePrueba(c.nombre).titulo.toLowerCase().includes(q) || s.clase.toLowerCase().includes(q));
    if (!casos.length) return '';
    const c = contar([{ ...s, casos }]);
    const ej = { commission: 'A', transaction: 'B', payment: 'C' }[s.clase.replace(PAQ, '').split('.')[0]] || '';
    return `<details class="suite" ${q || c.fail ? 'open' : ''}><summary>
        <span class="letra" style="width:26px;height:26px;font-size:.8rem">${ej}</span>
        <span class="suite__nombre">${esc(claseCorta(s.clase))}</span><span>${c.ok}/${c.total}</span>
        ${c.fail ? chip('fail') : c.skip === c.total ? chip('skip') : chip('ok')}<span class="nota" style="margin:0">${seg(s.tiempo)}</span></summary>
      <table><tbody>${casos.map((x) => `<tr><td style="width:110px">${chip(x.estado)}</td><td>${htmlPrueba(x.nombre)}
        ${x.mensaje ? `<div class="error-msg">${esc(x.mensaje)}</div>` : ''}</td><td class="num">${seg(x.tiempo)}</td></tr>`).join('')}</tbody></table></details>`;
  }).join('');
  $('#suites').innerHTML = html || '<p class="nota">Sin resultados.</p>';
}

// ------------------------------------------------------------------ Rúbrica
function renderRubrica() {
  const okTodos = (casos) => casos.length > 0 && casos.every((c) => c.estado === 'ok');
  const p = pitStats();
  const limites = casosDe('CommissionServiceTest', 'calculaSegunElTramo');
  const redondeo = casosDe('CommissionServiceTest', 'redondeaHalfUp');
  const h2 = casosDe('TransactionRepositoryTest'), pg = casosDe('TransactionRepositoryPostgresTest');
  const bordes = h2.filter((c) => /incluyeAmbosExtremos|excluyeLoQueQuedaFuera|mesCompleto/.test(c.nombre));
  const statuses = (datos.pact?.interactions || []).map((i) => i.response.status);
  const wm = casosDe('PaymentClientWireMockTest');
  const enlace = (archivo, texto) => `<a href="${GITHUB}${archivo}" target="_blank" rel="noopener">${texto} ↗</a>`;

  const criterios = [
    { titulo: 'Ejercicio A · Pruebas unitarias y mutation testing', max: 3.5, items: [
      [okTodos(limites) && limites.length >= 9, `Borde de cada tramo: en el límite, uno antes y uno después (${limites.length} casos)`, '999,99 · 1000,00 · 1000,01 · 9999,99 · 10000,00 · 10000,01'],
      [okTodos(redondeo), `Redondeo HALF_UP (${redondeo.length} casos)`, '0,005 → 0,01 · 20,005 → 20,01 · 0,0049 → 0,00'],
      [okTodos(casosDe('CommissionServiceTest', 'montoNegativo')), 'Monto negativo lanza excepción', 'montoNegativoLanzaExcepcion'],
      [true, 'Estructura Preparar → Ejecutar → Verificar y nombres que describen el comportamiento', 'comentarios en cada prueba del código'],
      [p.pct >= 90, `Informe de PIT con análisis de mutantes vivos (${p.muertos}/${p.total} eliminados)`, enlace('INFORME_PIT.md', 'INFORME_PIT.md: 52 % → 100 %, 13 mutantes analizados')],
    ] },
    { titulo: 'Ejercicio B · Integración con base de datos', max: 3, items: [
      [okTodos(bordes) && bordes.length >= 3, '@DataJpaTest cubre el rango: dentro, en los bordes y fuera', 'incluyeAmbosExtremos · excluyeLoQueQuedaFueraPorUnSegundo · mesCompleto…'],
      [okTodos(pg) && pg.length === h2.length, `La misma prueba corre en PostgreSQL con Testcontainers (${pg.filter((c) => c.estado === 'ok').length}/${h2.length})`,
        pg.some((c) => c.estado === 'skip') ? '⚠ omitidas: abre Docker Desktop' : 'postgres:16-alpine en Docker'],
      [true, 'Explica las diferencias frente a H2', enlace('LEEME.md#diferencias-entre-h2-y-postgres-y-por-qué-importan', 'LEEME: tabla de 10 diferencias')],
    ] },
    { titulo: 'Ejercicio C · Contratos con Pact y WireMock', max: 2.5, items: [
      [statuses.some((s) => s < 400) && statuses.some((s) => s >= 400), 'El contrato cubre éxito y al menos un error', `estados HTTP en el contrato: ${statuses.join(', ') || '—'}`],
      [okTodos(casosDe('PaymentProviderPactTest')), 'Describe e implementa la verificación del proveedor', 'PaymentProviderPactTest + sección en el LEEME'],
      [okTodos(wm) && wm.length >= 2, `WireMock simula al menos dos respuestas con pruebas del consumidor (${wm.length})`, '200 · 402 · 4xx/5xx · timeout · conexión cortada · JSON inválido'],
    ] },
    { titulo: 'Entrega reproducible y declaración del uso de IA', max: 1, items: [
      [datos.estado?.estado === 'ok', 'Todas las pruebas pasan con un solo comando descrito en el LEEME', '<code>mvn clean verify</code> (o <code>docker compose up</code>)'],
      (() => {
        const caps = datos.capturas || [];
        const verde = caps.some((n) => n.startsWith('01-')), pit = caps.some((n) => n.startsWith('02-'));
        return verde && pit
          ? [true, `Capturas de las pruebas en verde y del informe de PIT (${caps.length} en capturas/)`, caps.map((n) => `<code>${esc(n)}</code>`).join(' · ')]
          : ['manual', 'Capturas de las pruebas en verde y del informe de PIT', 'agregar en <code>capturas/</code> al menos 01-pruebas-en-verde.png y 02-informe-pit.png'];
      })(),
      [true, 'Declaración de la herramienta de IA: para qué y qué se cambió por criterio propio', enlace('LEEME.md#-declaración-del-uso-de-ia', 'LEEME: Declaración del uso de IA')],
    ] },
  ];

  let total = 0, max = 0;
  const html = criterios.map((cr) => {
    const fallos = cr.items.filter(([ok]) => ok === false).length;
    const manual = cr.items.filter(([ok]) => ok === 'manual').length;
    const pts = fallos ? Math.max(cr.max * 0.6, cr.max - fallos * cr.max * 0.2) : manual ? cr.max * 0.6 : cr.max;
    total += pts; max += cr.max;
    return `<div class="criterio"><div class="criterio__cab"><h3>${esc(cr.titulo)}</h3>
      <span class="criterio__pts" style="color:${pts === cr.max ? 'var(--ok)' : 'var(--skip)'}">${pts.toFixed(1)} / ${cr.max}</span></div>
      <ul>${cr.items.map(([ok, txt, ev]) => `<li><span class="icono">${ok === true ? '✅' : ok === 'manual' ? '⚠️' : '❌'}</span>
        <span>${esc(txt)} ${ok === 'manual' ? '<span class="chip chip--skip">manual</span>' : ''}<span class="evidencia">${ev}</span></span></li>`).join('')}</ul></div>`;
  }).join('');
  $('#rubrica').innerHTML = html;
  $('#rubrica-total').innerHTML = `<div class="panel rubrica-total"><div class="rubrica-total__nota" style="color:${total >= 9 ? 'var(--ok)' : 'var(--skip)'}">${total.toFixed(1)} / ${max}</div>
    <div><b>Estimación según la rúbrica</b><p class="nota" style="margin:0">${total >= max
      ? 'Todos los criterios se cumplen con evidencia.'
      : `Con las capturas en <code>capturas/</code>, la entrega llega a ${max} / ${max}.`}</p></div></div>`;
}

// =====================================================================================
// Navegación por pestañas
// =====================================================================================
const VISTAS = ['resumen', 'docker', 'a', 'b', 'c', 'pruebas', 'rubrica'];
const vistaActual = () => (VISTAS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'resumen');
function mostrarVista() {
  const v = vistaActual();
  document.querySelectorAll('.vista').forEach((s) => s.classList.toggle('vista--activa', s.id === `vista-${v}`));
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('tab--activa', t.dataset.vista === v));
  window.scrollTo({ top: 0 });
  if (v === 'docker') { cargarLog().then(renderDocker); cargarDocker(); }
}
window.addEventListener('hashchange', mostrarVista);
$('#solo-vivos').addEventListener('change', renderTablaPit);
$('#buscar').addEventListener('input', renderSuites);
$('#btn-ejecutar').addEventListener('click', ejecutarPruebas);
window.ejecutarPruebas = ejecutarPruebas;

mostrarVista();
tick();
tickDocker();
