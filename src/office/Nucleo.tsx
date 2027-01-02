import { Link } from 'react-router-dom';
import type { Slug } from '../domain/types';
import type { Actividad } from './actividad';
import { porSlug } from '../domain/departamentos';
import { SEDE } from './recursos';
import logo from '../assets/logo-learn5.png';

/* En el orden de las agujas del reloj desde arriba, como están en la planta:
   cada tramo del anillo queda delante de su sala. */
const ANILLO: Slug[] = ['strategy', 'creative', 'innovation', 'tech', 'lobby', 'finance', 'operations', 'growth'];
/** Un círculo en el suelo, visto en isométrica. */
const APLANA = Math.sin((35.26 * Math.PI) / 180);

const punto = (r: number, grados: number) => {
  const a = ((grados - 90) * Math.PI) / 180;
  return `${(100 + r * Math.cos(a)).toFixed(2)} ${((100 + r * Math.sin(a)) * APLANA).toFixed(2)}`;
};
const arco = (i: number) => `M${punto(91, i * 45 - 19)} A91 ${(91 * APLANA).toFixed(2)} 0 0 1 ${punto(91, i * 45 + 19)}`;

/** Las trazas de luz que unen el núcleo con cada sala. El pulso solo corre si
    alguna especialidad de esa sala consta como trabajando. */
export function CapaTrazas({ actividad, vivas }: { actividad: Record<Slug, Actividad>; vivas: Set<Slug> }) {
  return (
    <svg className="capa capa-trazas" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {ANILLO.map((slug) => {
        const [a, b] = SEDE.trazas[slug];
        const d = `M${a} L${b}`;
        return (
          <g key={slug} className={`traza ${actividad[slug].situacion}${vivas.has(slug) ? ' viva' : ''}`}>
            <path className="hilo" d={d} vectorEffect="non-scaling-stroke" />
            <path className="pulso" d={d} vectorEffect="non-scaling-stroke" />
          </g>
        );
      })}
    </svg>
  );
}

/** El atrio: por aquí entran las instrucciones, y el anillo enseña qué
    departamentos tienen encargos. */
export function Nucleo({ actividad }: { actividad: Record<Slug, Actividad> }) {
  const total = Object.values(actividad).reduce((n, a) => n + a.abiertas, 0);
  const cuenta = total === 0 ? 'Sin tareas abiertas' : total === 1 ? '1 tarea abierta' : `${total} tareas abiertas`;
  return (
    <Link
      to="/trabajo"
      className={`nucleo${total > 0 ? ' activo' : ''}`}
      style={{ left: `${SEDE.nucleo[0]}%`, top: `${SEDE.nucleo[1]}%`, width: `${SEDE.radio * 2}%`, aspectRatio: `1 / ${APLANA}` }}
      aria-label={`Núcleo Learn5: dar una instrucción. ${cuenta}`}
    >
      <svg viewBox={`0 0 200 ${(200 * APLANA).toFixed(2)}`} aria-hidden="true">
        {ANILLO.map((slug, i) => (
          <path key={slug} d={arco(i)} className={`tramo ${actividad[slug].situacion}`}
                style={{ ['--c' as any]: porSlug(slug)?.color }} />
        ))}
      </svg>
      <span className="lente">
        <img src={logo} alt="" />
        <span className="cuenta">{cuenta}</span>
      </span>
    </Link>
  );
}
