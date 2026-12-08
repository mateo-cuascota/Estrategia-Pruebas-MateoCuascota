/* Dashboard de la Estrategia de Pruebas.
 * Lee los reportes que deja el servicio "pruebas" en /resultados:
 *   estado.json                       → estado de la ejecución
 *   surefire-reports/TEST-*.xml       → resultado de cada prueba (JUnit)
 *   pit-reports/mutations.xml         → mutantes de PIT
 *   pacts/*.json                      → contrato Pact
 */
const R = '/resultados';
const PAQ = 'ec.edu.pruebas.';
let ultimoEstado = null;
let datos = { suites: [], pit: [], pact: null, estado: null };

// ------------------------------------------------------------ utilidades
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = (a, b) => (b ? Math.round((a * 1000) / b) / 10 : 0);
const seg = (s) => `${Number(s).toFixed(s < 10 ? 2 : 1)} s`;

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

function chipEstado(st) {
  const m = {
    ok: ['chip--ok', '✔ Pasó'], fail: ['chip--fail', '✘ Falló'], skip: ['chip--skip', '⏭ Omitida'],
    KILLED: ['chip--ok', 'Eliminado'], TIMED_OUT: ['chip--ok', 'Eliminado (timeout)'], MEMORY_ERROR: ['chip--ok', 'Eliminado (memoria)'],
    SURVIVED: ['chip--fail', 'Vivo'], NO_COVERAGE: ['chip--skip', 'Sin cobertura'],
  }[st] || ['chip--info', st];
  return `<span class="chip ${m[0]}">${m[1]}</span>`;
}

function barra(ok, fail, skip) {
  const t = ok + fail + skip || 1;
  return `<div class="barra" title="${ok} ok · ${fail} fallos · ${skip} omitidas">
    <span class="ok" style="width:${(ok / t) * 100}%"></span>
    <span class="fail" style="width:${(fail / t) * 100}%"></span>
    <span class="skip" style="width:${(skip / t) * 100}%"></span></div>`;
}

// ------------------------------------------------------------ carga de datos
async function cargarSuites() {
  const lista = await getJSON(`${R}/surefire-reports/`);
  const archivos = lista.filter((f) => f.type === 'file' && /^TEST-.*\.xml$/.test(f.name));
  const suites = await Promise.all(archivos.map(async (f) => {
    const doc = await getXML(`${R}/surefire-reports/${encodeURIComponent(f.name)}`);
    const ts = doc.querySelector('testsuite');
    const clase = f.name.replace(/^TEST-/, '').replace(/\.xml$/, '');
    const casos = [...doc.querySelectorAll('testcase')].map((tc) => {
      const falla = tc.querySelector('failure, error');
      const estado = falla ? 'fail' : tc.querySelector('skipped') ? 'skip' : 'ok';
      return {
        nombre: tc.getAttribute('name'),
        tiempo: parseFloat(tc.getAttribute('time') || '0'),
        estado,
        mensaje: falla ? (falla.getAttribute('message') || falla.textContent || '').slice(0, 400) : '',
      };
    });
    return {
      clase,
      etiqueta: ts?.getAttribute('name') || clase,
      tiempo: parseFloat(ts?.getAttribute('time') || '0'),
      casos,
    };
  }));
  return suites.filter((s) => s.casos.length > 0).sort((a, b) => a.clase.localeCompare(b.clase));
}

async function cargarPit() {
  const doc = await getXML(`${R}/pit-reports/mutations.xml`);
  return [...doc.querySelectorAll('mutation')].map((m) => {
    const t = (tag) => m.querySelector(tag)?.textContent || '';
    const kt = t('killingTest') || t('killingTests');
    const metodo = (kt.match(/(?:method|test-template):([^(\]]+)/) || [])[1] || '';
    const nested = (kt.match(/nested-class:(\w+)/) || [])[1];
    const claseTest = (kt.match(/class:[\w.]*?\.(\w+)\]/) || [])[1] || '';
    return {
      estado: m.getAttribute('status'),
      detectado: m.getAttribute('detected') === 'true',
      archivo: t('sourceFile'),
      linea: t('lineNumber'),
      metodo: t('mutatedMethod'),
      descripcion: t('description'),
      prueba: metodo ? `${claseTest}${nested ? '.' + nested : ''}.${metodo}` : '',
    };
  });
}

async function cargarPact() {
  const lista = await getJSON(`${R}/pacts/`);
  const f = lista.find((x) => x.name.endsWith('.json'));
  return f ? getJSON(`${R}/pacts/${encodeURIComponent(f.name)}`) : null;
}

