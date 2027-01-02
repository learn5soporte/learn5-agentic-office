/* Modo manual de la oficina: lo que la pantalla puede pedir. Cada cambio pasa
   por las funciones core.orq_* y se guarda antes de darse por hecho. */
import type { EstadoResultado } from '../../orquestador/contrato';
import type { Almacenamiento, Imagen, Imagenes } from './almacenamiento';
import { AGENTES } from './agentes';
import { Base } from './base';
import { borrar, subir } from './imagenes';
import { faltaLimites, fuera, siguienteAccion, vigente, freno, usados, type Limites, type Mandato } from './mandato';
import {
  avances, claveParte, estadoNecesidad, faltaCerrar, leerNecesidades, problemasReparto, sugerir, trabajoDe, vigenteDe,
  type Necesidad, type Parte, type SucesoNecesidad,
} from './necesidades';
import { problemasTrabajo, type Propuesta } from './propuestas';
import {
  codigo, conVersionNueva, conVersiones, entregablesDe, esBloqueo, faltaEvidencia, faltaVersion, porDecidir, recibidas, revisadoPor, senalDe, textoEncargo,
  versionActual, versionDeclarada,
} from './trabajos';

const ACCIONES = ['redactar', 'revisar'];

export interface NuevoTrabajo {
  /** Repetirla con lo mismo no crea otro trabajo. */
  clave: string;
  titulo: string;
  instrucciones: string;
  /** Qué tiene que quedar hecho para darlo por entregado. */
  entregables?: string;
  /** Dónde se publicará. Cada sitio pide su propio enlace. */
  publicarEn?: string[];
  departamento: string;
  /** Un agente o la persona que lleva la oficina. */
  redacta: string;
  /** Nulo si no lo revisa otro agente. */
  revisa: string | null;
  correccion?: { version_anterior: string; observaciones: string };
  /** Los ids de las especialidades que participan. */
  especialidades?: string[];
  /** Las claves de los encargos cuyo resultado necesita antes de empezar. */
  dependeDe?: string[];
}

export interface Paso {
  tarea: string;
  agente: string;
  accion: string;
  estado: string;
  entrada: Record<string, any>;
  previa: { texto: string } | null;
  salida: { texto: string } | null;
  /** Los textos distintos que ha tenido, en orden. La primera es la 1. */
  versiones: string[];
  /** Cuál vale, o nulo si ninguna está aceptada. */
  version: number | null;
  /** Ya se había revisado, pero el resultado cambió después. */
  reabierta: boolean;
}

export interface Suceso { entidad: string; accion: string; cuando: string; detalle: Record<string, any> }

export interface Trabajo {
  id: string;
  clave: string;
  nombre: string;
  estado: 'propuesto' | 'activo' | 'completado' | 'en_revision' | 'bloqueado' | 'fallido' | 'cancelado';
  motivo: string | null;
  creado: string;
  departamento: string;
  pasos: Paso[];
  historial: Suceso[];
  imagenes: Imagen[];
  /** Es parte de un mandato ya autorizado: no espera otro permiso. */
  enMandato: boolean;
  /** Los códigos de lo que todavía le falta para empezar. */
  espera: string[];
  /** Los resultados aceptados con los que empezó. */
  apoyos: { codigo: string; texto: string }[];
}

export interface Estado {
  organizacion: string;
  /** Quien usa la oficina. */
  persona: string;
  modo: string;
  detenido: boolean;
  costoUsd: number;
  /** El último que activó la persona, si no lo ha retirado. Puede haber vencido. */
  mandato: Mandato | null;
  huboMandato: boolean;
  trabajos: Trabajo[];
  necesidades: Necesidad[];
}

