import { useSearchParams } from 'react-router-dom';
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Check, Copy, Download, ExternalLink, ImagePlus, Pause, Play, Plus, RefreshCw } from 'lucide-react';
import { encargoParaPegar } from '../../orquestador/encargo';
import type { EstadoResultado } from '../../orquestador/contrato';
import { DEPTOS_SIN_LOBBY, porSlug } from '../domain/departamentos';
import { AGENTES } from '../manual/agentes';
import { porRol, encargoDeRol, entregablesDeRol } from '../domain/roles';
import { encargoProduccion, entregablesProduccion, ENTREGABLES_PRODUCCION } from '../manual/produccion';
import { useBandeja, type EstadoBandeja } from '../data/bandeja';
import { idDePagina } from '../manual/bandeja';
import { DIAS_MAXIMOS, ENCARGOS_MAXIMOS, freno, paraAgrupar, porMandato, propuestaDelicada, usados, vigente } from '../manual/mandato';
import { canales, type Propuesta } from '../manual/propuestas';
import type { Estado, NuevoTrabajo, Oficina, Paso, Trabajo as TrabajoManual } from '../manual/oficina';
import { abrirOficina } from '../manual/sesion';
import {
  VERBO, codigo, constancia, conVersionNueva, correcciones, decidePersona, entregablesDe, esBloqueo, esperaEntrega, faltaEvidencia,
  leerEnlaces, porAprobar, porDecidir, recibidas, respuestaPorAceptar, revisadoPor, revisionesCaducadas, sePublica, situacion, suceso, textoEncargo,
  turnoDe, notaVersion, versionActual, type Entregable,
} from '../manual/trabajos';
import { descargar } from '../manual/descargar';
import { direccion, elegirArchivos, traer } from '../manual/imagenes';
import '../styles/trabajo.css';

/** Hace algo en la oficina y refresca la pantalla. Falso si falló. */
type Hacer = (tarea: (o: Oficina) => Promise<unknown>) => Promise<boolean>;

const fecha = (iso: string) => new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' })
  .format(new Date(iso));
const mensaje = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Lo que se está escribiendo sobrevive a una recarga. */
function useBorrador(clave: string) {
  const llave = `oficina-borrador:${clave}`;
  const [texto, setTexto] = useState(() => {
    try { return localStorage.getItem(llave) ?? ''; } catch { return ''; }
  });
  const escribir = (nuevo: string) => {
    setTexto(nuevo);
    try {
      if (nuevo) localStorage.setItem(llave, nuevo); else localStorage.removeItem(llave);
    } catch { /* sin almacenamiento local, el borrador vive en la pantalla */ }
  };
  return [texto, escribir] as const;
}

export function Trabajo() {
  const oficina = useRef<Oficina | null>(null);
  const [estado, fijarEstado] = useState<Estado | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // Sin cambios se conserva el objeto: así la bandeja no se revisa de más.
  const setEstado = useCallback((nuevo: Estado | null) => fijarEstado((previo) =>
    (JSON.stringify(previo) === JSON.stringify(nuevo) ? previo : nuevo)), []);

  useEffect(() => {
    let vigente = true;
    let soltar: (() => void) | undefined;
    abrirOficina().then(async (o) => {
      const refrescar = async () => { const leido = await o.leer(); if (vigente) setEstado(leido); };
      if (!vigente) return;
      oficina.current = o;
      soltar = o.escuchar(() => void refrescar());
      await refrescar();
    }).catch((e) => { if (vigente) setError(`No se pudo abrir la oficina. ${mensaje(e)}`); });
    return () => { vigente = false; soltar?.(); };
  }, []);

  const hacer = useCallback<Hacer>(async (tarea) => {
    const o = oficina.current!;
    setOcupado(true);
    setError(null);
    let bien = true;
    try {
      await tarea(o);
    } catch (e) {
      bien = false;
      setError(mensaje(e));
    }
    setEstado(await o.leer());
    setOcupado(false);
    return bien;
  }, []);

  return (
    <div className="pila trabajo">
      <header className="trabajo-cab">
        <div>
          <h1>Encargos para ChatGPT y Claude</h1>
          <p>Aquí entra todo lo que les pides. La oficina ordena los turnos y lo registra; tú decides qué se da por bueno.</p>
        </div>
      </header>

      {error && <div className="aviso-fallo" role="alert"><span>{error}</span></div>}
      {estado === undefined && !error && (
        <p className="aviso" role="status">Preparando la oficina. La primera vez tarda un poco más porque descarga su base de datos.</p>
      )}
      <fieldset className="sin-marco pila" disabled={ocupado} aria-busy={ocupado}>
        {estado === null && <Alta hacer={hacer} />}
        {estado && <Tablero estado={estado} hacer={hacer} oficina={oficina.current!} />}
      </fieldset>
    </div>
  );
}

function Alta({ hacer }: { hacer: Hacer }) {
  const [organizacion, setOrganizacion] = useState('');
  const [persona, setPersona] = useState('');
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    void hacer((o) => o.crear(organizacion.trim(), persona.trim()));
  };
  return (
    <div className="pila">
      <form className="tarjeta formulario" onSubmit={enviar}>
        <h2>Crea tu oficina</h2>
        <p className="ayuda">Solo se hace una vez. Queda en modo manual, sin conexión a ninguna API y con un tope de gasto de 0 USD.</p>
        <Campo id="organizacion" etiqueta="Organización">
          <input id="organizacion" required pattern=".*\S.*" value={organizacion} onChange={(e) => setOrganizacion(e.target.value)} />
        </Campo>
        <Campo id="persona" etiqueta="Tu nombre">
          <input id="persona" required pattern=".*\S.*" value={persona} onChange={(e) => setPersona(e.target.value)} />
        </Campo>
        <div className="acciones"><button className="boton p">Crear oficina</button></div>
      </form>
      <Restaurar hacer={hacer} />
    </div>
  );
}

