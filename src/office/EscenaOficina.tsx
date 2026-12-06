import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DEPARTAMENTOS, porSlug } from '../domain/departamentos';
import type { Agente, Slug, Tarea } from '../domain/types';
import { estadoVisible } from '../components/TarjetaAgente';
import { CapaPersonajes } from './CapaPersonajes';
import { ROTULOS, SALAS, estilo } from './salas';
import base from '../assets/office-base.webp';
import movil from '../assets/office-mobile.webp';
import './escena.css';

/* La escena se compone en capas independientes:
   1 arte (el render, sin controles)   2 personajes   3 rótulos   4 hotspots.
   Los hotspots son botones reales sobre porcentajes del encuadre: el arte nunca
   es clicable y los nombres no dependen de la imagen (brief §04 y §08). */
export function EscenaOficina({ tareas, agentes, demo, animar }: {
  tareas: Tarea[]; agentes: Agente[]; demo: boolean; animar: boolean;
}) {
  const ir = useNavigate();
  const [activa, setActiva] = useState<Slug | null>(null);

  const abiertas = (s: Slug) =>
    tareas.filter((t) => t.departamento === s && !['approved', 'completed', 'cancelled'].includes(t.estado)).length;
  const alerta = (s: Slug) =>
    tareas.some((t) => t.departamento === s && (t.estado === 'blocked' || t.estado === 'failed'));
  const trabajando = (s: Slug) =>
    agentes.filter((a) => a.departamento === s && estadoVisible(a.estado, a.ultimoLatido) === 'working').length;

  return (
    <div className="escena">
      <div className={`lienzo${activa ? ' con-foco' : ''}`}>
        <div className="capa capa-arte">
          <picture>
            {/* mismo encuadre 3:2 en ambos recursos: los porcentajes valen para los dos */}
            <source media="(max-width: 680px)" srcSet={movil} />
            <img src={base} alt="Sede circular de Learn5 en corte frontal: cuatro niveles de oficinas acristaladas, atrio central con la escultura del infinito y recepción." />
          </picture>
        </div>

        <CapaPersonajes agentes={demo ? agentes : []} animar={animar} />

        <div className="capa capa-rotulos" aria-hidden="true">
          {DEPARTAMENTOS.map((d, i) => {
            const n = abiertas(d.slug);
            const w = trabajando(d.slug);
            return (
              <span
                key={d.slug}
                className={`rotulo-flot${activa === d.slug ? ' activo' : ''}`}
                style={{ left: `${ROTULOS[d.slug].x}%`, top: `${ROTULOS[d.slug].y}%`, ['--c' as any]: d.color }}
              >
                <b className="num">{i + 1}</b>
                <span className="txt">
                  <b>{d.nombre}</b>
                  <i>{d.rotulo}</i>
                </span>
                <span className="cifras">
                  {alerta(d.slug) && <em className="alerta" title="bloqueos o fallos">!</em>}
                  {w > 0 && <em className={`vivo${animar ? ' late' : ''}`} title={`${w} agentes ejecutando`} />}
                  {n > 0 && <em className="n">{n}</em>}
                </span>
              </span>
            );
          })}
        </div>

        <div className="capa capa-hotspots">
          {DEPARTAMENTOS.map((d) => (
            <button
              key={d.slug}
              className="sala"
              style={{ ...estilo(SALAS[d.slug]), ['--c' as any]: d.color }}
              onMouseEnter={() => setActiva(d.slug)}
              onMouseLeave={() => setActiva(null)}
              onFocus={() => setActiva(d.slug)}
              onBlur={() => setActiva(null)}
              onClick={() => ir(`/departments/${d.slug}`)}
              aria-label={`${d.nombre} — ${d.rotulo}. ${abiertas(d.slug)} tareas abiertas${alerta(d.slug) ? ', con alertas' : ''}`}
            />
          ))}
        </div>
      </div>

      <ol className="lista-salas">
        {DEPARTAMENTOS.map((d, i) => (
          <li key={d.slug}>
            <button style={{ ['--c' as any]: d.color }} onClick={() => ir(`/departments/${d.slug}`)}>
              <span className="n">{i + 1}</span>
              <span className="t">{d.nombre}</span>
              {abiertas(d.slug) > 0 && <span className="c">{abiertas(d.slug)}</span>}
            </button>
          </li>
        ))}
      </ol>

      <p className="pie-escena">
        {demo
          ? 'Render arquitectónico del documento maestro. Los rótulos, las cifras y los marcadores de agente son de la capa de datos, no de la imagen, y corresponden al conjunto de demostración.'
          : 'Render arquitectónico del documento maestro. En modo real la escena no muestra cifras ni presencia de agentes mientras no haya datos verificados.'}
      </p>
    </div>
  );
}
