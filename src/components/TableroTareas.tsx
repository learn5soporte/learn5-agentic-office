import type { Agente, EstadoTarea, Tarea } from '../domain/types';
import { useDatos } from '../data/provider';
import { estadoVisible } from './TarjetaAgente';

export const COLUMNAS: { id: EstadoTarea; t: string; siguiente?: EstadoTarea }[] = [
  { id: 'queued', t: 'En cola', siguiente: 'running' },
  { id: 'running', t: 'En curso', siguiente: 'review' },
  { id: 'blocked', t: 'Bloqueada', siguiente: 'running' },
  { id: 'review', t: 'En revisión', siguiente: 'approved' },
  { id: 'approved', t: 'Por publicar', siguiente: 'completed' },
  { id: 'completed', t: 'Cerrada' },
];

export const ETIQUETA: Record<EstadoTarea, string> = {
  queued: 'En cola', running: 'En curso', blocked: 'Bloqueada', review: 'En revisión',
  approved: 'Por publicar', completed: 'Cerrada', failed: 'Fallida', cancelled: 'Cancelada',
};

export function TableroTareas({ tareas, agentes = [] }: { tareas: Tarea[]; agentes?: Agente[] }) {
  const { moverTarea, escribible } = useDatos();
  const agente = (id?: string) => agentes.find((a) => a.id === id);
  const fallidas = tareas.filter((t) => t.estado === 'failed' || t.estado === 'cancelled');

  return (
    <>
      <div className="kanban">
        {COLUMNAS.map((c) => {
          const items = tareas.filter((t) => t.estado === c.id);
          return (
            <section key={c.id} className="col" aria-label={`${c.t}: ${items.length} tareas`}>
              <h4>{c.t}<span>{items.length}</span></h4>
              {items.map((t) => (
                <article key={t.id} className="tarea">
                  <b>{t.titulo}</b>
                  <div className="meta">
                    {agente(t.agenteId)?.nombre !== t.responsable && <span>{t.responsable}</span>}
                    {agente(t.agenteId) && (
                      <span className="agente-tag">
                        <span className={`punto-estado ${estadoVisible(agente(t.agenteId)!.estado, agente(t.agenteId)!.ultimoLatido)}`} aria-hidden="true" />
                        {agente(t.agenteId)!.nombre}
                      </span>
                    )}
                    {t.vence && <span>vence {t.vence}</span>}
                    {t.prioridad && <span>prioridad {t.prioridad}</span>}
                  </div>
                  {escribible && c.siguiente && (
                    <div className="acc">
                      <button className="mini p" onClick={() => moverTarea(t.id, c.siguiente!)}>
                        Pasar a {ETIQUETA[c.siguiente]}
                      </button>
                      {c.id !== 'blocked' && (
                        <button className="mini" onClick={() => moverTarea(t.id, 'blocked')}>Bloquear</button>
                      )}
                    </div>
                  )}
                </article>
              ))}
              {items.length === 0 && <p style={{ margin: '4px 6px', fontSize: 12, color: 'var(--slate)' }}>Vacío</p>}
            </section>
          );
        })}
      </div>
      {fallidas.length > 0 && (
        <p className="aviso amarillo" style={{ marginTop: 'var(--s2)' }}>
          {fallidas.length === 1 ? '1 tarea fallida o cancelada' : `${fallidas.length} tareas fallidas o canceladas`}:{' '}
          {fallidas.map((t) => t.titulo).join(' · ')}
        </p>
      )}
    </>
  );
}
