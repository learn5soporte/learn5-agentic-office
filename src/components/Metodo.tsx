import { CAPACIDADES, METODO, MERCADOS } from '../domain/metodo';

export function MetodoLearn5() {
  return (
    <section className="tarjeta">
      <div className="titulo-seccion">
        <h2>Método Learn5</h2>
        <p>Modelo de implementación · seis etapas</p>
      </div>
      <ol className="metodo" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {METODO.map((m) => (
          <li key={m.n} className="paso">
            <span className="n">{m.n}</span>
            <b>{m.t}</b>
            <small>{m.d}</small>
          </li>
        ))}
      </ol>

      <div className="titulo-seccion" style={{ marginTop: 'var(--s4)' }}>
        <h2>Capacidades</h2>
        <p>La IA atraviesa las cuatro</p>
      </div>
      <div className="caps">
        {CAPACIDADES.map((c) => (
          <div key={c.t} className="cap">
            <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: 'var(--turquoise)', marginTop: 6, flex: '0 0 10px' }} />
            <span><b>{c.t}</b><small>{c.d}</small></span>
          </div>
        ))}
      </div>
      <p style={{ margin: 'var(--s3) 0 0', fontSize: 12, color: 'var(--slate)' }}>
        Mercados: {MERCADOS.join(' · ')}. Fuente: learn5.pro/soluciones.
      </p>
    </section>
  );
}
