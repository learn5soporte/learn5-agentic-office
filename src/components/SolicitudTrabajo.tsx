import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useDatos } from '../data/provider';
import type { Slug } from '../domain/types';

/* Crear tarea con objetivo, restricciones, responsable y criterio de
   aceptación (brief §08, «Chat o solicitud de trabajo»). */
export function SolicitudTrabajo({ slug }: { slug: Slug }) {
  const { crearTarea, escribible } = useDatos();
  const [titulo, setTitulo] = useState('');
  const [objetivo, setObjetivo] = useState('');
  const [criterio, setCriterio] = useState('');
  const [responsable, setResponsable] = useState('Gelkin');
  const [vence, setVence] = useState('');
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  /* Guarda contra el doble clic. Acota el envío repetido desde la interfaz;
     no sustituye la idempotencia del servidor, que es la que de verdad
     protege ante una respuesta perdida. */
  const [enviando, setEnviando] = useState(false);

  if (!escribible) {
    return (
      <p style={{ margin: 0 }}>
        <Link className="mini p" style={{ padding: '9px 16px' }} to={`/trabajo?departamento=${slug}`}>Nuevo encargo</Link>
      </p>
    );
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError(''); setOk('');
    if (titulo.trim().length < 4) { setError('Escribe un título de al menos 4 caracteres.'); return; }
    if (criterio.trim().length < 4) { setError('Define el criterio de aceptación: sin él no se puede cerrar la tarea.'); return; }
    if (enviando) return;

    setEnviando(true);
    try {
      const resultado = await crearTarea({
        departamento: slug, titulo: titulo.trim(), objetivo: objetivo.trim(),
        criterioAceptacion: criterio.trim(), prioridad: 'media',
        responsable: responsable.trim() || 'Sin asignar', vence: vence || null,
      });

      if (!resultado.ok) {
        /* No se limpia nada: el operador conserva lo que escribió y puede
           reintentar sin volver a teclearlo. Y no se afirma que la tarea no
           exista: si la respuesta se perdió, pudo haberse creado. */
        setError(`${resultado.mensaje} Revisa antes de reintentar: puede haberse guardado.`);
        return;
      }

      setTitulo(''); setObjetivo(''); setCriterio(''); setVence('');
      setOk('Tarea creada en la columna «En cola».');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form className="pila" onSubmit={enviar} style={{ gap: 'var(--s2)' }}>
      <label>
        <span className="k" style={{ fontSize: 12, color: 'var(--slate)' }}>Título</span>
        <input value={titulo} onChange={(e) => setTitulo(e.target.value)} style={campo} placeholder="Qué hay que hacer" />
      </label>
      <label>
        <span className="k" style={{ fontSize: 12, color: 'var(--slate)' }}>Objetivo y restricciones</span>
        <textarea value={objetivo} onChange={(e) => setObjetivo(e.target.value)} style={{ ...campo, minHeight: 64 }} />
      </label>
      <label>
        <span className="k" style={{ fontSize: 12, color: 'var(--slate)' }}>Criterio de aceptación</span>
        <input value={criterio} onChange={(e) => setCriterio(e.target.value)} style={campo} placeholder="Cómo se sabe que quedó bien" />
      </label>
      <div style={{ display: 'flex', gap: 'var(--s2)', flexWrap: 'wrap' }}>
        <label style={{ flex: '1 1 160px' }}>
          <span className="k" style={{ fontSize: 12, color: 'var(--slate)' }}>Responsable</span>
          <input value={responsable} onChange={(e) => setResponsable(e.target.value)} style={campo} />
        </label>
        <label style={{ flex: '1 1 160px' }}>
          <span className="k" style={{ fontSize: 12, color: 'var(--slate)' }}>Vence</span>
          <input type="date" value={vence} onChange={(e) => setVence(e.target.value)} style={campo} />
        </label>
      </div>
      {error && <p style={{ margin: 0, color: 'var(--alert)', fontSize: 13 }} role="alert">{error}</p>}
      {ok && <p style={{ margin: 0, color: 'var(--ok)', fontSize: 13 }} role="status">{ok}</p>}
      <div>
        <button type="submit" className="mini p" style={{ padding: '9px 16px' }} disabled={enviando}>
          {enviando ? 'Creando…' : 'Crear tarea'}
        </button>
      </div>
    </form>
  );
}

const campo: React.CSSProperties = {
  width: '100%', border: '1px solid var(--line)', borderRadius: 'var(--r-sm)',
  padding: '9px 11px', background: 'var(--paper)', marginTop: 4,
};