const CONSULTA = `
  select json_build_object(
    'organizacion', (select nombre from core.organizaciones),
    'persona', (select nombre from core.miembros where usuario_id = auth.uid()),
    'modo', c.modo, 'detenido', c.detenido,
    'costoUsd', (select coalesce(sum(costo_usd), 0) from core.orq_consumo),
    'huboMandato', exists (select 1 from core.eventos where accion = 'mandato_activar'),
    'mandato', (select case when m.accion = 'mandato_activar'
        then m.detalle || jsonb_build_object('id', m.id, 'desde', m.cuando) end
      from core.eventos m where m.entidad = 'orq_control' and m.accion in ('mandato_activar', 'mandato_retirar')
      order by m.cuando desc limit 1),
    'sucesos', (select coalesce(json_agg(json_build_object(
        'id', n.entidad_id, 'accion', n.accion, 'cuando', n.cuando, 'detalle', n.detalle) order by n.cuando), '[]')
      from core.eventos n where n.entidad = 'necesidad'),
    'trabajos', (select coalesce(json_agg(json_build_object(
      'id', f.id, 'clave', f.clave, 'nombre', f.nombre, 'estado', f.estado, 'motivo', f.motivo, 'creado', f.creado,
      'departamento', (select t.departamento from core.tareas t join core.orq_pasos p on p.tarea_id = t.id
        where p.flujo_id = f.id and p.orden = 1),
      'pasos', (select json_agg(json_build_object(
          'tarea', p.tarea_id, 'agente', p.agente, 'accion', p.accion, 'estado', p.estado,
          'entrada', p.entrada, 'salida', p.salida, 'previa', a.salida) order by p.orden)
        from core.orq_pasos p left join core.orq_pasos a on a.tarea_id = p.depende_de
        where p.flujo_id = f.id),
      'historial', (select json_agg(json_build_object(
          'entidad', e.entidad_id, 'accion', e.accion, 'cuando', e.cuando, 'detalle', e.detalle) order by e.cuando)
        from core.eventos e where e.entidad in ('orq_flujo', 'orq_paso') and (e.entidad_id = f.id
          or e.entidad_id in (select tarea_id from core.orq_pasos where flujo_id = f.id)))
    ) order by f.creado desc), '[]') from core.orq_flujos f)
  ) as estado from core.orq_control c`;

/** De qué encargos depende este, con la versión que vale de cada uno. */
const dependencias = (t: Trabajo, todos: Trabajo[]) => ((t.pasos[0].entrada.depende_de ?? []) as string[]).map((clave) => {
  const primero = todos.find((x) => x.clave === clave);
  return { clave, trabajo: primero && vigenteDe(primero, todos) };
});

/** Lo que un encargo debe al mandato del que es parte. */
function conMandato(t: Trabajo, todos: Trabajo[], necesidades: Necesidad[]): Trabajo {
  const n = necesidades.find((x) => x.partes.some((p) => claveParte(x.id, p.n) === t.clave));
  const omitida = (clave: string) => !!n?.partes.some((p) => claveParte(n.id, p.n) === clave && n.omitidas[p.n] !== undefined);
  const suyas = dependencias(t, todos);
  const usa: string[] = t.historial.find((s) => s.accion === 'liberar_parte')?.detalle.usa ?? [];
  return {
    ...t, enMandato: !!n?.autorizada && !n.cancelada,
    espera: suyas.filter((d) => !omitida(d.clave) && !(d.trabajo?.estado === 'completado' && !conVersionNueva(d.trabajo)))
      .map((d) => (d.trabajo ? codigo(d.trabajo) : 'una parte que falta')),
    apoyos: usa.map((c) => ({ codigo: c, texto: todos.find((x) => codigo(x) === c)?.pasos[0].salida?.texto ?? '' })),
  };
}

export class Oficina {
  private usuario: string | null = null;
  private cola: Promise<unknown> = Promise.resolve();
  private oyentes = new Set<() => void>();
  private imagenes: Imagenes = {};

  private constructor(private base: Base, private almacen: Almacenamiento, private copia: string | null) {}