function PanelBandeja({ bandeja: b }: { bandeja: EstadoBandeja }) {
  const [enlace, setEnlace] = useState('');
  const [error, setError] = useState<string | null>(null);
  if (!b.disponible) return null;

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const pagina = idDePagina(enlace);
    if (!pagina) { setError('Ese enlace no es de una página de Notion.'); return; }
    setError(null);
    b.elegir(pagina).catch((fallo) => setError(mensaje(fallo)));
  };

  if (!b.pagina) {
    return (
      <form className="tarjeta formulario" onSubmit={enviar}>
        <h2>Bandeja compartida en Notion</h2>
        <p className="ayuda">Los encargos autorizados se escriben en una página tuya, donde ChatGPT y Claude los leen y dejan su resultado. Usa tu conector de Notion, sin costo de API.</p>
        <Campo id="bandeja" etiqueta="Enlace de la página">
          <input id="bandeja" required value={enlace} onChange={(e) => setEnlace(e.target.value)} />
        </Campo>
        {error && <p className="aviso-fallo" role="alert">{error}</p>}
        <div className="acciones"><button className="boton p">Usar esta página</button></div>
      </form>
    );
  }
  return (
    <section className="tarjeta franja" aria-label="Bandeja compartida en Notion">
      <p className="ayuda" role="status">
        <b>Bandeja en Notion.</b>{' '}
        {b.ocupada ? 'Poniendo al día…'
          : b.fallo ?? (b.ultima && `Comprobado: todo está guardado, ${fecha(b.ultima.cuando)}.`)}
      </p>
      <div className="acciones">
        <button className="boton" type="button" disabled={b.ocupada} onClick={b.sincronizar}>
          <RefreshCw size={15} aria-hidden="true" /> {b.fallo ? 'Reintentar' : 'Buscar respuestas'}
        </button>
        <a className="boton" href={`https://www.notion.so/${b.pagina}`} target="_blank" rel="noreferrer">Abrir <ExternalLink size={14} aria-hidden="true" /></a>
        <button className="boton suave" type="button" onClick={() => void b.elegir(null)}>Dejar de usarla</button>
      </div>
    </section>
  );
}

function Tablero({ estado, hacer, oficina }: { estado: Estado; hacer: Hacer; oficina: Oficina }) {
  const bandeja = useBandeja();
  const [parametros] = useSearchParams();
  const abiertos = estado.trabajos.filter((t) => t.estado === 'activo' || decidePersona(t, estado.trabajos));
  const cerrados = estado.trabajos.filter((t) => !abiertos.includes(t));
  const [nuevo, setNuevo] = useState(estado.trabajos.length === 0 || parametros.has('departamento'));

  return (
    <>
      <section className="tarjeta franja" aria-label="Estado de la oficina">
        <dl>
          <div><dt>Oficina</dt><dd>{estado.organizacion}</dd></div>
          <div><dt>Modo</dt><dd>{estado.modo === 'manual' ? 'Manual' : 'Autónomo'}{estado.detenido && ', en pausa'}</dd></div>
          <div><dt>Gasto en API</dt><dd>{Number(estado.costoUsd).toFixed(2)} USD</dd></div>
        </dl>
        <div className="acciones">
          {estado.detenido
            ? <button className="boton" onClick={() => hacer((o) => o.reanudar())}><Play size={15} aria-hidden="true" /> Reanudar</button>
            : <button className="boton" onClick={() => hacer((o) => o.pausar())}><Pause size={15} aria-hidden="true" /> Pausar todo</button>}
          {!nuevo && <button className="boton p" onClick={() => setNuevo(true)}><Plus size={15} aria-hidden="true" /> Nuevo trabajo</button>}
        </div>
      </section>

      {nuevo && <Nuevo key={[parametros.get('departamento'),parametros.get('rol'),parametros.get('plantilla')].join(':')} hacer={hacer} persona={estado.persona} sugerido={parametros.get('departamento')} rolSugerido={parametros.get('rol')} plantillaSugerida={parametros.get('plantilla')} cerrar={() => setNuevo(false)} />}

      <PanelBandeja bandeja={bandeja} />
      {bandeja.pagina && <PanelMandato estado={estado} hacer={hacer} />}

      <Sospechas bandeja={bandeja} />

      <DecidirJuntas estado={estado} propuestas={bandeja.ultima?.propuestas ?? []} hacer={hacer} />

      {bandeja.ultima?.propuestas.filter((p) => !estado.trabajos.some((t) => t.clave === p.trabajo.clave))
        .map((p) => <FichaPropuesta key={p.codigo} propuesta={p} hacer={hacer} />)}

      {abiertos.map((t) => <Ficha key={t.id} trabajo={t} hacer={hacer} intento={correcciones(t, estado.trabajos).length + 1} />)}
      {abiertos.length === 0 && !nuevo && <p className="aviso">No hay trabajos abiertos. Crea uno para empezar.</p>}

      {cerrados.length > 0 && (
        <section className="pila-corta">
          <h2 className="rotulo">Cerrados</h2>
          {cerrados.map((t) => (
            <details key={t.id} className="tarjeta cerrado">
              <summary><b>{t.nombre}</b>
                {t.estado === 'en_revision'
                  ? <span className="estado-trabajo">Versión anterior</span> : <Etiqueta trabajo={t} />}
              </summary>
              <Cuerpo trabajo={t} hacer={hacer} />
            </details>
          ))}
        </section>
      )}

      <section className="tarjeta pila-corta">
        <h2>Copia de seguridad</h2>
        <p className="ayuda">Los datos se guardan {oficina.donde}. La copia es un archivo que puedes volver a cargar aquí. No incluye las imágenes.</p>
        <div className="acciones">
          <button className="boton" onClick={() => hacer(async (o) =>
            descargar(`oficina-${new Date().toLocaleDateString('sv')}.json`, new Blob([await o.exportar()], { type: 'application/json' })))}>
            Descargar copia
          </button>
          <Restaurar hacer={hacer} reemplaza />
        </div>
      </section>
    </>
  );
}

/** Lo que la página de Notion dice y la oficina no autorizó. */
function Sospechas({ bandeja: b }: { bandeja: EstadoBandeja }) {
  const [error, setError] = useState<string | null>(null);
  const { ajenos = [], alterados = [] } = b.ultima ?? {};
  if (!ajenos.length && !alterados.length) return null;
  return (
    <section className="tarjeta pila-corta" aria-label="Cambios sin autorizar en Notion">
      {ajenos.length > 0 && <p className="aviso amarillo">En Notion hay encargos que esta oficina no autorizó: {ajenos.join(', ')}. Nadie debería trabajar en ellos.</p>}
      {alterados.map((c) => (
        <div key={c} className="pila-corta">
          <p className="aviso amarillo">El texto del encargo {c} en Notion no es el que autorizaste.</p>
          <div className="acciones">
            <button className="boton" type="button" disabled={b.ocupada} onClick={() => { setError(null); b.restaurar(c).catch((e) => setError(mensaje(e))); }}>Volver a poner el autorizado</button>
          </div>
        </div>
      ))}
      {error && <p className="aviso-fallo" role="alert">{error}</p>}
    </section>
  );
}

