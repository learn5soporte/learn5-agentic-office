import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen } from 'lucide-react';
import { porSlug } from '../domain/departamentos';
import { especialidad } from '../domain/especialidades';
import { equiposDe, rolesDelEquipo, urlProduccion } from '../domain/equipos';
import type { RolOperativo } from '../domain/roles';
import { abierta } from '../domain/tareas';
import type { Ficha, Instantanea } from '../domain/types';
import { EtiquetaEstado, Retrato } from '../office/Figura';
import './equipos.css';

/** Una especialidad en una línea: quién es, cómo está y el camino a su ficha. */
export function TarjetaEspecialidad({ rol, ficha }: { rol: RolOperativo; ficha: Ficha }) {
  const n = ficha.tareas.filter(abierta).length;
  return (
    <Link to={`/agentes/${rol.id}`} className="hq-role" style={{ ['--c' as any]: porSlug(rol.departamento)?.color }}>
      <Retrato id={rol.id} color={porSlug(rol.departamento)?.color} tam={54} />
      <span className="hq-role-txt">
        <strong>{rol.nombre}</strong>
        <small>{especialidad(rol.id)?.funcion}</small>
        <span className="hq-role-pie">
          <EtiquetaEstado estado={ficha.estado} />
          <small>{ficha.ejecutor}{n > 0 && ` · ${n === 1 ? '1 tarea abierta' : `${n} tareas abiertas`}`}</small>
        </span>
      </span>
      <ArrowRight className="hq-assign" size={18} aria-hidden="true" />
    </Link>
  );
}

export function EquiposDepartamento({ slug, datos }: { slug: string; datos: Instantanea }) {
  const equipos = equiposDe(slug);
  if (!equipos.length) return null;
  return (
    <section className="pila-corta" aria-label="Equipos y especialidades">
      <div className="titulo-seccion">
        <h2>{equipos.length === 1 ? 'Equipo' : 'Equipos'}</h2>
        <p>{equipos.reduce((n, e) => n + rolesDelEquipo(e).length, 0)} especialidades</p>
      </div>
      {slug === 'operations' && (
        <div className="hq-production">
          <BookOpen size={26} aria-hidden="true" />
          <div><strong>Producción instruccional completa</strong><p>Mapa de aprendizaje, guion, diseño visual, recursos y control de calidad. Un encargo con revisión independiente.</p></div>
          <Link className="boton p" to={urlProduccion}>Crear proyecto <ArrowRight size={15} aria-hidden="true" /></Link>
        </div>
      )}
      <div className="hq-teams">
        {equipos.map((e) => (
          <article key={e.id} className="hq-team">
            <header><h3>{e.nombre}</h3><p>{e.objetivo}</p></header>
            <div className="hq-roles">{rolesDelEquipo(e).map((r) => <TarjetaEspecialidad key={r.id} rol={r} ficha={datos.fichas[r.id]} />)}</div>
          </article>
        ))}
      </div>
    </section>
  );
}
