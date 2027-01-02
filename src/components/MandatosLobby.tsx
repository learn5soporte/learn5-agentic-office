import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { porSlug } from '../domain/departamentos';
import type { Instantanea, Mandato } from '../domain/types';
import './equipos.css';

const ESTADO: Record<Mandato['estado'], string> = {
  por_autorizar: 'Por autorizar', en_marcha: 'En marcha', por_cerrar: 'Por cerrar', cerrado: 'Cerrado', cancelado: 'Cancelado',
};

/** La entrada de trabajo: se describe una necesidad y la oficina la reparte. */
export function MandatosLobby({ datos }: { datos: Instantanea }) {
  const abiertos = datos.mandatos.filter((m) => !['cerrado', 'cancelado'].includes(m.estado));
  return (
    <section className="entrada-mandatos" aria-labelledby="titulo-mandatos">
      <div>
        <h2 id="titulo-mandatos">¿Qué necesita la empresa?</h2>
        <p>Descríbelo y la oficina propone qué departamentos participan, quién hace cada parte y quién la revisa. Nada empieza sin tu autorización.</p>
      </div>
      <Link className="abrir" to="/mandatos">Nuevo mandato de trabajo <ArrowRight size={17} aria-hidden="true" /></Link>
      {abiertos.length > 0 && (
        <ul aria-label="Mandatos abiertos">
          {abiertos.map((m) => (
            <li key={m.id}><Link to="/mandatos">{m.titulo}
              <small>{ESTADO[m.estado]} · {m.entregadas} de {m.partes} partes entregadas · {m.departamentos.map((d) => porSlug(d)?.nombre).join(', ')}</small>
            </Link></li>
          ))}
        </ul>
      )}
    </section>
  );
}
