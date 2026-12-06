import { Activity, Bot, BarChart3 } from 'lucide-react';
import { useDatos } from '../data/provider';
import { porSlug } from '../domain/departamentos';
import { RejillaKPI } from '../components/RejillaKPI';
import { EstadoAgenteEtq } from '../components/TarjetaAgente';

const hora = (iso: string) => {
  try { return new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso)); }
  catch { return ''; }
};

export function PanelActividad() {
  const { datos, modo } = useDatos();
  if (!datos) return <aside className="actividad" />;

  const agentes = datos.agentes.filter((a) => a.estado !== 'offline');

  return (
    <aside className="actividad" aria-label="Actividad y estado">
      <section className="bloque">
        <h3><Activity size={15} aria-hidden="true" /> Actividad reciente
          <span className="cuenta">{modo === 'demo' ? 'demostración' : 'modo real'}</span>
        </h3>
        {datos.eventos.length === 0 ? (
          <p className="aviso">Sin actividad registrada. En modo real solo aparecen eventos verificados.</p>
        ) : datos.eventos.slice(0, 6).map((e) => {
          const d = porSlug(e.departamento);
          return (
            <article key={e.id} className="evento" style={{ ['--c' as any]: d?.color }}>
              <span className="ic" aria-hidden="true"><Activity size={14} /></span>
              <div>
                <b>{e.accion}</b>
                <small>{e.actor} · {d?.nombre}</small><br />
                <time dateTime={e.cuando}>{hora(e.cuando)}</time>
              </div>
            </article>
          );
        })}
      </section>

      <section className="bloque">
        <h3><BarChart3 size={15} aria-hidden="true" /> Indicadores del día</h3>
        <RejillaKPI indicadores={datos.indicadores.global ?? []} />
      </section>

      <section className="bloque">
        <h3><Bot size={15} aria-hidden="true" /> Agentes
          <span className="cuenta">{agentes.length}</span>
        </h3>
        {agentes.length === 0 ? (
          <p className="aviso">Sin agentes conectados.</p>
        ) : (
          <div className="agentes">
            {agentes.slice(0, 6).map((a) => (
              <div key={a.id} className="agente" style={{ ['--c' as any]: porSlug(a.departamento)?.color }}>
                <span className="av" aria-hidden="true"><Bot size={16} /></span>
                <span><b>{a.nombre}</b><small>{porSlug(a.departamento)?.nombre}</small></span>
                <EstadoAgenteEtq estado={a.estado} latido={a.ultimoLatido} />
              </div>
            ))}
          </div>
        )}
      </section>
    </aside>
  );
}
