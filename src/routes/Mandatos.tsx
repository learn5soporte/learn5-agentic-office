/* La entrada central: la persona cuenta lo que necesita, corrige el reparto que
   sugiere la oficina y lo autoriza una sola vez. Lo que sigue son encargos
   normales, que se atienden en su pantalla. */
import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, X } from 'lucide-react';
import { useOficina, type Hacer } from '../data/oficina';
import { porSlug } from '../domain/departamentos';
import { EQUIPOS } from '../domain/equipos';
import { ESPECIALIDADES, especialidad } from '../domain/especialidades';
import { AGENTES } from '../manual/agentes';
import {
  ESTADO_NECESIDAD, avances, codigoNecesidad, estadoNecesidad, faltaCerrar, ordenar, parteDe, problemasReparto, type Necesidad, type Parte,
} from '../manual/necesidades';
import type { Estado } from '../manual/oficina';
import { codigo, decidePersona, siguiente } from '../manual/trabajos';
import '../styles/trabajo.css';
import '../styles/mandatos.css';

const ABIERTOS = ['por_autorizar', 'en_marcha', 'por_cerrar'];
const CLASE = { por_autorizar: 'propuesto', en_marcha: 'activo', por_cerrar: 'por-publicar', cerrado: 'completado', cancelado: 'cancelado' } as const;

export function Mandatos() {
  const { estado, error, ocupado, hacer } = useOficina();
  const abiertos = estado?.necesidades.filter((n) => ABIERTOS.includes(estadoNecesidad(n, estado.trabajos))) ?? [];
  const cerrados = estado?.necesidades.filter((n) => !abiertos.includes(n)) ?? [];
  return (
    <div className="pila trabajo mandatos">
      <header className="trabajo-cab">
        <div>
          <h1>Mandatos de trabajo</h1>
          <p>Cuenta lo que necesitas. La oficina propone quién hace cada parte, tú lo corriges y lo autorizas una vez.</p>
        </div>
      </header>
      {error && <div className="aviso-fallo" role="alert"><span>{error}</span></div>}
      {estado === undefined && !error && <p className="aviso" role="status">Abriendo la oficina…</p>}
      {estado === null && <p className="aviso">Primero hay que <Link to="/trabajo">crear la oficina</Link>.</p>}
      {estado && (
        <fieldset className="sin-marco pila" disabled={ocupado} aria-busy={ocupado}>
          <Nueva hacer={hacer} />
          {abiertos.map((n) => <Ficha key={n.id} necesidad={n} estado={estado} hacer={hacer} />)}
          {cerrados.length > 0 && (
            <section className="pila-corta">
              <h2 className="rotulo">Terminados</h2>
              {cerrados.map((n) => (
                <details key={n.id} className="tarjeta cerrado">
                  <summary><b>{n.titulo}</b><Etiqueta necesidad={n} estado={estado} /></summary>
                  <Cuerpo necesidad={n} estado={estado} hacer={hacer} />
                </details>
              ))}
            </section>
          )}
        </fieldset>
      )}
    </div>
  );
}

function Nueva({ hacer }: { hacer: Hacer }) {
  const [parametros] = useSearchParams();
  const [titulo, setTitulo] = useState('');
  const [texto, setTexto] = useState('');
  const pedida = especialidad(parametros.get('rol'));
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    const bien = await hacer(async (o) => {
      const { persona } = (await o.leer())!;
      return o.registrarNecesidad(titulo, texto, pedida && ordenar([parteDe(pedida.id, titulo.trim(), persona)]));
    });
    if (bien) { setTitulo(''); setTexto(''); }
  };
  return (
    <form className="tarjeta formulario" onSubmit={enviar}>
      <h2>Nuevo mandato de trabajo</h2>
      {pedida && <p className="ayuda">Empieza por {pedida.nombre}. Después puedes añadir otras especialidades.</p>}
      <Campo id="m-titulo" etiqueta="Título">
        <input id="m-titulo" required pattern=".*\S.*" value={titulo} onChange={(e) => setTitulo(e.target.value)} />
      </Campo>
      <Campo id="m-texto" etiqueta="Qué necesitas">
        <textarea id="m-texto" required rows={5} value={texto} onChange={(e) => setTexto(e.target.value)}
                  placeholder="Para quién es, qué resultado esperas, para cuándo y con qué datos se cuenta." />
      </Campo>
      <div className="acciones"><button className="boton p" disabled={!titulo.trim() || !texto.trim()}>Proponer el reparto</button></div>
    </form>
  );
}

