import { Link, useParams } from 'react-router-dom';
import { porSlug } from '../domain/departamentos';
import { rolesDe } from '../domain/roles';
import { useDatos } from '../data/provider';
import { RejillaKPI } from '../components/RejillaKPI';
import { TableroTareas } from '../components/TableroTareas';
import { TarjetaAgente, tareaDeAgente } from '../components/TarjetaAgente';
import { ColaAprobaciones } from '../components/ColaAprobaciones';
import { Entregables, Historial } from '../components/Historial';
import { actividadDe } from '../office/actividad';
import { ICONOS } from '../office/iconos';
import { SalaDepartamento } from '../office/SalaDepartamento';
import { EquiposDepartamento } from '../components/EquiposOficina';
import { SolicitudTrabajo } from '../components/SolicitudTrabajo';

const SECCIONES = [['equipo', 'Equipo'], ['tareas', 'Tareas'], ['actividad', 'Actividad'], ['entregables', 'Entregables'], ['indicadores', 'Indicadores']];

/* La dirección ya usa la almohadilla (HashRouter), así que no valen los
   enlaces `#seccion`. */
function saltar(id: string) {
  const e = document.getElementById(id);
  e?.scrollIntoView({ block: 'start' });
  e?.focus({ preventScroll: true });
}

export function Departamento() {
  const { slug = '' } = useParams();
  const dep = porSlug(slug);
  const { datos, cargando, reducido } = useDatos();

  if (!dep || dep.slug === 'lobby') {
    return (
      <div className="tarjeta">
        <h1>Departamento no encontrado</h1>
        <p>Ese espacio no existe en la oficina. <Link to="/">Volver al Lobby</Link>.</p>
      </div>
    );
  }
  if (!datos) return cargando ? <p className="aviso" role="status">Abriendo la oficina…</p> : null;

  const tareas = datos.tareas.filter((t) => t.departamento === dep.slug);
  const agentes = datos.agentes.filter((a) => a.departamento === dep.slug);
  const fichas = rolesDe(dep.slug).map((r) => datos.fichas[r.id]);
  const Icono = ICONOS[dep.slug];
  const { texto, abiertas } = actividadDe(datos.tareas, dep.slug);

  return (
    <div className="pila" key={dep.slug}>
      <header className="dep-entrada" style={{ ['--c' as any]: dep.color }}>
        <div className="cab-dep">
          <Icono size={30} aria-hidden="true" />
          <div>
            <h1>{dep.nombre}</h1>
            <p>{dep.rotulo} · {dep.proposito}</p>
          </div>
          <span className="estado-dep">{!datos.conexion.conectado ? 'Oficina sin crear' : abiertas ? `${texto} · ${abiertas === 1 ? '1 tarea abierta' : `${abiertas} tareas abiertas`}` : 'Sin tareas abiertas'}</span>
        </div>
        <div className="marco"><SalaDepartamento slug={dep.slug} fichas={datos.fichas} animar={!reducido} /></div>
        <p className="leyenda">Pulsa un personaje para abrir la ficha de su especialidad. Solo se mueve si quien la ejecuta ha avisado de que está en ello.</p>
      </header>

      <nav className="saltos" aria-label="Secciones del departamento">
        {SECCIONES.map(([id, nombre]) => <button key={id} type="button" onClick={() => saltar(id)}>{nombre}</button>)}
      </nav>

      <div id="equipo" tabIndex={-1}><EquiposDepartamento slug={dep.slug} datos={datos} /></div>

      <section id="tareas" tabIndex={-1}>
        <div className="titulo-seccion">
          <h2>Tareas</h2>
          <p>{tareas.length} en total</p>
        </div>
        <TableroTareas tareas={tareas} agentes={agentes} />
      </section>

      <div className="dos-col">
        <section className="tarjeta" id="actividad" tabIndex={-1}>
          <div className="titulo-seccion"><h2>Actividad</h2><p>lo que consta en los encargos</p></div>
          <Historial eventos={datos.eventos.filter((e) => e.departamento === dep.slug)} vacio="Todavía no ha pasado nada en este departamento." />
        </section>
        <section className="tarjeta" id="entregables" tabIndex={-1}>
          <div className="titulo-seccion"><h2>Entregables</h2><p>resultados y evidencias</p></div>
          <Entregables fichas={fichas} vacio="Ninguna especialidad del departamento ha entregado un resultado todavía." />
        </section>
      </div>

      <section id="indicadores" tabIndex={-1}>
        <div className="titulo-seccion">
          <h2>Indicadores</h2>
          <p>con fuente, fecha y definición</p>
        </div>
        <RejillaKPI indicadores={datos.indicadores[dep.slug] ?? []} />
      </section>

      <div className="dos-col">
        <section className="tarjeta">
          <div className="titulo-seccion"><h2>Encargar trabajo</h2><p>para este departamento</p></div>
          <SolicitudTrabajo slug={dep.slug} />
        </section>

        <div className="pila">
          <section className="tarjeta">
            <div className="titulo-seccion"><h2>Quién lo ejecuta</h2><p>con encargos abiertos</p></div>
            {agentes.length === 0
              ? <p className="vacio-txt">Nadie tiene encargos abiertos aquí.</p>
              : <div className="agentes">{agentes.map((a) => (
                  <TarjetaAgente key={a.id} agente={a} tarea={tareaDeAgente(tareas, a.id)} />
                ))}</div>}
          </section>
          <section className="tarjeta">
            <div className="titulo-seccion"><h2>Esperan tu decisión</h2><p>de este departamento</p></div>
            <ColaAprobaciones slug={dep.slug} />
          </section>
        </div>
      </div>

      {dep.slug === 'growth' && datos.oportunidades.length > 0 && (
        <section className="tarjeta">
          <div className="titulo-seccion"><h2>Pipeline</h2><p>identificado → calificado → contacto aprobado → contactado → reunión → propuesta → negociación → ganado/perdido</p></div>
          <div className="agentes">
            {datos.oportunidades.map((o) => (
              <div key={o.id} className="agente">
                <span><b>{o.cuenta}</b><small>{o.segmento} · {o.capacidad} · verificado {o.verificado ?? 'sin fecha'}</small></span>
                <span className="estado">{o.etapa.replace('_', ' ')}</span>
              </div>
            ))}
          </div>
          <p style={{ margin: 'var(--s3) 0 0', fontSize: 12, color: 'var(--slate)' }}>
            El valor de pipeline queda en «Sin datos» mientras no haya montos confirmados por contrato. No se inventan cifras ni contactos.
          </p>
        </section>
      )}
    </div>
  );
}