/** Permiso con límites para el trabajo interno. Nace apagado. */
function PanelMandato({ estado, hacer }: { estado: Estado; hacer: Hacer }) {
  const [abierto, setAbierto] = useState(false);
  const [departamentos, setDepartamentos] = useState<string[]>([]);
  const [maximo, setMaximo] = useState('5');
  const [dias, setDias] = useState('7');
  const mandato = vigente(estado);
  const frena = mandato && freno(estado.trabajos);

  const activar = async (e: FormEvent) => {
    e.preventDefault();
    const hasta = new Date(Date.now() + Number(dias) * 86_400_000).toISOString();
    if (await hacer((o) => o.activarMandato({ departamentos, agentes: AGENTES.map((a) => a.nombre), maximo: Number(maximo), hasta }))) setAbierto(false);
  };
  const alternar = (slug: string) => setDepartamentos((d) => (d.includes(slug) ? d.filter((x) => x !== slug) : [...d, slug]));

  if (mandato) {
    return (
      <section className="tarjeta franja" aria-label="Mandato interno">
        <div>
          <p className="ayuda"><b>Mandato interno activo hasta el {fecha(mandato.hasta)}.</b>{' '}
            {mandato.departamentos.map((d) => porSlug(d)!.rotulo).join(', ')}. Lleva {usados(mandato, estado.trabajos)} de {mandato.maximo} encargos.</p>
          {estado.detenido ? <p className="ayuda">Parado, porque la oficina está en pausa.</p>
            : frena && <p className="aviso amarillo">Parado hasta que decidas sobre {frena.nombre}.</p>}
        </div>
        <button className="boton" type="button" onClick={() => hacer((o) => o.retirarMandato())}>Retirar el mandato</button>
      </section>
    );
  }
  if (!abierto) {
    return (
      <section className="tarjeta franja" aria-label="Mandato interno">
        <p className="ayuda"><b>Mandato interno apagado.</b> Cada resultado espera tu permiso para pasar a revisión.</p>
        <button className="boton" type="button" onClick={() => setAbierto(true)}>Configurar límites</button>
      </section>
    );
  }
  return (
    <form className="tarjeta formulario" onSubmit={activar} aria-label="Mandato interno">
      <h2>Mandato interno</h2>
      <p className="ayuda">Dentro de estos límites, la oficina pasa a revisión el resultado de los encargos que tú ya autorizaste, sin esperarte. No registra propuestas: eso lo sigues decidiendo tú. También apruebas tú el resultado final. No publica, no envía y no gasta, y se para si alguien se bloquea o no hay acuerdo.</p>
      <fieldset className="casillas">
        <legend>Departamentos</legend>
        {DEPTOS_SIN_LOBBY.map((d) => (
          <label key={d.slug}><input type="checkbox" checked={departamentos.includes(d.slug)} onChange={() => alternar(d.slug)} /> {d.rotulo}</label>
        ))}
      </fieldset>
      <div className="en-fila">
        <Campo id="m-maximo" etiqueta="Máximo de encargos">
          <input id="m-maximo" type="number" required min={1} max={ENCARGOS_MAXIMOS} value={maximo} onChange={(e) => setMaximo(e.target.value)} />
        </Campo>
        <Campo id="m-dias" etiqueta="Días que dura">
          <input id="m-dias" type="number" required min={1} max={DIAS_MAXIMOS} value={dias} onChange={(e) => setDias(e.target.value)} />
        </Campo>
      </div>
      <div className="acciones">
        <button className="boton p" disabled={!departamentos.length}>Activar el mandato</button>
        <button className="boton suave" type="button" onClick={() => setAbierto(false)}>Cerrar</button>
      </div>
    </form>
  );
}

/** Lo que no tiene dudas pendientes se puede aprobar de una vez. */
function DecidirJuntas({ estado, propuestas, hacer }: { estado: Estado; propuestas: Propuesta[]; hacer: Hacer }) {
  const [sin, setSin] = useState<string[]>([]);
  const { propuestas: nuevas, revisiones } = paraAgrupar(estado, propuestas);
  const lista = [
    ...revisiones.map((t) => ({
      id: t.id, titulo: t.nombre, que: `Aceptar el resultado de ${t.pasos[0].agente}, aprobado por ${turnoDe(t)!.agente}`,
      texto: `${t.pasos[0].salida!.texto}\n\nRevisión de ${turnoDe(t)!.agente}:\n${respuestaPorAceptar(t)}`,
      hacer: async (o: Oficina) => {
        const paso = turnoDe(t)!;
        const impedimento = paso.estado === 'running' ? null : await o.empezar(paso.tarea);
        if (impedimento) throw new Error(impedimento);
        await o.entregar(paso.tarea, 'completada', respuestaPorAceptar(t)!, null);
      },
    })),
    ...nuevas.map((p) => ({
      id: p.codigo, titulo: p.trabajo.titulo, que: `Registrar la propuesta ${p.codigo}`,
      texto: textoEncargo({ ...p.trabajo, publicar_en: p.trabajo.publicarEn }),
      hacer: (o: Oficina) => o.registrar(p, 'autorizar'),
    })),
  ];
  if (lista.length < 2) return null;
  const elegidas = lista.filter((x) => !sin.includes(x.id));
  return (
    <section className="tarjeta pila-corta" aria-label="Decidir de una vez">
      <h2>Decidir de una vez</h2>
      <ul className="casillas">
        {lista.map((x) => (
          <li key={x.id}>
            <label><input type="checkbox" checked={!sin.includes(x.id)}
                          onChange={() => setSin((s) => (s.includes(x.id) ? s.filter((i) => i !== x.id) : [...s, x.id]))} />
              <span><b>{x.titulo}</b> {x.que}</span></label>
            <details className="salida"><summary>Leer</summary><pre className="texto corto" tabIndex={0}>{x.texto}</pre></details>
          </li>
        ))}
      </ul>
      <div className="acciones">
        <button className="boton p" type="button" disabled={!elegidas.length}
                onClick={() => hacer(async (o) => { for (const x of elegidas) await x.hacer(o); })}>
          Aprobar {elegidas.length === 1 ? 'la elegida' : `las ${elegidas.length} elegidas`}
        </button>
      </div>
    </section>
  );
}

