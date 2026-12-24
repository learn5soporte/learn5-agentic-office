import { Bot } from 'lucide-react';
import type { Agente, EstadoAgente, Tarea } from '../domain/types';
import { porSlug } from '../domain/departamentos';

const NOMBRE: Record<EstadoAgente, string> = {
  idle: 'En espera', assigned: 'Con encargo', working: 'Ejecutando', waiting_approval: 'Espera aprobación',
  offline: 'Desconectado', error: 'Error', unknown: 'Sin estado',
};

/* «working» solo se muestra con latido vigente; si no, el estado es desconocido
   (brief §11: nunca derivar actividad de una animación). */
const VIGENCIA_MS = 30 * 60 * 1000;
export function estadoVisible(estado: EstadoAgente, latido: string | null, ahora = Date.now()): EstadoAgente {
  if (estado !== 'working') return estado;
  if (!latido) return 'unknown';
  const t = new Date(latido).getTime();
  return Number.isFinite(t) && ahora - t < VIGENCIA_MS ? 'working' : 'unknown';
}

export function EstadoAgenteEtq({ estado, latido }: { estado: EstadoAgente; latido: string | null }) {
  const e = estadoVisible(estado, latido);
  return <span className={`estado ${e}`}>{NOMBRE[e]}</span>;
}

/* La tarea en la que está cada agente: lo que se ve en la ficha y en la escena
   sale del mismo dato, no de una animación suelta. */
export function tareaDeAgente(tareas: Tarea[], agenteId: string): Tarea | undefined {
  const vivas = tareas.filter((t) => t.agenteId === agenteId && ['running', 'review', 'blocked'].includes(t.estado));
  return vivas[0] ?? tareas.find((t) => t.agenteId === agenteId);
}

export function TarjetaAgente({ agente, tarea }: { agente: Agente; tarea?: Tarea }) {
  const e = estadoVisible(agente.estado, agente.ultimoLatido);
  return (
    <div className="agente columna" style={{ ['--c' as any]: porSlug(agente.departamento)?.color }}>
      <div className="fila">
        <span className="av" aria-hidden="true"><Bot size={16} /></span>
        <span>
          <b>{agente.nombre}</b>
          <small>{agente.rol}</small>
        </span>
        <EstadoAgenteEtq estado={agente.estado} latido={agente.ultimoLatido} />
      </div>
      {tarea ? (
        <p className="vinculo">
          <span className={`punto-estado ${e}`} aria-hidden="true" />
          {e === 'working' ? 'Ejecutando' : e === 'assigned' ? 'Tomó' : e === 'waiting_approval' ? 'Esperando aprobación en' : 'Asignado a'}:{' '}
          <b>{tarea.titulo}</b>
        </p>
      ) : (
        <p className="vinculo vacio">Sin tarea asignada.</p>
      )}
    </div>
  );
}
