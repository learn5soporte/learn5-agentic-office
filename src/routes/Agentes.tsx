import { Link, useSearchParams } from 'react-router-dom';
import { useDatos } from '../data/provider';
import { DEPTOS_SIN_LOBBY } from '../domain/departamentos';
import { ESTADO_FICHA } from '../domain/estados';
import { rolesDe } from '../domain/roles';
import type { EstadoFicha } from '../domain/types';
import { TarjetaEspecialidad } from '../components/EquiposOficina';

const ESTADOS = Object.keys(ESTADO_FICHA) as EstadoFicha[];

export function Agentes() {
  const { datos, cargando } = useDatos();
  const [params, setParams] = useSearchParams();
  const area = params.get('departamento') ?? '';
  const estado = params.get('estado') ?? '';
  const poner = (clave: string, valor: string) => setParams((p) => { if (valor) p.set(clave, valor); else p.delete(clave); return p; });
  if (!datos) return cargando ? <p className="aviso" role="status">Abriendo la oficina…</p> : null;

  const grupos = DEPTOS_SIN_LOBBY.filter((d) => !area || d.slug === area)
    .map((d) => ({ d, roles: rolesDe(d.slug).filter((r) => !estado || datos.fichas[r.id].estado === estado) }))
    .filter((g) => g.roles.length);
  const activas = Object.values(datos.fichas).filter((f) => f.estado !== 'configurada').length;

  return (
    <div className="pila">
      <section className="tarjeta" aria-label="Filtrar especialidades">
        <div className="titulo-seccion"><h1 style={{ fontSize: 22 }}>Agentes IA</h1><p>{Object.keys(datos.fichas).length} especialidades · {activas === 0 ? 'ninguna con encargos' : `${activas} con encargos`}</p></div>
        <p className="vacio-txt" style={{ marginBottom: 14 }}>Cada una es una especialidad configurada que ejecuta ChatGPT, Claude o una persona. Ninguna es una sesión de IA conectada: su estado sale de los encargos guardados.</p>
        <div className="en-fila">
          <div className="campo"><label htmlFor="filtro-roles">Área</label>
            <select id="filtro-roles" value={area} onChange={(e) => poner('departamento', e.target.value)}>
              <option value="">Todas las áreas</option>
              {DEPTOS_SIN_LOBBY.map((d) => <option key={d.slug} value={d.slug}>{d.nombre}</option>)}
            </select></div>
          <div className="campo"><label htmlFor="filtro-estado">Estado</label>
            <select id="filtro-estado" value={estado} onChange={(e) => poner('estado', e.target.value)}>
              <option value="">Todos los estados</option>
              {ESTADOS.map((e) => <option key={e} value={e}>{ESTADO_FICHA[e].nombre}</option>)}
            </select></div>
        </div>
      </section>
      {grupos.map(({ d, roles }) => (
        <section className="pila-corta" key={d.slug}>
          <div className="titulo-seccion" style={{ marginBottom: 0 }}><h2>{d.nombre}</h2><p><Link to={`/departments/${d.slug}`}>Entrar en su espacio</Link></p></div>
          <div className="hq-teams">{roles.map((r) => <TarjetaEspecialidad key={r.id} rol={r} ficha={datos.fichas[r.id]} />)}</div>
        </section>
      ))}
      {!grupos.length && <p className="aviso">Ninguna especialidad cumple ese filtro. <Link to="/agentes">Ver todas</Link>.</p>}
    </div>
  );
}