/** Un encargo que alguien propuso en Notion. Hasta que se registra no existe. */
function FichaPropuesta({ propuesta: p, hacer }: { propuesta: Propuesta; hacer: Hacer }) {
  const { trabajo: t } = p;
  const palabras = propuestaDelicada(p);
  return (
    <article className="tarjeta ficha" aria-label={`Propuesta ${p.codigo}`}>
      <header><h2>{t.titulo || p.codigo}</h2><span className="estado-trabajo propuesto">Propuesta de Notion</span></header>
      <div className="pila-corta">
        <p className="ayuda">{p.codigo} · {porSlug(t.departamento)?.rotulo ?? 'sin departamento'} · lo hace {t.redacta}, {t.revisa ? `lo revisa ${t.revisa} y ` : ''}lo apruebas tú</p>
        <pre className="texto corto" tabIndex={0} aria-label="Encargo propuesto">{textoEncargo({ ...t, publicar_en: t.publicarEn })}</pre>
        <p className="ayuda">Está escrita en una página que otros pueden editar, y la oficina no puede comprobar quién la escribió. Registra solo lo que reconozcas.
          {palabras.length > 0 && ` Menciona: ${palabras.join(', ')}. Registrarla no autoriza a hacerlo.`}</p>
        {p.problemas.length > 0
          ? <p className="aviso amarillo">No se puede registrar todavía. Hay que corregirla en Notion: {p.problemas.join('; ')}.</p>
          : (
            <div className="acciones">
              <button className="boton p" onClick={() => hacer((o) => o.registrar(p, 'autorizar'))}>Registrar y autorizar</button>
              <button className="boton suave" onClick={() => hacer((o) => o.registrar(p, 'descartar'))}>Descartar</button>
            </div>
          )}
      </div>
    </article>
  );
}

function Nuevo({ hacer, cerrar, sugerido, rolSugerido, plantillaSugerida, persona }: { hacer: Hacer; cerrar: () => void; sugerido: string | null; rolSugerido: string | null; plantillaSugerida: string | null; persona: string }) {
  const [clave] = useState(() => crypto.randomUUID());
  const [produccion, setProduccion] = useState(plantillaSugerida === 'produccion' && !rolSugerido);
  const rol = porRol(rolSugerido);
  const sufijo = rol ? ':' + rol.id : plantillaSugerida === 'produccion' ? ':produccion' : '';
  const [titulo, setTitulo] = useBorrador('titulo' + sufijo);
  const [instrucciones, setInstrucciones] = useBorrador('instrucciones' + sufijo);
  const [entregables, setEntregables] = useBorrador('entregables' + sufijo);
  const [publicarEn, setPublicarEn] = useBorrador('publicar-en' + sufijo);
  const [departamento, setDepartamento] = useState<string>(
    (DEPTOS_SIN_LOBBY.find((d) => d.slug === sugerido) ?? DEPTOS_SIN_LOBBY[0]).slug);
  const [redacta, setRedacta] = useState(AGENTES[0].nombre);
  const [conRevision, setConRevision] = useState(true);
  const otros = AGENTES.filter((a) => a.nombre !== redacta);
  const [revisor, setRevisor] = useState(AGENTES[1].nombre);
  const revisa = otros.some((a) => a.nombre === revisor) ? revisor : otros[0].nombre;

  const enviar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const autorizar = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') !== 'guardar';
    if ((produccion || rol) && !instrucciones.trim()) {
      const campo = e.currentTarget.elements.namedItem('instrucciones') as HTMLTextAreaElement;
      campo.setCustomValidity('Describe el proyecto antes de crear el encargo.');
      campo.reportValidity();
      campo.setCustomValidity('');
      return;
    }
    const trabajo: NuevoTrabajo = {
      clave, titulo: titulo.trim(), instrucciones: rol ? encargoDeRol(rol,instrucciones) : produccion ? encargoProduccion(instrucciones) : instrucciones.trim(),
      entregables: rol ? entregablesDeRol(rol,entregables) : produccion ? entregablesProduccion(entregables) : entregables.trim(),
      publicarEn: produccion || rol ? [] : canales(publicarEn), departamento: rol?.departamento ?? (produccion ? 'operations' : departamento), redacta,
      revisa: produccion || rol || conRevision ? revisa : null,
    };
    if (await hacer((o) => o.proponer(trabajo, autorizar))) {
      setTitulo('');
      setInstrucciones('');
      setEntregables('');
      setPublicarEn('');
      cerrar();
    }
  };

  return (
    <form className="tarjeta formulario" onSubmit={enviar}>
      <h2>Nuevo trabajo</h2>
      {rol ? <div className="tarjeta pila-corta"><b>Especialidad: {rol.nombre}</b><p className="ayuda">{rol.entregable}</p><p className="ayuda">Trabajo interno con revisión independiente.</p></div> : <Campo id="plantilla-produccion" etiqueta="Tipo de encargo">
        <select id="plantilla-produccion" value={produccion ? 'produccion' : 'general'} onChange={(e) => setProduccion(e.target.value === 'produccion')}>
          <option value="general">General</option>
          <option value="produccion">Producción instruccional · Operations Center</option>
        </select>
      </Campo>}
      {produccion && <section className="pila-corta" aria-label="Flujo de producción instruccional">
        <p className="ayuda">El ejecutor prepara las siete partes y un segundo agente revisa el paquete. No son siete sesiones independientes. Sin publicación automática ni API de pago.</p>
        <ol>{ENTREGABLES_PRODUCCION.split('\n').map((e) => <li key={e}>{e}</li>)}</ol>
      </section>}
      <Campo id="titulo" etiqueta="Título">
        <input id="titulo" required pattern=".*\S.*" value={titulo} onChange={(e) => setTitulo(e.target.value)} />
      </Campo>
      <Campo id="instrucciones" etiqueta="Objetivo y qué hay que hacer">
        <textarea id="instrucciones" required rows={6} value={instrucciones}
                  onChange={(e) => setInstrucciones(e.target.value)}
                  placeholder="Describe el resultado que quieres, para quién es y los datos que hay que usar." />
      </Campo>
      <Campo id="entregables" etiqueta={produccion || rol ? 'Entregables adicionales (opcional)' : 'Entregables'}>
        <textarea id="entregables" required={!produccion && !rol} rows={2} value={entregables} onChange={(e) => setEntregables(e.target.value)}
                  placeholder="Uno por línea. Cada uno necesitará su evidencia." />
      </Campo>
      {!produccion && !rol && <Campo id="publicar-en" etiqueta="Dónde se publicará (si se publica)">
        <input id="publicar-en" value={publicarEn} onChange={(e) => setPublicarEn(e.target.value)} placeholder="LinkedIn, Instagram" />
      </Campo>}
      <div className="en-fila">
        <Campo id="redacta" etiqueta="Lo hace">
          <select id="redacta" value={redacta} onChange={(e) => setRedacta(e.target.value)}>
            {AGENTES.map((a) => <option key={a.nombre}>{a.nombre}</option>)}
            <option value={persona}>{persona} (una persona)</option>
          </select>
        </Campo>
        <Campo id="revisa" etiqueta="Lo revisa">
          <select id="revisa" value={produccion || rol || conRevision ? revisa : ''} onChange={(e) => {
            setConRevision(e.target.value !== '');
            if (e.target.value) setRevisor(e.target.value);
          }}>
            {otros.map((a) => <option key={a.nombre}>{a.nombre}</option>)}
            {!produccion && !rol && <option value="">Solo yo</option>}
          </select>
        </Campo>
        <Campo id="departamento" etiqueta="Departamento">
          <select id="departamento" value={rol?.departamento ?? (produccion ? 'operations' : departamento)} disabled={produccion || !!rol} onChange={(e) => setDepartamento(e.target.value)}>
            {DEPTOS_SIN_LOBBY.map((d) => <option key={d.slug} value={d.slug}>{d.rotulo}</option>)}
          </select>
        </Campo>
      </div>
      <div className="acciones">
        <button className="boton p" value="autorizar">Crear y autorizar</button>
        <button className="boton" value="guardar">Guardar sin autorizar</button>
        <button className="boton suave" type="button" onClick={cerrar}>Cerrar</button>
      </div>
    </form>
  );
}

