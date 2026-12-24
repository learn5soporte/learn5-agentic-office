import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DEPARTAMENTOS } from '../domain/departamentos';
import type { Agente, Slug, Tarea } from '../domain/types';
import { actividadDe, type Actividad } from './actividad';
import { CapaPersonajes } from './CapaPersonajes';
import { ICONOS } from './iconos';
import { CapaTrazas, Nucleo } from './Nucleo';
import { ROTULOS, SALAS, estilo } from './salas';
import base from '../assets/office-base.webp';
import movil from '../assets/office-mobile.webp';
import './escena.css';

/* La escena se compone en capas independientes:
   1 arte (el render, sin controles)   2 trazas de luz   3 personajes
   4 rótulos   5 hotspots   6 núcleo.
   Los hotspots son botones reales sobre porcentajes del encuadre: el arte nunca
   es clicable y los nombres no dependen de la imagen (brief §04 y §08). */
export function EscenaOficina({ tareas, agentes, animar }: {
  tareas: Tarea[]; agentes: Agente[]; animar: boolean;
}) {
  const ir = useNavigate();
  const [activa, setActiva] = useState<Slug | null>(null);
  const actividad = Object.fromEntries(
    DEPARTAMENTOS.map((d) => [d.slug, actividadDe(tareas, d.slug)]),
  ) as Record<Slug, Actividad>;
  const cuantas = (n: number) => `${n} ${n === 1 ? 'tarea abierta' : 'tareas abiertas'}`;

  return (
    <div className={`escena${animar ? ' animada' : ''}`}>
      <div className={`lienzo${activa ? ' con-foco' : ''}`}>
        <div className="capa capa-arte">
          <picture>
            {/* mismo encuadre 3:2 en ambos recursos: los porcentajes valen para los dos */}
            <source media="(max-width: 680px)" srcSet={movil} />
            <img src={base} alt="Sede circular de Learn5 en corte frontal: cuatro niveles de oficinas acristaladas alrededor de un atrio de luz, y la recepción en la entrada." />
          </picture>
        </div>

        <CapaTrazas actividad={actividad} />
        <CapaPersonajes agentes={agentes} animar={animar} />

        <div className="capa capa-rotulos" aria-hidden="true">
          {DEPARTAMENTOS.map((d) => {
            const { situacion, abiertas, texto } = actividad[d.slug];
            const Icono = ICONOS[d.slug];
            return (
              <span
                key={d.slug}
                className={`rotulo-flot ${situacion}${activa === d.slug ? ' activo' : ''}`}
                style={{ left: `${ROTULOS[d.slug].x}%`, top: `${ROTULOS[d.slug].y}%`, ['--c' as any]: d.color }}
              >
                <b className="ico"><Icono size={14} strokeWidth={2.4} /></b>
                <span className="txt">
                  <b>{d.nombre}</b>
                  {situacion !== 'reposo' && <i>{texto}</i>}
                </span>
                {abiertas > 0 && <em className="n">{abiertas}</em>}
              </span>
            );
          })}
        </div>

        <div className="capa capa-hotspots">
          {DEPARTAMENTOS.map((d) => {
            const { situacion, abiertas, texto } = actividad[d.slug];
            return (
              <button
                key={d.slug}
                className={`sala ${situacion}`}
                style={{ ...estilo(SALAS[d.slug]), ['--c' as any]: d.color }}
                onMouseEnter={() => setActiva(d.slug)}
                onMouseLeave={() => setActiva(null)}
                onFocus={() => setActiva(d.slug)}
                onBlur={() => setActiva(null)}
                onClick={() => ir(`/departments/${d.slug}`)}
                aria-label={`${d.nombre} — ${d.rotulo}. ${cuantas(abiertas)}. ${texto}`}
              />
            );
          })}
        </div>

        <Nucleo actividad={actividad} />
      </div>

      <ol className="lista-salas" aria-label="Actividad por departamento">
        {DEPARTAMENTOS.map((d) => {
          const { situacion, abiertas, tarea, texto } = actividad[d.slug];
          const Icono = ICONOS[d.slug];
          return (
            <li key={d.slug}>
              <button className={situacion} style={{ ['--c' as any]: d.color }}
                      onClick={() => ir(`/departments/${d.slug}`)}>
                <span className="ico" aria-hidden="true"><Icono size={18} /></span>
                <span className="t"><b>{d.nombre}</b><small>{d.rotulo}</small></span>
                {abiertas > 0 && <span className="c"><span className="sr">, abiertas: </span>{abiertas}</span>}
                <span className="s"><b>{texto}</b>{tarea && <span>{tarea.titulo}</span>}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
