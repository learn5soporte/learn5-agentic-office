import { NavLink } from 'react-router-dom';
import { DEPARTAMENTOS } from '../domain/departamentos';
import { abierta } from '../domain/tareas';
import { useDatos } from '../data/provider';

const EXTRA = ['Proyectos', 'Resultados', 'Documentos', 'Configuración'];

export function Lateral({ abierta: visible, cerrar }: { abierta: boolean; cerrar: () => void }) {
  const { datos } = useDatos();
  const abiertas = (slug: string) =>
    datos?.tareas.filter((t) => t.departamento === slug && abierta(t)).length ?? 0;

  return (
    <nav className={`lateral${visible ? ' abierta' : ''}`} aria-label="Departamentos">
      <p className="grupo">Oficina</p>
      {DEPARTAMENTOS.map((d) => (
        <NavLink
          key={d.slug}
          to={d.slug === 'lobby' ? '/' : `/departments/${d.slug}`}
          end={d.slug === 'lobby'}
          onClick={cerrar}
          style={{ ['--c' as any]: d.color }}
          className={({ isActive }) => `nav-item${isActive ? ' activo' : ''}`}
        >
          <span className="pt" aria-hidden="true" />
          <span>{d.slug === 'lobby' ? 'Inicio / Lobby' : d.nombre}</span>
          {abiertas(d.slug) > 0 && <span className="pastilla">{abiertas(d.slug)}</span>}
        </NavLink>
      ))}

      <p className="grupo">Trabajo</p>
      <NavLink to="/mandatos" onClick={cerrar} className={({ isActive }) => `nav-item${isActive ? ' activo' : ''}`}>
        <span className="pt" aria-hidden="true" />
        <span>Mandatos de trabajo</span>
      </NavLink>
      <NavLink to="/trabajo" onClick={cerrar} className={({ isActive }) => `nav-item${isActive ? ' activo' : ''}`}>
        <span className="pt" aria-hidden="true" />
        <span>Encargos</span>
      </NavLink>

      <NavLink to="/agentes" onClick={cerrar} className={({ isActive }) => `nav-item${isActive ? ' activo' : ''}`}>
        <span className="pt" aria-hidden="true" /><span>Agentes IA</span>
      </NavLink>
      <p className="grupo">Pendiente · Sprint 2</p>
      {EXTRA.map((e) => (
        <span key={e} className="nav-item" aria-disabled="true" style={{ color: 'var(--slate)', cursor: 'not-allowed' }}>
          <span className="pt" aria-hidden="true" style={{ background: 'var(--line-2)' }} />
          {e}<span className="pastilla">pronto</span>
        </span>
      ))}

      <p className="lema">Enseña al presente,<br />imagina el futuro</p>
    </nav>
  );
}