  static async abrir(almacen: Almacenamiento): Promise<Oficina> {
    const [base, copia] = await Promise.all([Base.abrir(), almacen.leer()]);
    const oficina = new Oficina(base, almacen, copia);
    await oficina.cargar(copia);
    oficina.imagenes = await almacen.imagenes();
    return oficina;
  }

  get donde() { return this.almacen.donde; }

  bandeja() { return this.almacen.bandeja(); }
  fijarBandeja(pagina: string | null) { return this.almacen.fijarBandeja(pagina); }

  /** Avisa después de cada cambio guardado, también si vino de otro sitio. */
  escuchar(avisar: () => void): () => void {
    this.oyentes.add(avisar);
    return () => { this.oyentes.delete(avisar); };
  }

  private avisar() { for (const avisar of [...this.oyentes]) avisar(); }

  /** Nulo si todavía no se ha creado la organización. */
  leer(): Promise<Estado | null> {
    return this.enCola(() => this.estado());
  }

  private async estado(): Promise<Estado | null> {
    if (!this.usuario) return null;
    const [{ estado: { sucesos, ...estado } }] = await this.base.como<{ estado: Estado & { sucesos: SucesoNecesidad[] } }>(this.usuario, CONSULTA);
    const necesidades = leerNecesidades(sucesos);
    const trabajos = estado.trabajos.map((t) =>
      conVersiones({ ...t, imagenes: this.imagenes[t.id] ?? [], enMandato: false, espera: [], apoyos: [] }));
    return { ...estado, necesidades, trabajos: trabajos.map((t) => conMandato(t, trabajos, necesidades)) };
  }

  /** Trae lo que se haya guardado desde otra pestaña o dispositivo. */
  actualizar(): Promise<boolean> {
    return this.enCola(async () => {
      const imagenes = await this.almacen.imagenes();
      const otras = JSON.stringify(imagenes) !== JSON.stringify(this.imagenes);
      this.imagenes = imagenes;
      const cambio = await this.almacen.cambio();
      if (!cambio && !otras) return false;
      if (cambio) await this.cargar(await this.almacen.leer());
      this.avisar();
      return true;
    });
  }

  crear(organizacion: string, persona: string) {
    return this.cambiar(async () => {
      if (this.usuario) throw new Error('La oficina ya está creada.');
      const usuario = crypto.randomUUID();
      await this.base.administrar(async (tx) => {
        const { rows: [{ id }] } = await tx.query<{ id: string }>(
          'insert into core.organizaciones (nombre) values ($1) returning id', [organizacion]);
        await tx.query('insert into auth.users values ($1)', [usuario]);
        await tx.query(`insert into core.miembros (usuario_id, org_id, nombre, rol)
          values ($1, $2, $3, 'aprobacion')`, [usuario, id, persona]);
      });
      this.usuario = usuario;
      // Con los valores de partida: modo manual y tope de 0 USD.
      await this.pedir('select core.orq_configurar()');
      for (const { nombre } of AGENTES) {
        for (const accion of ACCIONES) {
          await this.pedir('select core.orq_permitir($1, $2, true)', [nombre, accion]);
        }
      }
      await this.pedir('select core.orq_reanudar()');
    });
  }

  proponer(t: NuevoTrabajo, autorizar: boolean) {
    return this.cambiar(async () => {
      this.comprobar(problemasTrabajo(t, (await this.estado())?.persona));
      return this.crearTrabajo(t, autorizar);
    });
  }

  private comprobar(problemas: string[]) {
    if (problemas.length) throw new Error(`No se puede registrar: ${problemas.join('; ')}.`);
  }