async function cargarTodo() {
  const [suites, pit, pact] = await Promise.allSettled([cargarSuites(), cargarPit(), cargarPact()]);
  datos.suites = suites.status === 'fulfilled' ? suites.value : [];
  datos.pit = pit.status === 'fulfilled' ? pit.value : [];
  datos.pact = pact.status === 'fulfilled' ? pact.value : null;
  render();
}

// ------------------------------------------------------------ estado de ejecución
async function revisarEstado() {
  let estado;
  try { estado = await getJSON(`${R}/estado.json`); } catch { estado = null; }
  datos.estado = estado;
  const el = $('#estado');
  if (!estado) {
    el.className = 'estado estado--vacio'; el.textContent = 'Sin resultados';
    $('#vacio').hidden = false;
  } else if (estado.estado === 'ejecutando') {
    el.className = 'estado estado--ejecutando'; el.textContent = '⏳ Ejecutando pruebas…';
    $('#vacio').hidden = true;
  } else {
    const ok = estado.estado === 'ok';
    el.className = `estado ${ok ? 'estado--ok' : 'estado--fallo'}`;
    const fin = new Date(estado.fin).toLocaleString('es-EC');
    el.textContent = `${ok ? '✔ BUILD SUCCESS' : '✘ BUILD FAILURE'} · ${fin}`;
    $('#vacio').hidden = true;
  }
  const clave = JSON.stringify(estado);
  if (clave !== ultimoEstado) {
    ultimoEstado = clave;
    if (estado && estado.estado !== 'ejecutando') await cargarTodo();
  }
}

// ------------------------------------------------------------ render
const deEjercicio = (pref) => datos.suites.filter((s) => s.clase.startsWith(PAQ + pref));
function contar(suites) {
  const c = { ok: 0, fail: 0, skip: 0, tiempo: 0 };
  suites.forEach((s) => { c.tiempo += s.tiempo; s.casos.forEach((x) => c[x.estado]++); });
  c.total = c.ok + c.fail + c.skip;
  return c;
}
const corto = (clase) => clase.replace(PAQ, '').replace(/^[a-z]+\./, '').replace('$', ' › ');

function render() {
  renderResumen();
  renderA();
  renderB();
  renderC();
  renderSuites();
}

function renderResumen() {
  const c = contar(datos.suites);
  const muertos = datos.pit.filter((m) => m.detectado).length;
  const pitPct = pct(muertos, datos.pit.length);
  const dur = datos.estado?.duracionSeg;
  $('#kpis').innerHTML = [
    ['', c.total, 'pruebas ejecutadas'],
    ['kpi--ok', c.ok, 'pasaron'],
    [c.fail ? 'kpi--fail' : '', c.fail, 'fallaron'],
    [c.skip ? 'kpi--skip' : '', c.skip, 'omitidas'],
    [pitPct >= 90 ? 'kpi--ok' : 'kpi--fail', datos.pit.length ? `${pitPct}%` : '—', `PIT (${muertos}/${datos.pit.length} mutantes)`],
    ['', dur != null ? `${dur}s` : '—', 'duración del build'],
  ].map(([cls, v, e]) => `<div class="kpi ${cls}"><div class="kpi__valor">${esc(v)}</div><div class="kpi__etiqueta">${esc(e)}</div></div>`).join('');

  const tarjetas = [
    ['A', 'Unit + Mockito + PIT', '#ejercicio-a', [['Pruebas unitarias', contar(deEjercicio('commission'))], ['PIT', null, `${muertos}/${datos.pit.length} eliminados`]]],
    ['B', 'Integración con BD', '#ejercicio-b', [
      ['H2 (@DataJpaTest)', contar(datos.suites.filter((s) => s.clase.endsWith('TransactionRepositoryTest')))],
      ['PostgreSQL (Testcontainers)', contar(datos.suites.filter((s) => s.clase.endsWith('PostgresTest')))]]],
    ['C', 'Contratos Pact + WireMock', '#ejercicio-c', [
      ['Pact consumidor', contar(datos.suites.filter((s) => s.clase.endsWith('PaymentClientPactTest')))],
      ['Pact proveedor', contar(datos.suites.filter((s) => s.clase.endsWith('PaymentProviderPactTest')))],
      ['WireMock', contar(datos.suites.filter((s) => s.clase.endsWith('WireMockTest')))]]],
  ];
  $('#tarjetas-ejercicios').innerHTML = tarjetas.map(([letra, titulo, href, filas]) => {
    const falla = filas.some(([, c]) => c && c.fail > 0) || (letra === 'A' && pitPct < 90);
    return `<a class="ejercicio ${falla ? 'ejercicio--fallo' : ''}" href="${href}">
      <h3><span class="ejercicio__letra">${letra}</span>${esc(titulo)}</h3>
      <ul>${filas.map(([n, c, txt]) => `<li><span>${esc(n)}</span><span>${txt ? esc(txt)
        : `${c.ok}/${c.total} ${c.skip ? `· ${c.skip} omitidas ` : ''}${c.fail ? chipEstado('fail') : chipEstado(c.total ? (c.skip === c.total ? 'skip' : 'ok') : 'skip')}`}</span></li>`).join('')}</ul></a>`;
  }).join('');
}

