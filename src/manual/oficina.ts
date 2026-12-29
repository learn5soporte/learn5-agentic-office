/* Modo manual de la oficina: lo que la pantalla puede pedir. Cada cambio pasa
   por las funciones core.orq_* y se guarda antes de darse por hecho. */
import type { EstadoResultado } from '../../orquestador/contrato';
import type { Almacenamiento, Imagen, Imagenes } from './almacenamiento';
import { AGENTES } from './agentes';
import { Base } from './base';
import { borrar, subir } from './imagenes';
import type { Propuesta } from './propuestas';
import { leerEnlaces, porDecidir, recibidas, textoEncargo } from './trabajos';

const ACCIONES = ['redactar', 'revisar'];

export interface NuevoTrabajo {
  /** Repetirla con lo mismo no crea otro trabajo. */
  clave: string;
  titulo: string;
  instrucciones: string;
  /** Qué tiene que quedar hecho para darlo por entregado. */
  entregables?: string;
  departamento: string;
  /** Un agente o la persona que lleva la oficina. */
  redacta: string;
  /** Nulo si no lo revisa otro agente. */
  revisa: string | null;
  correccion?: { version_anterior: string; observaciones: string };
}

export interface Paso {
  tarea: string;
  agente: string;
  accion: string;
  estado: string;
  entrada: Record<string, any>;
  previa: { texto: string } | null;
  salida: { texto: string } | null;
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
}

export interface Estado {
  organizacion: string;
  /** Quien usa la oficina. */
  persona: string;
  modo: string;
  detenido: boolean;
  costoUsd: number;
  trabajos: Trabajo[];
}

const CONSULTA = `
  select json_build_object(
    'organizacion', (select nombre from core.organizaciones),
    'persona', (select nombre from core.miembros where usuario_id = auth.uid()),
    'modo', c.modo, 'detenido', c.detenido,
    'costoUsd', (select coalesce(sum(costo_usd), 0) from core.orq_consumo),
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

/** Si la persona eligió una versión posterior, esa es la que vale. La primera
    sigue en la base y en el historial. */
function conAdoptadas(t: Trabajo): Trabajo {
  const vigente = (p: Paso) => {
    const adoptada = t.historial.filter((s) => s.accion === 'adoptar' && s.detalle.tarea === p.tarea).at(-1);
    return p.salida && adoptada ? { texto: adoptada.detalle.texto as string } : p.salida;
  };
  const salidas = t.pasos.map(vigente);
  return { ...t, pasos: t.pasos.map((p, i) => ({ ...p, salida: salidas[i], previa: p.previa && salidas[i - 1] })) };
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
    return this.enCola(async () => {
      if (!this.usuario) return null;
      const [{ estado }] = await this.base.como<{ estado: Estado }>(this.usuario, CONSULTA);
      return {
        ...estado,
        trabajos: estado.trabajos.map((t) => conAdoptadas({ ...t, imagenes: this.imagenes[t.id] ?? [] })),
      };
    });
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
    // La base exige una reserva por paso, pero en modo manual nunca se usa.
    const comun = { departamento: t.departamento, modelo: 'suscripción propia', costo_max_usd: 0.01 };
    const pasos: unknown[] = [{
      ...comun, titulo: t.titulo, agente: t.redacta, accion: 'redactar',
      entrada: { instrucciones: t.instrucciones, ...(t.entregables && { entregables: t.entregables }), ...t.correccion },
    }];
    if (t.revisa) {
      pasos.push({
        ...comun, titulo: `Revisar: ${t.titulo}`, agente: t.revisa, accion: 'revisar', depende_de: 1,
        entrada: {
          instrucciones: 'Comprueba si el resultado cumple el encargo original. Di primero si lo apruebas; si no, enumera los cambios concretos que necesita.',
          encargo_original: textoEncargo(t),
        },
      });
    }
    return this.cambiar(async () => {
      // Una persona también puede ser responsable: se le da permiso la primera vez.
      if (!AGENTES.some((a) => a.nombre === t.redacta)
        && !(await this.pedir('select 1 from core.orq_permisos where agente = $1 and accion = $2', [t.redacta, 'redactar'])).length) {
        await this.pedir('select core.orq_permitir($1, $2, true)', [t.redacta, 'redactar']);
      }
      const [{ id }] = await this.pedir<{ id: string }>(
        'select core.orq_proponer($1, $2, $3, $4, $5) as id',
        [t.clave, t.titulo, pasos.length, pasos.length * comun.costo_max_usd, JSON.stringify(pasos)]);
      if (autorizar) await this.pedir('select core.orq_autorizar($1)', [id]);
      return id;
    });
  }

  /** Registra lo que un agente propuso en Notion. Descartarlo también queda
      registrado, para que no se vuelva a proponer. */
  async registrar(p: Propuesta, decision: 'autorizar' | 'descartar') {
    const id = await this.proponer(p.trabajo, decision === 'autorizar');
    if (decision === 'descartar') await this.cancelar(id);
  }

  autorizar(trabajo: string) {
    return this.cambiar(() => this.pedir('select core.orq_autorizar($1)', [trabajo]));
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
    return this.cambiar(() => this.pedir('select core.orq_entregar($1, $2, $3, $4)',
      [tarea, estado, JSON.stringify(texto ? { texto } : null), motivo]));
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

  /** Anota lo que llegó de Notion. Solo lo que es distinto de lo último. */
  recibir(respuestas: Record<string, string>) {
    return this.cambiar(async () => {
      const [{ estado }] = await this.base.como<{ estado: Estado }>(this.usuario!, CONSULTA);
      for (const t of estado.trabajos) {
        for (const p of t.pasos) {
          const texto = respuestas[p.tarea];
          if (texto && recibidas(t, p).at(-1) !== texto) await this.anotar(t.id, 'recibir', { tarea: p.tarea, agente: p.agente, texto });
        }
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
     ni se envía nada: se anota, y nada se da por hecho sin evidencia. */
  publicado(trabajo: string, enlaces: string[]) {
    return this.cambiar(async () => {
      if (!leerEnlaces(enlaces.join('\n'))) throw new Error('Para darlo por publicado hace falta el enlace de la publicación.');
      await this.anotar(trabajo, 'publicar', { enlaces });
    });
  }

  entregado(trabajo: string, evidencia: string) {
    return this.cambiar(async () => {
      if (!evidencia.trim()) throw new Error('Para darlo por entregado hace falta la evidencia.');
      await this.anotar(trabajo, 'entregar', { evidencia: evidencia.trim() });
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