  private async crearTrabajo(t: NuevoTrabajo, autorizar: boolean): Promise<string> {
    // La base exige una reserva por paso, pero en modo manual nunca se usa.
    const comun = { departamento: t.departamento, modelo: 'suscripción propia', costo_max_usd: 0.01 };
    const pasos: unknown[] = [{
      ...comun, titulo: t.titulo, agente: t.redacta, accion: 'redactar',
      entrada: { instrucciones: t.instrucciones, ...(t.entregables && { entregables: t.entregables }),
        ...(t.publicarEn?.length && { publicar_en: t.publicarEn }), ...t.correccion,
        ...(t.especialidades?.length && { especialidades: t.especialidades }),
        ...(t.dependeDe?.length && { depende_de: t.dependeDe }) },
    }];
    if (t.revisa) {
      pasos.push({
        ...comun, titulo: `Revisar: ${t.titulo}`, agente: t.revisa, accion: 'revisar', depende_de: 1,
        entrada: {
          instrucciones: 'Comprueba si el resultado cumple el encargo original. Di primero si lo apruebas; si no, enumera los cambios concretos que necesita.',
          encargo_original: textoEncargo({ ...t, publicar_en: t.publicarEn }),
        },
      });
    }
    // Una persona también puede ser responsable: se le da permiso la primera vez.
    if (!AGENTES.some((a) => a.nombre === t.redacta)
      && !(await this.pedir('select 1 from core.orq_permisos where agente = $1 and accion = $2', [t.redacta, 'redactar'])).length) {
      await this.pedir('select core.orq_permitir($1, $2, true)', [t.redacta, 'redactar']);
    }
    const [{ id }] = await this.pedir<{ id: string }>(
      'select core.orq_proponer($1, $2, $3, $4, $5) as id',
      [t.clave, t.titulo, pasos.length, pasos.length * comun.costo_max_usd, JSON.stringify(pasos)]);
    if (autorizar) await this.darPermiso(id);
    return id;
  }

  /** Registra lo que un agente propuso en Notion. Descartarlo también queda
      registrado, para que no se vuelva a proponer. */
  registrar(p: Propuesta, decision: 'autorizar' | 'descartar') {
    return this.cambiar(async () => {
      if (decision === 'autorizar') {
        // No basta con que la pantalla lo impida, ni con lo que diga la propuesta.
        const falta = problemasTrabajo(p.trabajo, (await this.estado())?.persona);
        this.comprobar([...new Set([...p.problemas, ...falta, ...(p.trabajo.entregables?.trim() ? [] : ['faltan los entregables'])])]);
      }
      const id = await this.crearTrabajo(p.trabajo, decision === 'autorizar');
      if (decision === 'descartar') await this.pedir('select core.orq_cancelar($1, $2)', [id, 'Cancelado desde la oficina.']);
      return id;
    });
  }

  /* Mandatos de trabajo. Cada uno es una necesidad con su reparto; todo queda en
     la bitácora, y lo que se hace son encargos normales de la oficina. */
  async registrarNecesidad(titulo: string, texto: string, partes?: Parte[]): Promise<string> {
    const id = crypto.randomUUID();
    await this.cambiar(async () => {
      if (!titulo.trim() || !texto.trim()) throw new Error('Describe la necesidad y ponle un título.');
      const persona = (await this.estado())!.persona;
      await this.anotarNecesidad(id, 'registrar', {
        titulo: titulo.trim(), texto: texto.trim(), partes: partes ?? sugerir(texto, titulo.trim(), persona),
      });
    });
    return id;
  }

  /** Guarda otro reparto. Solo mientras no esté autorizado. */
  repartir(id: string, partes: Parte[]) {
    return this.cambiar(async () => {
      await this.pendiente(id);
      await this.anotarNecesidad(id, 'repartir', { partes });
    });
  }

  /** Autoriza el reparto entero: crea un encargo por parte y empieza lo que no
      espera a nadie. Lo demás sale solo cuando se acepta lo que necesita. */
  autorizarNecesidad(id: string, partes: Parte[]) {
    return this.cambiar(async () => {
      const n = await this.pendiente(id);
      const { persona } = (await this.estado())!;
      this.comprobar(problemasReparto(partes, persona));
      if (JSON.stringify(partes) !== JSON.stringify(n.partes)) await this.anotarNecesidad(id, 'repartir', { partes });
      for (const p of partes) {
        const t = trabajoDe({ ...n, partes }, p, persona);
        this.comprobar(problemasTrabajo(t, persona));
        await this.crearTrabajo(t, false);
      }
      await this.anotarNecesidad(id, 'autorizar', {});
    });
  }