function Ficha({ trabajo, hacer, intento }: { trabajo: TrabajoManual; hacer: Hacer; intento: number }) {
  return (
    <article className="tarjeta ficha" aria-label={trabajo.nombre}
             style={{ ['--c' as any]: porSlug(trabajo.departamento)?.color }}>
      <header>
        <h2>{trabajo.nombre}</h2>
        <Etiqueta trabajo={trabajo} />
      </header>
      <Cuerpo trabajo={trabajo} hacer={hacer} intento={intento} />
    </article>
  );
}

const Etiqueta = ({ trabajo: t }: { trabajo: TrabajoManual }) =>
  <span className={`estado-trabajo ${esBloqueo(respuestaPorAceptar(t)) ? 'bloqueado' : decidePersona(t, []) ? 'por-publicar' : t.estado}`}>{situacion(t)}</span>;

/** `intento`: qué corrección sería la siguiente; sin él, no se puede pedir. */
function Cuerpo({ trabajo: t, hacer, intento }: { trabajo: TrabajoManual; hacer: Hacer; intento?: number }) {
  const turno = turnoDe(t);
  const llegada = respuestaPorAceptar(t);
  const conNueva = conVersionNueva(t);
  const caducadas = turno ? revisionesCaducadas(t, turno) : [];
  const [aviso, setAviso] = useState<string | null>(null);

  return (
    <div className="pila-corta">
      <p className="ayuda">{codigo(t)} · {porSlug(t.departamento)?.rotulo} · creado el {fecha(t.creado)}{porMandato(t) && ' · cubierto por el mandato interno'}</p>
      <ol className="turnos">
        {t.pasos.map((p) => (
          <li key={p.tarea} className={p.salida ? 'hecho' : p === turno ? 'ahora' : ''}
              aria-current={p === turno ? 'step' : undefined}>
            {p.salida && <Check size={14} aria-hidden="true" />}
            {p.agente} {VERBO[p.accion] ?? p.accion}
            <span className="sr">{p.salida ? ' (hecho)' : p === turno ? ' (ahora)' : ' (pendiente)'}</span>
          </li>
        ))}
      </ol>

      {t.motivo && t.estado !== 'activo' && <p className="aviso"><span><b>Motivo:</b> {t.motivo}</span></p>}
      {aviso && <p className="aviso amarillo" role="status">{aviso}</p>}

      {t.estado === 'propuesto' && (
        <>
          <pre className="texto">{textoEncargo(t.pasos[0].entrada as { instrucciones: string })}</pre>
          <div className="acciones">
            <button className="boton p" onClick={() => hacer((o) => o.autorizar(t.id))}>Autorizar</button>
            <Cancelar trabajo={t} hacer={hacer} />
          </div>
        </>
      )}

      {turno && esBloqueo(llegada) && <Bloqueo key={llegada} trabajo={t} paso={turno} motivo={llegada} hacer={hacer} />}

      {turno && !llegada && caducadas.length > 0 && (
        <p className="aviso amarillo">{caducadas.at(-1)!.sobre
          ? `La revisión que había es de la versión ${caducadas.at(-1)!.sobre} y ahora vale la ${versionActual(t, revisadoPor(t, turno)!)}.`
          : 'La revisión que llegó no dice qué versión revisó, así que no cuenta.'}
          Queda en el historial, pero {turno.agente} tiene que volver a revisar.</p>
      )}

      {turno && !llegada && turno.estado !== 'running' && (
        <div className="acciones">
          <button className="boton p" onClick={() => hacer(async (o) => setAviso(await o.empezar(turno.tarea)))}>
            Empezar: {turno.agente} {VERBO[turno.accion] ?? turno.accion}
          </button>
          <Cancelar trabajo={t} hacer={hacer} />
        </div>
      )}
      {turno && !esBloqueo(llegada) && (llegada || turno.estado === 'running') && <Turno key={turno.tarea} trabajo={t} paso={turno} hacer={hacer} />}

      {conNueva && <VersionNueva trabajo={t} paso={conNueva} hacer={hacer} />}

      {intento && t.estado === 'en_revision' && <Correccion trabajo={t} hacer={hacer} intento={intento} />}

      {t.estado === 'fallido' && porMandato(t) && !t.historial.some((s) => s.accion === 'archivar') && (
        <div className="acciones"><button className="boton" type="button" onClick={() => hacer((o) => o.archivar(t.id))}>Visto, el mandato puede seguir</button></div>
      )}

      {t.estado === 'completado' && <Entrega trabajo={t} hacer={hacer} />}

      {t.pasos.filter((p) => p.salida).map((p) => (
        <details key={p.tarea} className="salida"
                 open={t.estado === 'completado' ? p.accion !== 'revisar' : p.estado === 'review'}>
          <summary>{p.accion === 'revisar' ? 'Revisión' : 'Resultado'} de {p.agente}{p.version! > 1 && `, versión ${p.version}`}</summary>
          <pre className="texto">{p.salida!.texto}</pre>
          <Copiar texto={p.salida!.texto} etiqueta="Copiar texto" />
        </details>
      ))}

      <details className="salida">
        <summary>Historial</summary>
        <ul className="historial">
          {t.historial.map((s, i) => (
            <li key={i}><time dateTime={s.cuando}>{fecha(s.cuando)}</time> {suceso(s)}
              {s.accion === 'iniciar' && `: ${s.detalle.agente} ${VERBO[s.detalle.accion] ?? s.detalle.accion}`}
              {s.accion === 'recibir' && <>: {s.detalle.agente}. <details className="version"><summary>Ver texto</summary><pre className="texto corto" tabIndex={0}>{s.detalle.texto}</pre></details></>}
              {s.detalle.sobre && s.accion !== 'recibir' && ` sobre la versión ${s.detalle.sobre}`}
              {s.detalle.motivo && `. ${s.detalle.motivo}`}
              {s.detalle.respuesta && ` Respuesta: ${s.detalle.respuesta}`}
              {s.detalle.evidencia && `: ${s.detalle.evidencia}`}
              {s.detalle.enlaces?.length > 0 && `: ${s.detalle.enlaces.join(', ')}`}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}

/* Aprobar el resultado no es entregarlo. Aquí se reúne lo que hace falta, y
   cada entregable se cierra por separado, con su propia evidencia. */
function Entrega({ trabajo: t, hacer }: { trabajo: TrabajoManual; hacer: Hacer }) {
  const lista = entregablesDe(t);
  return (
    <section className="turno" aria-label="Entrega">
      <Imagenes trabajo={t} hacer={hacer} />
      <h3 className="sin-margen">Entregables</h3>
      {esperaEntrega(t) && (
        <p className="ayuda">Aprobado no es entregado. {sePublica(t) && 'La oficina no publica nada: cuando lo hayas hecho tú, pega el enlace. '}
          El encargo sigue abierto hasta que cada entregable tenga su evidencia.</p>
      )}
      <ul className="entregables">
        {lista.map((e) => <FilaEntregable key={e.clave} trabajo={t} entregable={e} hacer={hacer} />)}
      </ul>
      {lista.some((e) => constancia(t, e)) && (
        <div className="acciones">
          <button className="boton suave" type="button" onClick={() => hacer((o) => o.reabrir(t.id))}>Corregir la evidencia</button>
        </div>
      )}
    </section>
  );
}

function FilaEntregable({ trabajo: t, entregable: e, hacer }: { trabajo: TrabajoManual; entregable: Entregable; hacer: Hacer }) {
  const [texto, setTexto] = useBorrador(`evidencia:${t.id}:${e.clave}`);
  const [descarta, setDescarta] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hecho = constancia(t, e);
  const publica = e.canal !== undefined;
  const id = `e-${t.id}-${e.clave.replace(/\W/g, '-')}`;

  if (hecho) {
    const enlaces = publica && hecho.evidencia ? leerEnlaces(hecho.evidencia) ?? [] : [];
    return (
      <li className="hecho">
        <b>{hecho.evidencia && <Check size={14} aria-hidden="true" />} {e.texto}</b>
        {hecho.motivo && <p className="ayuda">No se hará. {hecho.motivo}</p>}
        {hecho.evidencia && !publica && <p className="texto">{hecho.evidencia}</p>}
        {enlaces.length > 0 && (
          <div className="acciones">
            {enlaces.map((enlace, i) => (
              <a key={enlace} className="boton" href={enlace} target="_blank" rel="noreferrer">
                Ver publicación{enlaces.length > 1 && ` ${i + 1}`} <ExternalLink size={14} aria-hidden="true" />
              </a>
            ))}
          </div>
        )}
      </li>
    );
  }

  const confirmar = async (ev: FormEvent) => {
    ev.preventDefault();
    const falta = descarta ? null : faltaEvidencia(e, texto);
    setError(falta);
    if (falta) return;
    if (await hacer((o) => (descarta ? o.descartarEntregable(t.id, e.clave, texto) : o.anotarEvidencia(t.id, e.clave, texto)))) setTexto('');
  };
  const pregunta = descarta ? 'Por qué no se hará'
    : !publica ? 'Dónde quedó, a quién le llegó o qué resultado tuvo'
      : e.piezas > 1 ? `Los ${e.piezas} enlaces, uno por línea` : 'Enlace de la publicación';
  return (
    <li>
      <form className="formulario sin-margen" onSubmit={confirmar} noValidate aria-label={e.texto}>
        <b>{e.texto}</b>
        <Campo id={id} etiqueta={pregunta}>
          <textarea id={id} rows={publica && !descarta ? e.piezas : 2} placeholder={publica && !descarta ? 'https://' : undefined}
                    value={texto} onChange={(ev) => setTexto(ev.target.value)} />
        </Campo>
        {error && <p className="aviso-fallo" role="alert">{error}</p>}
        <div className="acciones">
          <button className="boton p" disabled={!texto.trim()}>{descarta ? 'Descartar este entregable' : 'Anotar la evidencia'}</button>
          <button className="boton suave" type="button" onClick={() => { setDescarta(!descarta); setError(null); }}>
            {descarta ? 'Sí se hará' : 'No se hará'}
          </button>
        </div>
      </form>
    </li>
  );
}

/** El agente dijo en Notion que no puede seguir. */
function Bloqueo({ trabajo, paso, motivo, hacer }: { trabajo: TrabajoManual; paso: Paso; motivo: string; hacer: Hacer }) {
  const [respuesta, setRespuesta] = useBorrador(`bloqueo:${paso.tarea}`);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (await hacer((o) => o.desbloquear(trabajo, paso, respuesta.trim()))) setRespuesta('');
  };
  return (
    <form className="turno formulario sin-margen" onSubmit={enviar}>
      <h3 className="sin-margen">{paso.agente} no puede seguir</h3>
      <pre className="texto">{motivo}</pre>
      <Campo id={`b-${paso.tarea}`} etiqueta="Tu respuesta">
        <textarea id={`b-${paso.tarea}`} required rows={3} value={respuesta} onChange={(e) => setRespuesta(e.target.value)} />
      </Campo>
      <div className="acciones">
        <button className="boton p" disabled={!respuesta.trim()}>Responder para que siga</button>
        <Cancelar trabajo={trabajo} hacer={hacer} />
      </div>
    </form>
  );
}

/** Alguien cambió en Notion un resultado que ya estaba aceptado. */
function VersionNueva({ trabajo, paso, hacer }: { trabajo: TrabajoManual; paso: Paso; hacer: Hacer }) {
  return (
    <section className="turno" aria-label="Versión nueva">
      <h3 className="sin-margen">{paso.agente} dejó en Notion otra versión después de que aceptaras la suya</h3>
      <pre className="texto corto" tabIndex={0} aria-label="Versión nueva">{porDecidir(trabajo, paso)}</pre>
      <div className="acciones">
        <button className="boton p" onClick={() => hacer((o) => o.resolverVersion(trabajo, paso, 'adoptar'))}>Usar la versión nueva</button>
        <button className="boton" onClick={() => hacer((o) => o.resolverVersion(trabajo, paso, 'conservar'))}>Conservar la aceptada</button>
      </div>
    </section>
  );
}

function Imagenes({ trabajo: t, hacer }: { trabajo: TrabajoManual; hacer: Hacer }) {
  const [admite, setAdmite] = useState(false);
  const [quitar, setQuitar] = useState<string | null>(null);
  useEffect(() => { elegirArchivos().then((a) => setAdmite(!!a), () => {}); }, []);
  if (!admite && t.imagenes.length === 0) return null;
  const pendientes = porAprobar(t);
  const usos = [...new Set(t.imagenes.map((i) => i.uso))];
  return (
    <div className="pila-corta">
      <h3 className="sin-margen">Imágenes</h3>
      {t.imagenes.length === 0 && <p className="ayuda">Todavía no hay ninguna guardada en este encargo.</p>}
      {usos.map((uso) => {
        const suyas = t.imagenes.filter((i) => i.uso === uso);
        const piezas = suyas.filter((i) => i.turno);
        return (
          <section key={uso ?? ''} className="pila-corta" aria-label={uso ?? 'Otras imágenes'}>
            {usos.length > 1 || uso ? <h4>{uso ?? 'Otras'}</h4> : null}
            {piezas.length > 1 && (
              <figure className="panoramica">
                <div>{piezas.map((i) => <img key={i.id} src={direccion(i.id)} alt="" />)}</div>
                <figcaption className="ayuda">Así quedan en el perfil, que recorta un poco los lados. Publícalas en el orden que indica cada una; al descargarlas salen enteras.</figcaption>
              </figure>
            )}
            <ul className="imagenes">
              {suyas.map((i) => (
                <li key={i.id}>
                  <img src={direccion(i.id)} alt={i.nombre} loading="lazy" />
                  {i.turno && <b>Publicar en {i.turno}.º lugar</b>}
                  <span className="nombre">{i.nombre}</span>
                  {i.pie && <><pre className="texto corto" tabIndex={0} aria-label={`Texto de ${i.nombre}`}>{i.pie}</pre><Copiar texto={i.pie} etiqueta="Copiar su texto" /></>}
                  <div className="acciones">
                    {pendientes.includes(i)
                      ? <button className="boton p" type="button" onClick={() => hacer((o) => o.aprobarImagenes(t.id, [i.id]))}>Aprobar</button>
                      : <span className="aprobada"><Check size={14} aria-hidden="true" /> Aprobada</span>}
                    <button className="boton" type="button" onClick={() => hacer(async () => descargar(i.nombre, await traer(i.id)))}>
                      <Download size={14} aria-hidden="true" /> Descargar
                    </button>
                    {admite && (quitar === i.id
                      ? <button className="boton peligro" type="button" onClick={() => hacer((o) => o.quitarImagen(t.id, i.id))}>Sí, borrarla</button>
                      : <button className="boton suave" type="button" onClick={() => setQuitar(i.id)}>Quitar</button>)}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <div className="acciones">
        {pendientes.length > 1 && (
          <button className="boton p" type="button" onClick={() => hacer((o) => o.aprobarImagenes(t.id, pendientes.map((i) => i.id)))}>
            Aprobar las {pendientes.length}
          </button>
        )}
        {admite && (
          <label className="boton archivo">
            <ImagePlus size={15} aria-hidden="true" /> Agregar imagen
            <input type="file" accept="image/png,image/jpeg,image/webp" className="sr" onChange={(e) => {
              const archivo = e.target.files?.[0];
              e.target.value = '';
              if (archivo) void hacer((o) => o.agregarImagen(t.id, archivo));
            }} />
          </label>
        )}
      </div>
    </div>
  );
}

function Turno({ trabajo, paso, hacer }: { trabajo: TrabajoManual; paso: Paso; hacer: Hacer }) {
  const [respuesta, setRespuesta] = useBorrador(paso.tarea);
  const [fallo, setFallo] = useState(false);
  const [motivo, setMotivo] = useState('');
  const bandeja = useBandeja();
  const enNotion = !!bandeja.ultima;
  const encargo = enNotion
    ? `Atiende el encargo ${codigo(trabajo)} de la bandeja de la oficina, en https://www.notion.so/${bandeja.pagina}. Escribe el resultado allí, en su hueco PENDIENTE. No envíes ni publiques nada.`
    : [encargoParaPegar(paso), ...(paso.accion === 'revisar' ? [notaVersion(versionActual(trabajo, revisadoPor(trabajo, paso)!) ?? 1)] : [])].join('\n\n');
  const traida = porDecidir(trabajo, paso);
  const vacia = !respuesta.trim();
  // Lo que se esté escribiendo aquí no se pisa; una respuesta anterior de Notion, sí.
  const superada = !vacia && traida !== respuesta.trim() && recibidas(trabajo, paso).includes(respuesta.trim());
  useEffect(() => { if (superada || (traida && vacia)) setRespuesta(traida ?? ''); }, [traida, superada]);
  const url = AGENTES.find((a) => a.nombre === paso.agente)?.url;
  const revisa = paso.accion === 'revisar';

  const entregar = async (estado: EstadoResultado, porque: string | null) => {
    const bien = await hacer(async (o) => {
      // Si ya respondió en Notion, no hace falta haber pulsado «Empezar».
      const impedimento = paso.estado === 'running' ? null : await o.empezar(paso.tarea);
      if (impedimento) throw new Error(impedimento);
      await o.entregar(paso.tarea, estado, respuesta.trim(), porque);
    });
    if (bien) setRespuesta('');
  };

  return (
    <div className="turno">
      <section>
        <h3>1. {!url ? `Lo hace ${paso.agente}` : traida ? `${paso.agente} ya respondió en Notion` : enNotion ? `El encargo está en Notion: avisa a ${paso.agente}` : `Lleva el encargo a ${paso.agente}`}</h3>
        {!traida && <pre className="texto corto" tabIndex={0} aria-label="Encargo">{url ? encargo : textoEncargo(paso.entrada as { instrucciones: string })}</pre>}
        {url && <div className="acciones">
          <Copiar texto={encargo} etiqueta={enNotion ? 'Copiar aviso' : 'Copiar encargo'} principal={!traida} />
          <a className="boton" href={url} target="_blank" rel="noreferrer">Abrir {paso.agente} <ExternalLink size={14} aria-hidden="true" /></a>
        </div>}
      </section>
      <section>
        <h3><label htmlFor={`r-${paso.tarea}`}>2. {!url ? 'Resultado' : enNotion ? 'Su respuesta' : 'Pega aquí su respuesta'}</label></h3>
        {enNotion && <p className="ayuda">{traida
          ? (traida === respuesta.trim() ? `Es la que dejó ${paso.agente} en Notion. Léela antes de decidir.` : <>En Notion hay otra respuesta. <button className="boton suave" type="button" onClick={() => setRespuesta(traida)}>Usar la de Notion</button></>)
          : 'Todavía no hay respuesta en Notion. También puedes pegarla aquí.'}</p>}
        <textarea id={`r-${paso.tarea}`} rows={8} value={respuesta} onChange={(e) => setRespuesta(e.target.value)} />
      </section>
      <section>
        <h3>3. {revisa ? '¿Qué dice la revisión?' : '¿Te sirve?'}</h3>
        <div className="acciones">
          <button className="boton p" disabled={!respuesta.trim()} onClick={() => entregar('completada', null)}>
            {revisa ? 'Está aprobado' : trabajo.pasos.at(-1) === paso ? 'Sí, terminar' : 'Sí, pasar a revisión'}
          </button>
          <button className="boton" disabled={!respuesta.trim()}
                  onClick={() => entregar('revision', revisa ? 'La revisión pide cambios.' : 'Pediste cambios.')}>
            Necesita cambios
          </button>
          <button className="boton suave" aria-expanded={fallo} onClick={() => setFallo(!fallo)}>No salió</button>
          <Cancelar trabajo={trabajo} hacer={hacer} />
        </div>
        {fallo && (
          <form className="formulario" onSubmit={(e) => { e.preventDefault(); void entregar('fallida', motivo.trim()); }}>
            <Campo id={`m-${paso.tarea}`} etiqueta="Qué pasó">
              <input id={`m-${paso.tarea}`} required pattern=".*\S.*" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
            </Campo>
            <div className="acciones"><button className="boton">Cerrar sin resultado</button></div>
          </form>
        )}
      </section>
    </div>
  );
}

/* Una corrección es un trabajo nuevo que lleva lo anterior. Así cada vuelta la
   decide una persona, y dos agentes no pueden quedarse dándose la réplica. */
function Correccion({ trabajo: t, hacer, intento }: { trabajo: TrabajoManual; hacer: Hacer; intento: number }) {
  const [redaccion, revision] = t.pasos;
  const [observaciones, setObservaciones] = useState(revision?.salida?.texto ?? '');
  // La clave sale del trabajo y del intento: pedir dos veces lo mismo no crea dos.
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const vuelta = Number(/ \(vuelta (\d+)\)$/.exec(t.nombre)?.[1] ?? 1) + 1;
    void hacer(async (o) => {
      await o.proponer({
        clave: `correccion:${t.id}:${intento}`,
        titulo: `${t.nombre.replace(/ \(vuelta \d+\)$/, '')} (vuelta ${vuelta})`,
        instrucciones: redaccion.entrada.instrucciones,
        entregables: redaccion.entrada.entregables,
        departamento: t.departamento,
        redacta: redaccion.agente,
        revisa: revision?.agente ?? null,
        correccion: { version_anterior: redaccion.salida!.texto, observaciones: observaciones.trim() },
      }, true);
    });
  };
  return (
    <form className="formulario" onSubmit={enviar}>
      <Campo id={`o-${t.id}`} etiqueta={`Cambios que debe hacer ${redaccion.agente}`}>
        <textarea id={`o-${t.id}`} required rows={5} value={observaciones} onChange={(e) => setObservaciones(e.target.value)} />
      </Campo>
      <div className="acciones">
        <button className="boton p">Pedir la corrección</button>
        <button className="boton" type="button" onClick={() => hacer((o) => o.archivar(t.id))}>Cerrar así</button>
      </div>
    </form>
  );
}

function Cancelar({ trabajo, hacer }: { trabajo: TrabajoManual; hacer: Hacer }) {
  const [seguro, setSeguro] = useState(false);
  if (!seguro) return <button className="boton suave" type="button" onClick={() => setSeguro(true)}>Cancelar trabajo</button>;
  return (
    <span className="confirmar" role="group" aria-label="Confirmar cancelación">
      <button className="boton peligro" type="button" onClick={() => hacer((o) => o.cancelar(trabajo.id))}>Sí, cancelarlo</button>
      <button className="boton suave" type="button" autoFocus onClick={() => setSeguro(false)}>No</button>
    </span>
  );
}

function Restaurar({ hacer, reemplaza = false }: { hacer: Hacer; reemplaza?: boolean }) {
  const [copia, setCopia] = useState<string | null>(null);
  const cargar = (texto: string) => hacer((o) => o.importar(texto)).then(() => setCopia(null));
  if (copia !== null) {
    return (
      <span className="confirmar" role="group" aria-label="Confirmar restauración">
        Se reemplazará todo lo que hay ahora.
        <button className="boton peligro" type="button" onClick={() => cargar(copia)}>Reemplazar</button>
        <button className="boton suave" type="button" autoFocus onClick={() => setCopia(null)}>No</button>
      </span>
    );
  }
  return (
    <label className="boton archivo">
      Cargar una copia
      <input type="file" accept=".json,application/json" className="sr" onChange={async (e) => {
        const archivo = e.target.files?.[0];
        e.target.value = '';
        if (!archivo) return;
        const texto = await archivo.text();
        if (reemplaza) setCopia(texto); else void cargar(texto);
      }} />
    </label>
  );
}

function Copiar({ texto, etiqueta, principal = false }: { texto: string; etiqueta: string; principal?: boolean }) {
  const [dicho, setDicho] = useState<string | null>(null);
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      setDicho('Copiado');
    } catch {
      setDicho('Selecciona el texto y cópialo a mano');
    }
    setTimeout(() => setDicho(null), 2500);
  };
  return (
    <button className={`boton${principal ? ' p' : ''}`} type="button" onClick={copiar}>
      <Copy size={14} aria-hidden="true" /> <span aria-live="polite">{dicho ?? etiqueta}</span>
    </button>
  );
}

const Campo = ({ id, etiqueta, children }: { id: string; etiqueta: string; children: ReactNode }) => (
  <div className="campo"><label htmlFor={id}>{etiqueta}</label>{children}</div>
);
