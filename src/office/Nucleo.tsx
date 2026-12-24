import { Link } from 'react-router-dom';
import type { Slug } from '../domain/types';
import type { Actividad } from './actividad';
import { porSlug } from '../domain/departamentos';
import { NUCLEO, TRAZAS } from './salas';
import logo from '../assets/logo-learn5.png';

/* En el orden de las agujas del reloj, para que cada tramo del anillo quede
   del lado de su sala. */
const ANILLO: Slug[] = ['strategy', 'creative', 'innovation', 'tech', 'finance', 'operations', 'growth'];
const PASO = 360 / ANILLO.length;

const punto = (r: number, grados: number) => {
  const a = ((grados - 90) * Math.PI) / 180;
  return `${(100 + r * Math.cos(a)).toFixed(2)} ${(100 + r * Math.sin(a)).toFixed(2)}`;
};
const arco = (i: number) =>
  `M${punto(90, i * PASO - PASO / 2 + 3)} A90 90 0 0 1 ${punto(90, i * PASO + PASO / 2 - 3)}`;

/** Las trazas de luz que unen el núcleo con cada sala. */
export function CapaTrazas({ actividad }: { actividad: Record<Slug, Actividad> }) {
  return (
    <svg className="capa capa-trazas" viewBox="0 0 1536 1024" aria-hidden="true">
      {(Object.keys(TRAZAS) as Slug[]).map((slug) => (
        <g key={slug} className={`traza ${actividad[slug].situacion}`}>
          <path className="halo" d={TRAZAS[slug]} />
          <path className="hilo" d={TRAZAS[slug]} />
          <path className="pulso" d={TRAZAS[slug]} pathLength={100} />
        </g>
      ))}
    </svg>
  );
}

/** El centro de la oficina: por aquí entran las instrucciones, y el anillo
    enseña qué departamentos tienen encargos. */
export function Nucleo({ actividad }: { actividad: Record<Slug, Actividad> }) {
  const total = Object.values(actividad).reduce((n, a) => n + a.abiertas, 0);
  const cuenta = total === 0 ? 'Sin encargos abiertos' : total === 1 ? '1 encargo abierto' : `${total} encargos abiertos`;
  return (
    <Link
      to="/trabajo"
      className={`nucleo${total > 0 ? ' activo' : ''}`}
      style={{ left: `${NUCLEO.x}%`, top: `${NUCLEO.y}%`, width: `${NUCLEO.ancho}%` }}
      aria-label={`Núcleo Learn5: dar una instrucción. ${cuenta}`}
    >
      <svg viewBox="0 0 200 200" aria-hidden="true">
        {ANILLO.map((slug, i) => (
          <path key={slug} d={arco(i)} className={`tramo ${actividad[slug].situacion}`}
                style={{ ['--c' as any]: porSlug(slug)?.color }} />
        ))}
        <circle className="graduado" cx="100" cy="100" r="79" />
      </svg>
      <span className="lente">
        <img src={logo} alt="" />
        <span className="cuenta">{cuenta}</span>
      </span>
    </Link>
  );
}