  /** Sigue sin una parte: cancela su encargo y deja pasar a quien la esperaba. */
  omitirParte(id: string, parte: number, motivo: string) {
    return this.cambiar(async () => {
      if (!motivo.trim()) throw new Error('Di por qué no se hará.');
      const e = (await this.estado())!;
      const n = e.necesidades.find((x) => x.id === id);
      const avance = n && estadoNecesidad(n, e.trabajos) === 'en_marcha' && avances(n, e.trabajos).find((a) => a.parte.n === parte && !a.terminada);
      if (!avance) throw new Error('Esa parte ya no está pendiente.');
      await this.cancelarAbierto(avance.trabajo, 'Se decidió no hacer esta parte.');
      await this.anotarNecesidad(id, 'omitir', { parte, motivo: motivo.trim() });
    });
  }

  cancelarNecesidad(id: string) {
    return this.cambiar(async () => {
      const e = (await this.estado())!;
      const n = e.necesidades.find((x) => x.id === id);
      if (!n || n.cerrada || n.cancelada) throw new Error('Ese mandato ya terminó.');
      for (const { trabajo } of avances(n, e.trabajos)) await this.cancelarAbierto(trabajo, 'Se canceló el mandato.');
      await this.anotarNecesidad(id, 'cancelar', {});
    });
  }

  /** El cierre efectivo: todo entregado, con evidencia y con lo que se consiguió. */
  cerrarNecesidad(id: string, nota: string) {
    return this.cambiar(async () => {
      const e = (await this.estado())!;
      const n = e.necesidades.find((x) => x.id === id);
      const falta = n ? faltaCerrar(n, e.trabajos) : 'Ese mandato no existe.';
      if (falta) throw new Error(falta);
      if (!nota.trim()) throw new Error('Di qué se consiguió.');
      await this.anotarNecesidad(id, 'cerrar', { nota: nota.trim() });
    });
  }

  private async pendiente(id: string): Promise<Necesidad> {
    const e = (await this.estado())!;
    const n = e.necesidades.find((x) => x.id === id);
    if (!n || estadoNecesidad(n, e.trabajos) !== 'por_autorizar') throw new Error('Ese mandato ya no está por autorizar.');
    return n;
  }

  private async cancelarAbierto(t: Trabajo | null, motivo: string) {
    if (t && ['propuesto', 'activo', 'bloqueado'].includes(t.estado) && !t.pasos.some((p) => p.reabierta)) {
      await this.pedir('select core.orq_cancelar($1, $2)', [t.id, motivo]);
    }
  }

  private anotarNecesidad(id: string, accion: string, detalle: Record<string, unknown>) {
    return this.pedir(`insert into core.eventos (actor, entidad, entidad_id, accion, detalle, cuando)
      values (auth.uid()::text, 'necesidad', $1, $2, $3, clock_timestamp())`, [id, accion, JSON.stringify(detalle)]);
  }

  /** Da paso a las partes de un mandato autorizado que ya no esperan a nadie. */
  private async liberar() {
    const e = this.usuario ? await this.estado() : null;
    if (!e || e.detenido) return;
    for (const t of e.trabajos.filter((x) => x.estado === 'propuesto' && x.enMandato && !x.espera.length)) {
      await this.darPermiso(t.id);
      const usa = dependencias(t, e.trabajos).filter((d) => d.trabajo?.estado === 'completado').map((d) => codigo(d.trabajo!));
      await this.anotar(t.id, 'liberar_parte', { usa });
    }
  }

