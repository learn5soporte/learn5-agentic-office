import type { Agente, Slug } from '../domain/types';
import { estadoVisible } from '../components/TarjetaAgente';
import { ALTO_PERSONAJE, PUESTOS } from './salas';
import { porSlug } from '../domain/departamentos';
import idle from '../assets/agent-idle.webp';

/* CAPA DE PERSONAJES · independiente del arte y de los controles.
   `agent-idle.webp` es una pose estática: el movimiento lo pone el CSS
   (respiración leve al ejecutar, latido del indicador al esperar aprobación) y
   se apaga entero con movimiento reducido. No hay sprites de caminar ni de
   trabajar: no se simula lo que no existe.
   En modo real sin agentes esta capa queda vacía: nunca inventa presencia. */
export function CapaPersonajes({ agentes, animar }: { agentes: Agente[]; animar: boolean }) {
  const porSala: Partial<Record<Slug, Agente[]>> = {};
  agentes.forEach((a) => { (porSala[a.departamento] ||= []).push(a); });

  return (
    <div className="capa capa-personajes" aria-hidden="true">
      {Object.entries(porSala).flatMap(([slug, lista]) =>
        (lista as Agente[]).slice(0, 3).map((a, i) => {
          const sala = slug as Slug;
          const puesto = PUESTOS[sala]?.[i];
          if (!puesto) return null;
          const e = estadoVisible(a.estado, a.ultimoLatido);
          if (e === 'offline') return null;
          const alto = ALTO_PERSONAJE[sala];
          return (
            <span
              key={a.id}
              className={`persona ${e}${animar ? ' animada' : ''}`}
              style={{
                left: `${puesto.x}%`,
                top: `${puesto.y}%`,
                height: `${alto}%`,
                width: `${alto * 0.729 * (1024 / 1536)}%`, // 280×384 sobre un encuadre 3:2
                ['--c' as any]: porSlug(sala)?.color,
              }}
              title={`${a.nombre} · ${e}`}
            >
              <img src={idle} alt="" />
              <i className="indicador" />
            </span>
          );
        }),
      )}
    </div>
  );
}
