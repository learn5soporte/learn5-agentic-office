import { Link, useParams } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { ETIQUETA } from '../components/TableroTareas';
import { Entregables, Historial } from '../components/Historial';
import { useDatos } from '../data/provider';
import { porSlug } from '../domain/departamentos';
import { EQUIPOS, urlRol } from '../domain/equipos';
import { ESPECIALIDADES, especialidad, type Especialidad as Esp } from '../domain/especialidades';
import { porRol } from '../domain/roles';
import type { Instantanea } from '../domain/types';
import { EJECUTORES } from '../manual/agentes';
import { EtiquetaEstado, Figura, Retrato } from '../office/Figura';
import '../components/equipos.css';

function Vecinos({ lista, datos }: { lista: Esp[]; datos: Instantanea }) {
  return (
    <div className="vecinos">
      {lista.map((e) => (
        <Link key={e.id} className="vecino" to={`/agentes/${e.id}`}>
          <Retrato id={e.id} color={porSlug(e.departamento)?.color} tam={36} />
          <span>{e.nombre}</span>
          <EtiquetaEstado estado={datos.fichas[e.id].estado} />
        </Link>
      ))}
    </div>
  );
}

/** La ficha de una especialidad. Lo de arriba es configuración; lo de abajo
    sale de los encargos reales. */
export function Especialidad() {
  const { rol: id } = useParams();
  const { datos, cargando, reducido } = useDatos();
  const e = especialidad(id);
  if (!e) {
    return (
      <div className="tarjeta">
        <h1>Especialidad no encontrada</h1>
        <p>Esa ficha no existe en la oficina. <Link to="/agentes">Ver todas las especialidades</Link>.</p>
      </div>
    );
  }
  if (!datos) return cargando ? <p className="aviso" role="status">Abriendo la oficina…</p> : null;

  const ficha = datos.fichas[e.id];
  const dep = porSlug(e.departamento)!;
  const quien = (x: string) => (x === 'humano' ? 'Una persona' : x);
  const activacion = (EJECUTORES[ficha.ejecutor] ?? EJECUTORES.humano).activacion;
  // con un encargo abierto manda su reparto, no el de la configuración
  const delEncargo = ficha.tareas.find((t) => !['completed', 'cancelled', 'failed'].includes(t.estado) && t.responsable !== ficha.ejecutor)?.responsable;
  const revisor = ficha.asignado === 'encargo' ? delEncargo ?? 'Nadie más en este encargo' : quien(e.revisor);
  const antes = e.depende.map(especialidad).filter((x): x is Esp => !!x);
  const despues = ESPECIALIDADES.filter((x) => x.depende.includes(e.id));
  const esHumano = !(ficha.ejecutor in EJECUTORES);

  return (
    <article className="pila" key={e.id} style={{ ['--c' as any]: dep.color }}>
      <header className="ficha-cab">
        <div className="podio"><span><Figura id={e.id} estado={ficha.estado} animar={!reducido} /></span></div>
        <div className="datos">
          <p className="ruta"><Link to={`/departments/${dep.slug}`}>{dep.nombre}</Link> · {EQUIPOS.find((x) => x.id === e.equipo)?.nombre}</p>
          <h1>{e.nombre}</h1>
          <p className="funcion">{e.funcion}</p>
          <p className="situacion"><EtiquetaEstado estado={ficha.estado} /> {ficha.motivo}</p>
          <dl className="quien">
            <div>
              <dt>{ficha.asignado === 'encargo' ? 'La ejecuta, según el encargo' : 'La ejecuta, si no se dice otra cosa'}</dt>
              <dd>{ficha.ejecutor}<small>{activacion}</small></dd>
            </div>
            <div><dt>Lo revisa</dt><dd>{revisor}<small>Nadie revisa su propio trabajo. La aprobación final es tuya.</small></dd></div>
            <div><dt>Conexión</dt><dd>{esHumano ? 'Trabajo de una persona' : 'Sin sesión de IA conectada'}<small>{esHumano ? 'Aquí no interviene ninguna IA.' : 'Es una especialidad configurada. La oficina solo sabe lo que se escribe en la bandeja.'}</small></dd></div>
          </dl>
          <div className="ficha-acc">
            <Link className="boton p" to={urlRol(porRol(e.id)!)}>Asignar encargo <ArrowRight size={15} aria-hidden="true" /></Link>
            <Link className="boton" to={`/departments/${dep.slug}`}>Ver su espacio</Link>
          </div>
        </div>
      </header>

      <div className="ficha-cols">
        <section className="tarjeta"><h2>Capacidades</h2><ul>{e.capacidades.map((x) => <li key={x}>{x}</li>)}</ul></section>
        <section className="tarjeta"><h2>Instrucciones operativas</h2><ol>{e.instrucciones.map((x) => <li key={x}>{x}</li>)}</ol></section>
        <section className="tarjeta"><h2>Entregables esperados</h2><ul>{e.entregables.map((x) => <li key={x}>{x}</li>)}</ul></section>
      </div>

      <div className="ficha-dos">
        <section className="tarjeta">
          <h2>Tareas asignadas</h2>
          {ficha.tareas.length === 0 ? <p className="vacio-txt">No tiene tareas.</p> : (
            <ul className="hitos">{ficha.tareas.map((t) => <li key={t.id}><b>{t.titulo}</b><small>{t.responsable} · {ETIQUETA[t.estado]}</small></li>)}</ul>
          )}
        </section>
        <section className="tarjeta">
          <h2>Dependencias</h2>
          {antes.length + despues.length === 0 && <p className="vacio-txt">No depende de otra especialidad, y ninguna depende de ella.</p>}
          {antes.length > 0 && <><h3>Necesita antes el resultado de</h3><Vecinos lista={antes} datos={datos} /></>}
          {despues.length > 0 && <><h3 style={{ marginTop: antes.length ? 16 : 0 }}>Su resultado lo necesitan</h3><Vecinos lista={despues} datos={datos} /></>}
        </section>
        <section className="tarjeta"><h2>Resultados y evidencias</h2><Entregables fichas={[ficha]} vacio="No ha entregado nada todavía." /></section>
        <section className="tarjeta"><h2>Historial</h2><Historial eventos={ficha.historial} vacio="Sin actividad registrada para esta especialidad." /></section>
      </div>
    </article>
  );
}
