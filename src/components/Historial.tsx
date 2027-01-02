import type { Evento, Ficha } from '../domain/types';

export const fecha = (iso: string | null) => {
  if (!iso) return 'sin fecha';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 'sin fecha' : new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' }).format(d);
};

export function Historial({ eventos, vacio, tope = 8 }: { eventos: Evento[]; vacio: string; tope?: number }) {
  if (!eventos.length) return <p className="vacio-txt">{vacio}</p>;
  const fila = (e: Evento) => <li key={e.id}><b>{e.accion}</b><small>{e.actor} · <time dateTime={e.cuando}>{fecha(e.cuando)}</time></small></li>;
  return (
    <>
      <ul className="hitos">{eventos.slice(0, tope).map(fila)}</ul>
      {eventos.length > tope && (
        <details className="mas"><summary>Ver {eventos.length - tope} más</summary><ul className="hitos">{eventos.slice(tope).map(fila)}</ul></details>
      )}
    </>
  );
}

/** Lo que se aceptó y lo que demuestra que se entregó. Una cosa no es la otra. */
export function Entregables({ fichas, vacio }: { fichas: Ficha[]; vacio: string }) {
  const unicos = <T,>(lista: T[], clave: (x: T) => string) => [...new Map(lista.map((x) => [clave(x), x])).values()];
  const resultados = unicos(fichas.flatMap((f) => f.resultados), (r) => r.encargo);
  const evidencias = unicos(fichas.flatMap((f) => f.evidencias), (e) => e.encargo + e.texto);
  if (!resultados.length && !evidencias.length) return <p className="vacio-txt">{vacio}</p>;
  return (
    <ul className="hitos">
      {resultados.map((r) => (
        <li key={r.encargo}>
          <b>{r.titulo}</b><small>Resultado aceptado, versión {r.version} · {r.encargo} · {fecha(r.cuando)}</small>
          <details><summary>Leer el resultado</summary><pre tabIndex={0}>{r.texto}</pre></details>
        </li>
      ))}
      {evidencias.map((e) => (
        <li key={e.encargo + e.texto}>
          <b>{e.texto}</b><small>Evidencia de entrega · {e.encargo} · {fecha(e.cuando)}</small>
          {e.enlaces.map((u) => <div key={u}><a href={u} target="_blank" rel="noreferrer">{new URL(u).hostname}</a></div>)}
        </li>
      ))}
    </ul>
  );
}