  /** Autoriza de antemano el trabajo interno que quepa en unos límites. */
  activarMandato(limites: Limites) {
    return this.cambiar(async () => {
      const falta = faltaLimites(limites);
      if (falta) throw new Error(falta);
      const { departamentos, agentes, maximo, hasta } = limites;
      await this.anotarControl('mandato_activar', { departamentos, agentes, maximo, hasta });
    });
  }

  retirarMandato() { return this.cambiar(() => this.anotarControl('mandato_retirar', {})); }

  private anotarControl(accion: string, detalle: Record<string, unknown>) {
    return this.pedir(`insert into core.eventos (actor, entidad, accion, detalle)
      values (auth.uid()::text, 'orq_control', $1, $2)`, [accion, JSON.stringify(detalle)]);
  }

  /** Aparta una plaza del mandato para un encargo que la persona acaba de
      autorizar. Va en el mismo cambio que la autorización: o están las dos, o ninguna. */
  private async reservar(id: string) {
    const e = (await this.estado())!;
    const m = vigente(e);
    const t = e.trabajos.find((x) => x.id === id)!;
    if (!m || e.detenido || freno(e.trabajos) || usados(m, e.trabajos) >= m.maximo || fuera(m, t)) return;
    await this.anotar(id, 'mandato_reservar', { mandato: m.id, hasta: m.hasta });
  }

  /** Pasa a revisión los resultados que el mandato vigente cubre, y nada más. */
  async aplicarMandato(): Promise<number> {
    for (let hechas = 0; ; hechas += 1) {
      const e = await this.leer();
      if (!e || !siguienteAccion(e)) return hechas;
      await this.cambiar(async () => {
        // Se vuelve a mirar dentro del turno: la persona pudo retirarlo.
        const accion = siguienteAccion((await this.estado())!);
        if (!accion) return;
        const { trabajo: { id, pasos: [{ tarea, estado }] }, texto } = accion;
        if (estado !== 'running') await this.pedir('select core.orq_tomar_manual($1)', [tarea]);
        await this.cerrarPaso(tarea, 'completada', texto, null);
        await this.anotar(id, 'mandato_revisar', {});
      });
    }
  }

  autorizar(trabajo: string) { return this.cambiar(() => this.darPermiso(trabajo)); }

  private async darPermiso(id: string) {
    await this.pedir('select core.orq_autorizar($1)', [id]);
    await this.reservar(id);
  }

  /** Devuelve por qué no se puede empezar, o nulo si ya está en marcha. */
  empezar(tarea: string): Promise<string | null> {
    return this.cambiar(async () => {
      const [{ r }] = await this.pedir<{ r: any }>('select core.orq_tomar_manual($1) as r', [tarea]);
      if (r.tipo === 'ejecutar') return null;
      return r.tipo === 'detenido' ? 'La oficina está en pausa. Reanúdala para empezar.' : r.motivo;
    });
  }

  entregar(tarea: string, estado: EstadoResultado, texto: string, motivo: string | null) {
    return this.cambiar(() => this.cerrarPaso(tarea, estado, texto, motivo));
  }

  private async cerrarPaso(tarea: string, estado: EstadoResultado, texto: string, motivo: string | null) {
    const t = (await this.estado())?.trabajos.find((x) => x.pasos.some((p) => p.tarea === tarea));
    const paso = t?.pasos.find((p) => p.tarea === tarea);
    const revisado = t && paso && revisadoPor(t, paso);
    const sobre = revisado?.version;
    // Un cierre sin resultado no es una revisión: no dice nada de ninguna versión.
    const falta = estado !== 'fallida' && t && paso && faltaVersion(t, paso, texto);
    if (falta) throw new Error(falta);
    if (paso?.reabierta) {
      if (estado === 'fallida') throw new Error('Ya hay un resultado: acepta la revisión nueva o pide cambios.');
      await this.anotar(t!.id, estado === 'completada' ? 'aceptar_revision' : 'rechazar_revision', { tarea, texto, sobre });
      return;
    }
    await this.pedir('select core.orq_entregar($1, $2, $3, $4)',
      [tarea, estado, JSON.stringify(texto ? { texto } : null), motivo]);
    if (revisado && estado !== 'fallida') await this.anotar(t!.id, 'revisar_version', { tarea, sobre });
  }

