import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { porSlug } from '../domain/departamentos';
import { useDatos } from '../data/provider';
import { RejillaKPI } from '../components/RejillaKPI';
import { TableroTareas } from '../components/TableroTareas';
import { TarjetaAgente, tareaDeAgente } from '../components/TarjetaAgente';
import { ColaAprobaciones } from '../components/ColaAprobaciones';
import { VistaSala } from '../office/VistaSala';
import { EquiposDepartamento } from '../components/EquiposOficina';
import { SolicitudTrabajo } from '../components/SolicitudTrabajo';

export function Departamento() {
  const { slug = '' } = useParams();
  const dep = porSlug(slug);
  const { datos, cargando } = useDatos();
  const [pest, setPest] = useState(0);

  if (!dep) {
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
  const kpis = datos.indicadores[dep.slug] ?? [];

  return (
    <div className="pila">
      <header className="dep-cab" style={{ ['--c' as any]: dep.color }}>
        <VistaSala slug={dep.slug} />
        <div>
          <h1>{dep.nombre}</h1>
          <p>{dep.rotulo} · {dep.proposito}</p>
        </div>
        <div className="conx">
          <b>{datos.conexion.conectado ? 'En uso' : 'Sin crear'}</b>
        </div>
      </header>

      <EquiposDepartamento slug={dep.slug} datos={datos} />

      <div className="pestanas" role="tablist" aria-label="Vistas del departamento">
        {dep.vistas.map((v, i) => (
          <button key={v} role="tab" aria-selected={pest === i} onClick={() => setPest(i)}>{v}</button>
        ))}
      </div>

      <section>
        <div className="titulo-seccion">
          <h2>Indicadores</h2>
          <p>con fuente, fecha y definición</p>
        </div>
        <RejillaKPI indicadores={kpis} />
      </section>

      <section>
        <div className="titulo-seccion">
          <h2>Tareas</h2>
          <p>{dep.vistas[pest]} · {tareas.length} en total</p>
        </div>
        <TableroTareas tareas={tareas} agentes={agentes} />
      </section>

      <div className="dos-col">
        <section className="tarjeta">
          <div className="titulo-seccion"><h2>Encargar trabajo</h2><p>para este departamento</p></div>
          <SolicitudTrabajo slug={dep.slug} />
        </section>

        <div className="pila">
          <section className="tarjeta">
            <div className="titulo-seccion"><h2>Agentes</h2><p>{agentes.length} asignados</p></div>
            <Link className="boton" to={'/agentes?departamento='+dep.slug}>Ver especialidades del área</Link>
            {agentes.length === 0
              ? <p className="aviso">Ningún agente tiene encargos abiertos aquí.</p>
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
