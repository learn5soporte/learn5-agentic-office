import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DEPARTAMENTOS } from '../domain/departamentos';
import { equiposDe } from '../domain/equipos';
import { ESTADO_FICHA } from '../domain/estados';
import { ROLES, rolesDe } from '../domain/roles';
import type { Ficha, Slug, Tarea } from '../domain/types';
import { actividadDe, type Actividad } from './actividad';
import { Figura, Retrato } from './Figura';
import { ICONOS } from './iconos';
import { CapaTrazas, Nucleo } from './Nucleo';
import { MEDIDA, SEDE } from './recursos';
import { ROTULOS } from './rotulos';
import sede from '../assets/hq/sede.webp';
import movil from '../assets/hq/sede-movil.webp';
import './escena.css';

const FIGURAS = ROLES.map((r) => ({ ...r, puesto: SEDE.puestos[r.id] })).sort((a, b) => a.puesto[1] - b.puesto[1]);
const ANCHO = (MEDIDA.ancho * SEDE.figura * 100) / SEDE.metros;

/* La escena se compone en capas independientes:
   1 arte (el render, sin controles)   2 suelos   3 trazas de luz
   4 personajes   5 zonas pulsables   6 núcleo   7 rótulos.
   Las zonas son botones reales con la forma de cada sala: el arte nunca es
   clicable y los nombres no dependen de la imagen (brief §04 y §08). */
export function EscenaOficina({ tareas, fichas, animar }: {
  tareas: Tarea[]; fichas: Record<string, Ficha>; animar: boolean;
}) {
  const ir = useNavigate();
  const [activa, setActiva] = useState<Slug | null>(null);
  const actividad = Object.fromEntries(
    DEPARTAMENTOS.map((d) => [d.slug, actividadDe(tareas, d.slug)]),
  ) as Record<Slug, Actividad>;
  const vivas = new Set<Slug>(ROLES.filter((r) => ESTADO_FICHA[fichas[r.id].estado].viva).map((r) => r.departamento));
  const cuantas = (n: number) => `${n} ${n === 1 ? 'tarea abierta' : 'tareas abiertas'}`;

  return (
    <div className={`escena${animar ? ' animada' : ''}`}>
      <div className={`lienzo${activa ? ' con-foco' : ''}`}>
        <div className="capa capa-arte">
          <picture>
            {/* mismo encuadre 3:2 en los dos recursos: los porcentajes valen para ambos */}
            <source media="(max-width: 680px)" srcSet={movil} />
            <img src={sede} alt="Sede circular de Learn5 en perspectiva isométrica: siete departamentos y la recepción alrededor de un atrio, con una fachada acristalada y jardín." />
          </picture>
        </div>

        <svg className="capa capa-suelos" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {DEPARTAMENTOS.map((d) => (
            <polygon key={d.slug} className={`suelo ${actividad[d.slug].situacion}${activa === d.slug ? ' activo' : ''}`}
                     points={SEDE.suelos[d.slug].join(' ')} style={{ ['--c' as any]: d.color }} vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        <CapaTrazas actividad={actividad} vivas={vivas} />

        <div className="capa capa-personajes" aria-hidden="true">
          {FIGURAS.map(({ id, departamento, puesto }) => (
            <span key={id} className={`personaje${activa && activa !== departamento ? ' aparte' : ''}`}
                  style={{ left: `${puesto[0]}%`, top: `${puesto[1]}%`, width: `${ANCHO}%`, ['--sube' as any]: `-${MEDIDA.pies[1]}%` }}>
              <Figura id={id} estado={fichas[id].estado} animar={animar} />
            </span>
          ))}
        </div>

        <div className="capa capa-hotspots">
          {DEPARTAMENTOS.map((d) => {
            const { situacion, abiertas, texto } = actividad[d.slug];
            return (
              <button
                key={d.slug}
                className={`sala ${situacion}`}
                style={{ clipPath: `polygon(${SEDE.suelos[d.slug].map(([x, y]) => `${x}% ${y}%`).join(', ')})` }}
                onMouseEnter={() => setActiva(d.slug)}
                onMouseLeave={() => setActiva(null)}
                onFocus={() => setActiva(d.slug)}
                onBlur={() => setActiva(null)}
                onClick={() => ir(d.slug === 'lobby' ? '/trabajo' : `/departments/${d.slug}`)}
                aria-label={`${d.nombre} — ${d.rotulo}. ${cuantas(abiertas)}. ${texto}`}
              />
            );
          })}
        </div>

        <Nucleo actividad={actividad} />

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
      </div>

      <p className="leyenda">
        Cada personaje es una especialidad configurada, no una sesión de IA conectada. Solo se mueve cuando quien la
        ejecuta ha avisado hace poco de que está en ello.
      </p>

      <ol className="lista-salas" aria-label="Departamentos">
        {DEPARTAMENTOS.filter((d) => d.slug !== 'lobby').map((d) => {
          const { situacion, abiertas, tarea, texto } = actividad[d.slug];
          const Icono = ICONOS[d.slug];
          const equipos = equiposDe(d.slug).length;
          const roles = rolesDe(d.slug);
          return (
            <li key={d.slug}>
              <button className={situacion} style={{ ['--c' as any]: d.color }}
                      onClick={() => ir(`/departments/${d.slug}`)}>
                <span className="ico" aria-hidden="true"><Icono size={18} /></span>
                <span className="t"><b>{d.nombre}</b><small>{equipos === 1 ? '1 equipo' : `${equipos} equipos`} · {roles.length} especialidades</small></span>
                {abiertas > 0 && <span className="c"><span className="sr">, abiertas: </span>{abiertas}</span>}
                <span className="caras">{roles.map((r) => <Retrato key={r.id} id={r.id} color={d.color} tam={32} />)}</span>
                <span className="s"><b>{texto}</b>{tarea && <span>{tarea.titulo}</span>}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