const Etiqueta = ({ necesidad: n, estado }: { necesidad: Necesidad; estado: Estado }) => {
  const e = estadoNecesidad(n, estado.trabajos);
  return <span className={`estado-trabajo ${CLASE[e]}`}>{ESTADO_NECESIDAD[e]}</span>;
};

function Ficha({ necesidad: n, estado, hacer }: { necesidad: Necesidad; estado: Estado; hacer: Hacer }) {
  return (
    <article className="tarjeta ficha" id={codigoNecesidad(n)} aria-label={n.titulo}>
      <header><h2>{n.titulo}</h2><Etiqueta necesidad={n} estado={estado} /></header>
      <Cuerpo necesidad={n} estado={estado} hacer={hacer} />
    </article>
  );
}

function Cuerpo({ necesidad: n, estado, hacer }: { necesidad: Necesidad; estado: Estado; hacer: Hacer }) {
  const cual = estadoNecesidad(n, estado.trabajos);
  return (
    <div className="pila-corta">
      <p className="ayuda">{codigoNecesidad(n)}</p>
      <pre className="texto corto" tabIndex={0} aria-label="Necesidad">{n.texto}</pre>
      {cual === 'por_autorizar' ? <Reparto necesidad={n} persona={estado.persona} hacer={hacer} /> : <Partes necesidad={n} estado={estado} hacer={hacer} />}
      {n.cerrada && <p className="aviso"><b>Qué se consiguió:</b> {n.cerrada.nota}</p>}
      {cual === 'por_cerrar' && <Cerrar necesidad={n} estado={estado} hacer={hacer} />}
      {cual === 'en_marcha' && <Cancelar necesidad={n} hacer={hacer} />}
    </div>
  );
}