  cancelar(trabajo: string) {
    return this.cambiar(() => this.pedir('select core.orq_cancelar($1, $2)',
      [trabajo, 'Cancelado desde la oficina.']));
  }

  /** Da por cerrado un trabajo que pedía cambios. */
  archivar(trabajo: string) {
    return this.cambiar(() => this.pedir(`insert into core.eventos (actor, entidad, entidad_id, accion)
      values (auth.uid()::text, 'orq_flujo', $1, 'archivar')`, [trabajo]));
  }

  /** Anota lo que llegó de Notion. Solo lo que es distinto de lo último. Una
      revisión queda ligada a la versión que dice haber revisado; si no lo dice, a ninguna. */
  recibir(respuestas: Record<string, string>, senales: Record<string, string> = {}) {
    return this.cambiar(async () => {
      for (const t of Object.keys(senales).length ? (await this.estado())!.trabajos : []) {
        for (const p of t.pasos) {
          const texto = senales[p.tarea];
          if (texto && senalDe(t, p)?.detalle.texto !== texto) await this.anotar(t.id, 'senal', { tarea: p.tarea, agente: p.agente, texto });
        }
      }
      const ids = (await this.estado())!.trabajos.flatMap((t) => t.pasos.map((_, i) => [t.id, i] as const));
      for (const [id, i] of ids) {
        const t = (await this.estado())!.trabajos.find((x) => x.id === id)!;
        const p = t.pasos[i];
        const texto = respuestas[p.tarea];
        if (!texto || recibidas(t, p).at(-1) === texto) continue;
        const revisado = revisadoPor(t, p);
        const declarada = revisado && versionDeclarada(texto);
        await this.anotar(id, 'recibir', { tarea: p.tarea, agente: p.agente, texto,
          ...(revisado && { sobre: declarada ?? (esBloqueo(texto) ? versionActual(t, revisado) ?? 1 : 0), declarada: !!declarada }) });
      }
    });
  }

  /** Decide sobre una versión que llegó después de aceptar otra. */
  resolverVersion(t: Trabajo, p: Paso, decision: 'adoptar' | 'conservar') {
    const texto = porDecidir(t, p);
    return this.cambiar(() => this.anotar(t.id, decision, { tarea: p.tarea, texto }));
  }

  /** Responde a un agente que no podía seguir. Vuelve a ser su turno. */
  desbloquear(t: Trabajo, p: Paso, respuesta: string) {
    const motivo = porDecidir(t, p);
    return this.cambiar(() => this.anotar(t.id, 'desbloquear', { tarea: p.tarea, motivo, respuesta }));
  }

  /* Lo que la persona dice que pasó con un trabajo aprobado. Aquí no se publica
     ni se envía nada: se anota, entregable por entregable, y con evidencia. */
  anotarEvidencia(trabajo: string, entregable: string, evidencia: string) {
    return this.cambiar(async () => {
      const t = (await this.estado())!.trabajos.find((x) => x.id === trabajo);
      const e = t?.estado === 'completado' && entregablesDe(t).find((x) => x.clave === entregable);
      if (!e) throw new Error('Ese entregable no está pendiente.');
      const falta = faltaEvidencia(e, evidencia);
      if (falta) throw new Error(falta);
      await this.anotar(trabajo, 'evidencia', { entregable, evidencia: evidencia.trim() });
    });
  }

  /** Un entregable que al final no se hará. Se dice por qué. */
  descartarEntregable(trabajo: string, entregable: string, motivo: string) {
    return this.cambiar(async () => {
      if (!motivo.trim()) throw new Error('Di por qué no se hará.');
      await this.anotar(trabajo, 'descartar_entregable', { entregable, motivo: motivo.trim() });
    });
  }