function renderA() {
  const total = datos.pit.length;
  const muertos = datos.pit.filter((m) => m.detectado).length;
  const vivos = datos.pit.filter((m) => m.estado === 'SURVIVED').length;
  const sinCob = datos.pit.filter((m) => m.estado === 'NO_COVERAGE').length;
  const p = pct(muertos, total);
  $('#pit-resumen').innerHTML = total ? `
    <div class="puntaje"><span class="puntaje__num ${p < 90 ? 'puntaje__num--bajo' : ''}">${p}%</span>
      <span>de mutantes eliminados · umbral exigido 90 %</span></div>
    ${barra(muertos, vivos, sinCob)}
    <p class="nota" style="margin-top:10px">${muertos} eliminados · ${vivos} vivos · ${sinCob} sin cobertura · ${total} generados</p>`
    : '<p class="nota">No hay reporte de PIT.</p>';

  const porClase = {};
  datos.pit.forEach((m) => {
    const c = (porClase[m.archivo] ||= { total: 0, muertos: 0 });
    c.total++; if (m.detectado) c.muertos++;
  });
  $('#pit-clases').innerHTML = Object.keys(porClase).length ? `<table><thead><tr><th>Clase</th><th class="num">Eliminados</th><th style="width:40%"></th></tr></thead><tbody>
    ${Object.entries(porClase).map(([f, c]) => `<tr><td><code>${esc(f)}</code></td><td class="num">${c.muertos}/${c.total}</td><td>${barra(c.muertos, c.total - c.muertos, 0)}</td></tr>`).join('')}
    </tbody></table>` : '';

  renderTablaPit();
}

function renderTablaPit() {
  const soloVivos = $('#solo-vivos').checked;
  const filas = datos.pit
    .filter((m) => !soloVivos || !m.detectado)
    .sort((a, b) => a.archivo.localeCompare(b.archivo) || a.linea - b.linea);
  $('#pit-tabla').innerHTML = filas.length ? `<table><thead><tr>
      <th>Estado</th><th>Clase:línea</th><th>Método</th><th>Mutación</th><th>Prueba que lo elimina</th></tr></thead><tbody>
    ${filas.map((m) => `<tr><td>${chipEstado(m.estado)}</td><td><code>${esc(m.archivo)}:${esc(m.linea)}</code></td>
      <td><code>${esc(m.metodo)}</code></td><td>${esc(m.descripcion)}</td><td><code>${esc(m.prueba)}</code></td></tr>`).join('')}
    </tbody></table>` : `<p class="nota">${soloVivos ? '🎉 No hay mutantes vivos.' : 'Sin datos.'}</p>`;
}

function renderB() {
  const h2 = datos.suites.find((s) => s.clase.endsWith('TransactionRepositoryTest'));
  const pg = datos.suites.find((s) => s.clase.endsWith('TransactionRepositoryPostgresTest'));
  const tarjeta = (s, motor, detalle) => {
    const c = contar(s ? [s] : []);
    return `<div class="panel bd"><div class="bd__motor">${motor}</div><div class="bd__detalle">${detalle}</div>
      <div class="bd__cifras"><div><b>${c.ok}/${c.total}</b><span>pasaron</span></div>
      <div><b>${s ? seg(s.tiempo) : '—'}</b><span>tiempo de las pruebas</span></div></div>
      ${barra(c.ok, c.fail, c.skip)}${c.skip === c.total && c.total ? '<p class="nota" style="margin-top:8px">Omitidas: Docker no estaba disponible.</p>' : ''}</div>`;
  };
  $('#bd-comparacion').innerHTML =
    tarjeta(h2, 'H2', 'Base de datos en memoria · <code>@DataJpaTest</code>') +
    tarjeta(pg, 'PostgreSQL 16', 'Contenedor real · Testcontainers + <code>@ServiceConnection</code>');

  const nombres = [...new Set([...(h2?.casos || []), ...(pg?.casos || [])].map((c) => c.nombre))].sort();
  const busca = (s, n) => s?.casos.find((c) => c.nombre === n);
  $('#bd-tabla').innerHTML = nombres.length ? `<table><thead><tr><th>Prueba</th><th>H2</th><th>PostgreSQL</th></tr></thead><tbody>
    ${nombres.map((n) => {
      const a = busca(h2, n), b = busca(pg, n);
      return `<tr><td><code>${esc(n)}</code></td><td>${a ? chipEstado(a.estado) : '—'} <small>${a ? seg(a.tiempo) : ''}</small></td>
        <td>${b ? chipEstado(b.estado) : '—'} <small>${b ? seg(b.tiempo) : ''}</small></td></tr>`;
    }).join('')}</tbody></table>` : '<p class="nota">Sin datos.</p>';
}

