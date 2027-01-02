import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useBandeja } from '../data/bandeja';
import { useDatos } from '../data/provider';
import { porSlug } from '../domain/departamentos';
import type { Slug } from '../domain/types';

/* Aprobación humana para envíos externos, publicaciones y decisiones
   sensibles (brief §12). Nada se ejecuta desde aquí. */
export function ColaAprobaciones({ slug }: { slug?: Slug }) {
  const { datos, resolverAprobacion, escribible } = useDatos();
  const lista = (datos?.aprobaciones ?? []).filter((a) => (slug ? a.departamento === slug : true));
  const pend = lista.filter((a) => a.estado === 'pendiente');

  const propuestas = (useBandeja().ultima?.propuestas ?? []).filter((p) => !slug || p.trabajo.departamento === slug);

  if (!lista.length && !propuestas.length) return <p className="aviso">Nada espera tu decisión.</p>;

  return (
    <div className="agentes">
      {propuestas.map((p) => (
        <div key={p.codigo} className="agente" style={{ ['--c' as any]: porSlug(p.trabajo.departamento)?.color }}>
          <span className="av" aria-hidden="true"><ShieldCheck size={16} /></span>
          <span><b>{p.trabajo.titulo || p.codigo}</b><small>Registrar la propuesta · {p.codigo}</small></span>
          <Link className="mini p" style={{ marginLeft: 'auto' }} to="/trabajo">Decidir</Link>
        </div>
      ))}
      {lista.map((a) => (
        <div key={a.id} className="agente" style={{ ['--c' as any]: porSlug(a.departamento)?.color }}>
          <span className="av" aria-hidden="true"><ShieldCheck size={16} /></span>
          <span>
            <b>{a.resumen}</b>
            <small>{a.tipo} · {a.solicitante} · {porSlug(a.departamento)?.nombre}</small>
          </span>
          {a.estado === 'pendiente' && escribible ? (
            <span className="acc" style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
              <button className="mini p" onClick={() => resolverAprobacion(a.id, 'aprobada')}>Aprobar</button>
              <button className="mini" onClick={() => resolverAprobacion(a.id, 'rechazada')}>Rechazar</button>
            </span>
          ) : a.estado === 'pendiente' ? (
            <Link className="mini p" style={{ marginLeft: 'auto' }} to={datos?.mandatos.some((m) => m.id === a.id) ? '/mandatos' : '/trabajo'}>Decidir</Link>
          ) : (
            <span className={`estado${a.estado === 'aprobada' ? ' working' : ''}`}>
              {a.estado}
            </span>
          )}
        </div>
      ))}
      {pend.length > 0 && escribible && (
        <p className="aviso">Las acciones externas (envíos, publicaciones, gastos) requieren esta aprobación y no se ejecutan solas.</p>
      )}
    </div>
  );
}