/** El reparto antes de autorizarlo. Nada se guarda hasta que la persona lo dice. */
function Reparto({ necesidad: n, persona, hacer }: { necesidad: Necesidad; persona: string; hacer: Hacer }) {
  const [partes, setPartes] = useState<Parte[]>(n.partes);
  const nombres = [...AGENTES.map((a) => a.nombre), persona];
  const problemas = problemasReparto(partes, persona);
  const cambio = JSON.stringify(partes) !== JSON.stringify(n.partes);
  const poner = (parte: number, c: Partial<Parte>) => setPartes((ps) => ps.map((p) => {
    if (p.n !== parte) return p;
    const nueva = { ...p, ...c };
    // Nadie revisa lo suyo: si coinciden, revisa el otro agente.
    if (nueva.revisor === nueva.ejecutor) nueva.revisor = AGENTES.find((a) => a.nombre !== nueva.ejecutor)!.nombre;
    return nueva;
  }));
  const libres = ESPECIALIDADES.filter((e) => !partes.some((p) => p.especialidad === e.id));
  return (
    <div className="pila-corta">
      <h3 className="sin-margen">Reparto propuesto</h3>
      <p className="ayuda">{n.partes.length
        ? 'Lo sugieren reglas de la oficina a partir de tus palabras, no un modelo de IA. Corrígelo antes de autorizar.'
        : 'Ninguna especialidad encaja claramente con tus palabras. Elige tú quién participa.'}</p>
      <ol className="partes">
        {partes.map((p) => {
          const e = especialidad(p.especialidad)!;
          const id = `${n.id}-${p.especialidad}`;
          return (
            <li key={p.especialidad} style={{ ['--c' as any]: porSlug(e.departamento)!.color }}>
              <div className="parte-cab">
                <div><b>{p.n}. {e.nombre}</b><small>{porSlug(e.departamento)!.nombre} · {EQUIPOS.find((x) => x.id === e.equipo)!.nombre}</small></div>
                <button className="boton suave" type="button" aria-label={`Quitar ${e.nombre}`}
                        onClick={() => setPartes(ordenar(partes.filter((x) => x !== p)))}><X size={16} aria-hidden="true" /></button>
              </div>
              <p className="ayuda">{p.depende.length ? `Empieza cuando aceptes ${p.depende.map((d) => especialidad(partes[d - 1].especialidad)!.nombre).join(' y ')}.` : 'Empieza en cuanto autorices.'}</p>
              <div className="en-fila">
                <Campo id={`h-${id}`} etiqueta="Lo hace">
                  <select id={`h-${id}`} value={p.ejecutor} onChange={(ev) => poner(p.n, { ejecutor: ev.target.value })}>{nombres.map((x) => <option key={x}>{x}</option>)}</select>
                </Campo>
                <Campo id={`r-${id}`} etiqueta="Lo revisa">
                  <select id={`r-${id}`} value={p.revisor ?? ''} onChange={(ev) => poner(p.n, { revisor: ev.target.value || null })}>
                    {AGENTES.filter((a) => a.nombre !== p.ejecutor).map((a) => <option key={a.nombre}>{a.nombre}</option>)}
                    <option value="">Solo yo</option>
                  </select>
                </Campo>
              </div>
              <details className="salida">
                <summary>Qué hará y qué entregará</summary>
                <div className="formulario">
                  <Campo id={`e-${id}`} etiqueta="Su parte">
                    <textarea id={`e-${id}`} rows={3} value={p.encargo} onChange={(ev) => poner(p.n, { encargo: ev.target.value })} />
                  </Campo>
                  <Campo id={`x-${id}`} etiqueta="Entregables, uno por línea">
                    <textarea id={`x-${id}`} rows={2} value={p.entregables} onChange={(ev) => poner(p.n, { entregables: ev.target.value })} />
                  </Campo>
                </div>
              </details>
            </li>
          );
        })}
      </ol>
      <Campo id={`a-${n.id}`} etiqueta="Añadir especialidad">
        <select id={`a-${n.id}`} value="" onChange={(ev) => setPartes(ordenar([...partes, parteDe(ev.target.value, n.titulo, persona)]))}>
          <option value="" disabled>Elige una</option>
          {EQUIPOS.map((q) => {
            const suyas = libres.filter((e) => e.equipo === q.id);
            return suyas.length > 0 && <optgroup key={q.id} label={`${porSlug(q.departamento)!.nombre} · ${q.nombre}`}>{suyas.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}</optgroup>;
          })}
        </select>
      </Campo>
      {partes.length > 0 && problemas.length > 0 && <p className="aviso amarillo">No se puede autorizar todavía: {problemas.join('; ')}.</p>}
      <p className="ayuda">Autorizar crea {partes.length === 1 ? 'un encargo' : `${partes.length} encargos`} y los lleva a la bandeja cuando les toque. No abre ninguna sesión: ChatGPT y Claude los leen la próxima vez que trabajen. No autoriza a publicar, enviar ni gastar.</p>
      <div className="acciones">
        <button className="boton p" type="button" disabled={problemas.length > 0} onClick={() => hacer((o) => o.autorizarNecesidad(n.id, partes))}>Autorizar el reparto</button>
        {cambio && <button className="boton" type="button" onClick={() => hacer((o) => o.repartir(n.id, partes))}>Guardar sin autorizar</button>}
        <Cancelar necesidad={n} hacer={hacer} />
      </div>
    </div>
  );
}

