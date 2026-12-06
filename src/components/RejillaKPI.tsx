import type { Indicador } from '../domain/types';

const fecha = (iso: string | null) => {
  if (!iso) return 'sin cálculo';
  try { return new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)); }
  catch { return ''; }
};

/* Cada indicador muestra fuente, fecha y definición; «Sin datos» cuando
   corresponde (brief §08). Nunca se rellena un hueco con una cifra inventada. */
export function RejillaKPI({ indicadores }: { indicadores: Indicador[] }) {
  if (!indicadores.length) {
    return <p className="aviso">Sin datos. No hay una fuente verificada conectada para estos indicadores.</p>;
  }
  return (
    <div className="rejilla-kpi">
      {indicadores.map((i) => {
        const vacio = i.valor === null || i.valor === 'Sin datos';
        return (
          <div key={i.clave} className={`kpi${vacio ? ' vacio' : ''}`} title={i.definicion}>
            <div className="v">{vacio ? 'Sin datos' : `${i.valor}${i.unidad ? ' ' + i.unidad : ''}`}</div>
            <div className="k">{i.etiqueta}</div>
            <span className="f">{i.fuente} · {fecha(i.calculado)}</span>
          </div>
        );
      })}
    </div>
  );
}
