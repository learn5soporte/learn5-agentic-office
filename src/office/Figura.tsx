import { Check, CircleAlert, Clock3, Inbox, Play, ScanSearch, type LucideIcon } from 'lucide-react';
import { ESTADO_FICHA } from '../domain/estados';
import type { EstadoFicha } from '../domain/types';
import { FIGURA, GESTO, MEDIDA, RETRATO } from './recursos';
import './figura.css';

const MARCA: Partial<Record<EstadoFicha, LucideIcon>> = {
  por_autorizar: Clock3, espera_decision: Clock3, encargada: Inbox, en_revision: ScanSearch,
  trabajando: Play, bloqueada: CircleAlert, entregada: Check,
};

export const MarcaEstado = ({ estado }: { estado: EstadoFicha }) => {
  const Icono = MARCA[estado];
  return Icono ? <i className="marca-estado"><Icono size={12} strokeWidth={3} /></i> : null;
};

/** El personaje de una especialidad. Solo se mueve si su ficha dice que hay
    alguien trabajando en ella; en los demás estados está quieto. */
export function Figura({ id, estado, animar }: { id: string; estado: EstadoFicha; animar: boolean }) {
  const { tono, viva } = ESTADO_FICHA[estado];
  return (
    <span className={`figura tono-${tono}${viva ? ' viva' : ''}`} aria-hidden="true"
          style={{ aspectRatio: `${MEDIDA.ancho} / ${MEDIDA.alto}`, ['--pies' as any]: `${MEDIDA.pies[1]}%` }}>
      {tono !== 'reposo' && <i className="aro" />}
      {viva && animar
        ? <i className="gesto" style={{ backgroundImage: `url(${GESTO[id]})` }} />
        : <img src={FIGURA[id]} alt="" draggable={false} decoding="async" />}
      <MarcaEstado estado={estado} />
    </span>
  );
}

export function Retrato({ id, color, tam = 48 }: { id: string; color?: string; tam?: number }) {
  return (
    <span className="retrato" aria-hidden="true" style={{ width: tam, height: tam, ['--c' as any]: color }}>
      <img src={RETRATO[id]} alt="" loading="lazy" />
    </span>
  );
}

export function EtiquetaEstado({ estado }: { estado: EstadoFicha }) {
  const { nombre, tono } = ESTADO_FICHA[estado];
  return <span className={`etiqueta-estado tono-${tono}`}>{nombre}</span>;
}
