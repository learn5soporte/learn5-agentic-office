import { Link } from 'react-router-dom';
import { porSlug } from '../domain/departamentos';
import { ESTADO_FICHA } from '../domain/estados';
import { rolesDe } from '../domain/roles';
import type { Ficha, Slug } from '../domain/types';
import { Figura } from './Figura';
import { ESCALA_SALA, MEDIDA, PLANO, SALA } from './recursos';
import './escena.css';

/** El espacio propio de un departamento, con su equipo dentro. Cada personaje
    lleva a la ficha de su especialidad. */
export function SalaDepartamento({ slug, fichas, animar }: { slug: Slug; fichas: Record<string, Ficha>; animar: boolean }) {
  const plano = PLANO[slug];
  const ancho = (MEDIDA.ancho * ESCALA_SALA * 100) / plano.metros;
  const roles = rolesDe(slug).sort((a, b) => plano.puestos[a.id][1] - plano.puestos[b.id][1]);
  return (
    <div className="sala-dep" style={{ aspectRatio: plano.proporcion, ['--c' as any]: porSlug(slug)?.color }}>
      <img className="fondo" src={SALA[slug]} alt={`El espacio de ${porSlug(slug)?.nombre}, en perspectiva isométrica`} />
      {roles.map((r) => {
        const [x, y] = plano.puestos[r.id];
        const estado = fichas[r.id].estado;
        return (
          <Link key={r.id} to={`/agentes/${r.id}`} className="personaje pulsable"
                aria-label={`${r.nombre}. ${ESTADO_FICHA[estado].nombre}. Ver ficha`}
                style={{ left: `${x}%`, top: `${y}%`, width: `${ancho}%`, ['--sube' as any]: `-${MEDIDA.pies[1]}%` }}>
            <Figura id={r.id} estado={estado} animar={animar} />
            <span className="placa" aria-hidden="true">{r.nombre}</span>
          </Link>
        );
      })}
    </div>
  );
}
