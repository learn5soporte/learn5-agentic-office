import { Link, useSearchParams } from 'react-router-dom';
import { useDatos } from '../data/provider';
import { DEPTOS_SIN_LOBBY } from '../domain/departamentos';
import { rolesDe, tareasDeRol } from '../domain/roles';
import { abierta } from '../domain/tareas';
import { Users, ArrowRight } from 'lucide-react';

export function Agentes() {
  const { datos } = useDatos();
  const [params, setParams] = useSearchParams();
  const filtro = params.get('departamento') ?? '';
  const departamentos = DEPTOS_SIN_LOBBY.filter(d => !filtro || d.slug === filtro);
  return <div className="pila">
    <header className="dep-cab" style={{ ['--c' as any]: 'var(--tech)' }}>
      <div><h1>Agentes IA</h1><p>Especialidades de la oficina y encargos reales por área.</p></div>
    </header>
    <section className="tarjeta" aria-label="Filtrar especialidades">
      <div className="titulo-seccion"><h2>Equipo operativo</h2></div>
      <p className="ayuda">Cada especialidad es un rol asignable a ChatGPT o Claude; no es una sesión autónoma. Los conteos proceden de encargos guardados, no de avatares.</p>
      <label htmlFor="filtro-roles">Área</label>
      <select id="filtro-roles" value={filtro} onChange={e => setParams(e.target.value ? {departamento:e.target.value} : {})}>
        <option value="">Todas las áreas</option>
        {DEPTOS_SIN_LOBBY.map(d => <option key={d.slug} value={d.slug}>{d.nombre}</option>)}
      </select>
    </section>
    {departamentos.map(d => <section className="pila-corta" key={d.slug} style={{ ['--c' as any]: d.color }}>
      <div className="titulo-seccion"><h2>{d.nombre}</h2><Link to={'/departments/'+d.slug}>Abrir área</Link></div>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,230px),1fr))',gap:12}}>
        {rolesDe(d.slug).map(rol => {
          const tareas = tareasDeRol(rol,datos?.tareas ?? []);
          const pendientes = tareas.filter(abierta);
          return <article className="tarjeta pila-corta" key={rol.id}>
            <div style={{display:'flex',alignItems:'center',gap:8,color:d.color}}>
              <Users size={19} aria-hidden="true"/><b>{rol.nombre}</b>
            </div>
            <p className="ayuda">{rol.entregable}</p>
            <p className="ayuda">{!datos?.conexion.conectado ? 'Sin datos de encargos' : pendientes.length ? pendientes.length+' encargos abiertos' : 'Sin encargos abiertos'}</p>
            {pendientes.length>0 && <ul>{pendientes.map(t => <li key={t.id}>{t.titulo} · {t.responsable}</li>)}</ul>}
            <Link className="boton" to={'/trabajo?departamento='+d.slug+'&rol='+rol.id}>Asignar encargo <ArrowRight size={15} aria-hidden="true"/></Link>
          </article>;
        })}
      </div>
    </section>)}
    {!departamentos.length && <p className="aviso">Área desconocida. <Link to="/agentes">Ver todas las áreas</Link>.</p>}
  </div>;
}