  reabrir(trabajo: string) { return this.cambiar(() => this.anotar(trabajo, 'reabrir', {})); }

  aprobarImagenes(trabajo: string, imagenes: string[]) {
    return this.cambiar(() => this.anotar(trabajo, 'aprobar_imagenes', { imagenes }));
  }

  private anotar(trabajo: string, accion: string, detalle: Record<string, unknown>) {
    return this.pedir(`insert into core.eventos (actor, entidad, entidad_id, accion, detalle)
      values (auth.uid()::text, 'orq_flujo', $1, $2, $3)`, [trabajo, accion, JSON.stringify(detalle)]);
  }

  agregarImagen(trabajo: string, archivo: File) {
    return this.enCola(async () => {
      const id = await subir(archivo);
      try {
        await this.anotarImagenes(trabajo, (previas) => [...previas, { id, nombre: archivo.name }]);
      } catch (error) {
        await borrar(id).catch(() => { /* queda suelta, pero no se ve en ningún trabajo */ });
        throw error;
      }
    });
  }

  quitarImagen(trabajo: string, id: string) {
    return this.enCola(async () => {
      await this.anotarImagenes(trabajo, (previas) => previas.filter((i) => i.id !== id));
      await borrar(id);
    });
  }

  /** Parte de lo guardado, no de lo que hay en pantalla: otro pudo añadir una. */
  private async anotarImagenes(trabajo: string, cambio: (previas: Imagen[]) => Imagen[]) {
    const guardadas = await this.almacen.imagenes();
    const nuevas = { ...guardadas, [trabajo]: cambio(guardadas[trabajo] ?? []) };
    await this.almacen.fijarImagenes(nuevas);
    this.imagenes = nuevas;
    this.avisar();
  }

  pausar() {
    return this.cambiar(() => this.pedir('select core.orq_detener($1)', ['En pausa desde la oficina.']));
  }

  reanudar() { return this.cambiar(() => this.pedir('select core.orq_reanudar()')); }

  exportar(): Promise<string> { return this.enCola(() => this.base.volcar()); }

  importar(copia: string) {
    return this.cambiar(async () => {
      await this.cargar(copia);
      if (!this.usuario) throw new Error('La copia no tiene ninguna oficina dentro.');
    });
  }

  private pedir<T>(consulta: string, valores: unknown[] = []): Promise<T[]> {
    if (!this.usuario) throw new Error('Primero hay que crear la oficina.');
    return this.base.como<T>(this.usuario, consulta, valores);
  }

  private async cargar(copia: string | null) {
    await this.base.restaurar(copia);
    this.usuario = await this.base.administrar(async (tx) => (await tx.query<{ usuario_id: string }>(
      "select usuario_id from core.miembros where rol = 'aprobacion' and not es_agente")).rows[0]?.usuario_id ?? null);
    this.copia = copia;
  }

  /** De uno en uno, para que nadie lea ni guarde un cambio a medias. */
  private enCola<T>(tarea: () => Promise<T>): Promise<T> {
    const turno = this.cola.then(tarea);
    this.cola = turno.catch(() => {});
    return turno;
  }

  /** Hace el cambio y lo guarda. Si algo falla, todo queda como estaba
      guardado: la pantalla nunca enseña algo que se perdería al cerrar. */
  private cambiar<T>(tarea: () => Promise<T>): Promise<T> {
    return this.enCola(async () => {
      const guardada = this.copia;
      try {
        const resultado = await tarea();
        await this.liberar();
        const copia = await this.base.volcar();
        await this.almacen.guardar(copia);
        this.copia = copia;
        this.avisar();
        return resultado;
      } catch (error) {
        const actual = await this.almacen.leer().catch(() => guardada);
        await this.cargar(actual);
        throw error;
      }
    });
  }
}