function Partes({ necesidad: n, estado, hacer }: { necesidad: Necesidad; estado: Estado; hacer: Hacer }) {
  const [omite, setOmite] = useState<number | null>(null);
  const [motivo, setMotivo] = useState('');
  const marcha = estadoNecesidad(n, estado.trabajos) === 'en_marcha';
  const todas = avances(n, estado.trabajos);
  if (!n.autorizada) return null;
  return (
    <ol className="partes">
      {todas.map(({ parte: p, trabajo: t, terminada, texto }) => {
        const e = especialidad(p.especialidad)!;
        return (
          <li key={p.n} className={terminada ? 'hecha' : ''} style={{ ['--c' as any]: porSlug(e.departamento)!.color }}>
            <div className="parte-cab">
              <div><b>{terminada && <Check size={15} aria-hidden="true" />} {p.n}. {e.nombre}</b><small>{porSlug(e.departamento)!.nombre} · {p.ejecutor}{p.revisor && `, revisa ${p.revisor}`}</small></div>
              <span className="estado-trabajo">{texto}</span>
            </div>
            {t && !terminada && t.estado !== 'propuesto' && <p className="ayuda">Siguiente: {siguiente(t, estado.trabajos)}.</p>}
            {omite === p.n ? (
              <form className="formulario" onSubmit={async (ev) => { ev.preventDefault(); if (await hacer((o) => o.omitirParte(n.id, p.n, motivo))) { setOmite(null); setMotivo(''); } }}>
                <Campo id={`o-${n.id}-${p.n}`} etiqueta="Por qué no se hará">
                  <input id={`o-${n.id}-${p.n}`} required value={motivo} onChange={(ev) => setMotivo(ev.target.value)} />
                </Campo>
                <div className="acciones">
                  <button className="boton" disabled={!motivo.trim()}>Seguir sin esta parte</button>
                  <button className="boton suave" type="button" onClick={() => setOmite(null)}>Volver</button>
                </div>
              </form>
            ) : (
              <div className="acciones">
                {t && <Link className={`boton${decidePersona(t, estado.trabajos) ? ' p' : ''}`} to={`/trabajo?encargo=${codigo(t)}`}>{decidePersona(t, estado.trabajos) ? 'Decidir' : 'Ver encargo'}</Link>}
                {marcha && !terminada && <button className="boton suave" type="button" onClick={() => setOmite(p.n)}>No hacer esta parte</button>}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function Cerrar({ necesidad: n, estado, hacer }: { necesidad: Necesidad; estado: Estado; hacer: Hacer }) {
  const [nota, setNota] = useState('');
  const falta = faltaCerrar(n, estado.trabajos);
  if (falta) return <><p className="aviso amarillo">{falta}</p><Cancelar necesidad={n} hacer={hacer} /></>;
  return (
    <form className="turno formulario sin-margen" onSubmit={(e) => { e.preventDefault(); void hacer((o) => o.cerrarNecesidad(n.id, nota)); }}>
      <Campo id={`c-${n.id}`} etiqueta="Qué se consiguió">
        <textarea id={`c-${n.id}`} required rows={3} value={nota} onChange={(e) => setNota(e.target.value)} />
      </Campo>
      <div className="acciones"><button className="boton p" disabled={!nota.trim()}>Cerrar el mandato</button></div>
    </form>
  );
}

function Cancelar({ necesidad: n, hacer }: { necesidad: Necesidad; hacer: Hacer }) {
  const [seguro, setSeguro] = useState(false);
  if (!seguro) return <div className="acciones"><button className="boton suave" type="button" onClick={() => setSeguro(true)}>Cancelar mandato</button></div>;
  return (
    <span className="confirmar" role="group" aria-label="Confirmar cancelación">
      <button className="boton peligro" type="button" onClick={() => hacer((o) => o.cancelarNecesidad(n.id))}>Sí, cancelarlo</button>
      <button className="boton suave" type="button" autoFocus onClick={() => setSeguro(false)}>No</button>
    </span>
  );
}

const Campo = ({ id, etiqueta, children }: { id: string; etiqueta: string; children: React.ReactNode }) => (
  <div className="campo"><label htmlFor={id}>{etiqueta}</label>{children}</div>
);