function renderC() {
  const pact = datos.pact;
  if (pact) {
    $('#pact-meta').innerHTML = `Consumidor <b>${esc(pact.consumer?.name)}</b> → Proveedor <b>${esc(pact.provider?.name)}</b>
      · especificación Pact ${esc(pact.metadata?.pactSpecification?.version)} · ${pact.interactions.length} interacciones`;
    $('#pact-interacciones').innerHTML = pact.interactions.map((i) => {
      const ok = i.response.status < 400;
      return `<div class="interaccion">
        <h4>${ok ? '✅' : '❌'} ${esc(i.description)}</h4>
        <div class="estado-prov">Estado del proveedor: <i>${esc((i.providerStates || []).map((p) => p.name).join(', ') || i.providerState || '—')}</i></div>
        <div class="http"><div class="http__linea">Request · ${esc(i.request.method)} ${esc(i.request.path)}</div>
          <pre>${esc(JSON.stringify(i.request.body, null, 2))}</pre></div>
        <div class="http"><div class="http__linea">Response · <span class="chip ${ok ? 'chip--ok' : 'chip--fail'}">${esc(i.response.status)}</span></div>
          <pre>${esc(JSON.stringify(i.response.body, null, 2))}</pre></div></div>`;
    }).join('');
  } else {
    $('#pact-meta').textContent = 'No se encontró el contrato Pact.';
    $('#pact-interacciones').innerHTML = '';
  }

  const lista = (suites) => {
    const casos = suites.flatMap((s) => s.casos.map((c) => ({ ...c, suite: corto(s.clase) })));
    return casos.length ? `<ul class="lista-pruebas">${casos.map((c) => `<li><span><small>${esc(c.suite)}</small><br><code>${esc(c.nombre)}</code></span>${chipEstado(c.estado)}</li>`).join('')}</ul>`
      : '<p class="nota">Sin datos.</p>';
  };
  $('#pact-pruebas').innerHTML = lista(datos.suites.filter((s) => /Payment(Client|Provider)PactTest$/.test(s.clase)));
  $('#wiremock-pruebas').innerHTML = lista(datos.suites.filter((s) => s.clase.endsWith('WireMockTest')));
}

function renderSuites() {
  const q = ($('#buscar').value || '').toLowerCase();
  const html = datos.suites.map((s) => {
    const casos = s.casos.filter((c) => !q || c.nombre.toLowerCase().includes(q) || s.clase.toLowerCase().includes(q) || s.etiqueta.toLowerCase().includes(q));
    if (!casos.length) return '';
    const c = contar([{ ...s, casos }]);
    const etiqueta = s.etiqueta !== s.clase ? `<small>${esc(s.etiqueta)}</small>` : '';
    return `<details class="suite" ${q || c.fail ? 'open' : ''}><summary>
        <span class="suite__nombre">${esc(corto(s.clase))}${etiqueta}</span>
        <span>${c.ok}/${c.total}</span>
        <span>${c.fail ? chipEstado('fail') : c.skip === c.total ? chipEstado('skip') : chipEstado('ok')}</span>
        <span class="nota" style="margin:0">${seg(s.tiempo)}</span></summary>
      <table><tbody>${casos.map((x) => `<tr><td>${chipEstado(x.estado)}</td><td><code>${esc(x.nombre)}</code>
        ${x.mensaje ? `<div class="error-msg">${esc(x.mensaje)}</div>` : ''}</td><td class="num">${seg(x.tiempo)}</td></tr>`).join('')}</tbody></table>
      </details>`;
  }).join('');
  $('#suites').innerHTML = html || '<p class="nota">Sin resultados.</p>';
}

// ------------------------------------------------------------ eventos
$('#solo-vivos').addEventListener('change', renderTablaPit);
$('#buscar').addEventListener('input', renderSuites);

const tabs = [...document.querySelectorAll('.tab')];
function marcarTab() {
  let actual = tabs[0];
  tabs.forEach((t) => {
    const sec = document.querySelector(t.getAttribute('href'));
    if (sec && sec.getBoundingClientRect().top < 160) actual = t;
  });
  tabs.forEach((t) => t.classList.toggle('tab--activa', t === actual));
}
window.addEventListener('scroll', marcarTab, { passive: true });

revisarEstado();
setInterval(revisarEstado, 4000);
