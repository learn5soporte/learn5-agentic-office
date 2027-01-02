import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Palette, Workflow, Compass, TrendingUp, Lightbulb, Wallet, Code2, Layers } from 'lucide-react';
import { DEPTOS_SIN_LOBBY } from '../domain/departamentos';
import { equiposDe, rolesDelEquipo, urlRol, urlProduccion } from '../domain/equipos';
import { tareasDeRol } from '../domain/roles';
import { abierta } from '../domain/tareas';
import type { Instantanea } from '../domain/types';
import './equipos.css';

const iconos = {strategy:Compass,growth:TrendingUp,creative:Palette,operations:Layers,innovation:Lightbulb,finance:Wallet,tech:Code2};
export function DirectorioOficina({datos}: {datos: Instantanea}) {
  return <section aria-label="Departamentos de la oficina" className="pila-corta">
    <div className="titulo-seccion"><h2>Departamentos</h2><Link to="/agentes">Ver todas las especialidades <ArrowRight size={14}/></Link></div>
    <div className="hq-grid">{DEPTOS_SIN_LOBBY.map(d => {
      const Icon = iconos[d.slug as keyof typeof iconos];
      const equipos = equiposDe(d.slug);
      const n = datos.tareas.filter(t=>t.departamento===d.slug && abierta(t)).length;
      return <Link key={d.slug} to={'/departments/'+d.slug} className="hq-area">
        <span className="hq-icon"><Icon size={22} aria-hidden="true"/></span>
        <span className="hq-area-main"><strong>{d.nombre}</strong><small>{d.rotulo}</small><small>{equipos.length} equipos · {datos.conexion.conectado ? n+' abiertos' : 'sin datos'}</small></span>
        <ArrowRight size={17} aria-hidden="true"/>
      </Link>
    })}</div>
  </section>;
}

export function EquiposDepartamento({slug, datos}:{slug:string;datos:Instantanea}) {
  const equipos = equiposDe(slug);
  if (!equipos.length) return null;
  return <section className="pila-corta" aria-label="Equipos y especialidades">
    <div className="titulo-seccion"><h2>Equipos del departamento</h2><p>{equipos.length} equipos · {equipos.reduce((n,e)=>n+rolesDelEquipo(e).length,0)} especialidades</p></div>
    {slug==='operations' && <div className="hq-production">
      <BookOpen size={26} aria-hidden="true"/>
      <div><strong>Producción instruccional completa</strong><p>Mapa de aprendizaje, guion, diseño visual, recursos y control de calidad. Un encargo con revisión independiente.</p></div>
      <Link className="boton p" to={urlProduccion}>Crear proyecto <ArrowRight size={15} aria-hidden="true"/></Link>
    </div>}
    <div className="hq-teams">{equipos.map(e => <article key={e.id} className="hq-team">
      <header><span className="hq-icon"><Workflow size={21} aria-hidden="true"/></span><div><h3>{e.nombre}</h3><p>{e.objetivo}</p></div></header>
      <div className="hq-roles">{rolesDelEquipo(e).map(r => {
        const n=tareasDeRol(r,datos.tareas).filter(abierta).length;
        return <Link key={r.id} to={urlRol(r)} className="hq-role">
          <span><strong>{r.nombre}</strong><small>{r.entregable}</small><small>{datos.conexion.conectado ? n+' encargos abiertos' : 'Sin datos de encargos'}</small></span>
          <span className="hq-assign" aria-label={'Asignar encargo: '+r.nombre}><ArrowRight size={18} aria-hidden="true"/></span>
        </Link>;
      })}</div>
    </article>)}</div>
    <p className="ayuda">Las especialidades se asignan a los ejecutores disponibles; no representan sesiones independientes conectadas.</p>
  </section>;
}
