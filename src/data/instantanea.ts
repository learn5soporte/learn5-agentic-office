/* Convierte los encargos guardados en lo que enseña la oficina. Todo sale de
   ahí: sin encargos no hay tareas, ni actividad, ni agentes, y se cuenta cero. */
import { DEPARTAMENTOS } from '../domain/departamentos';
import { abierta } from '../domain/tareas';
import type { Agente, Aprobacion, EstadoTarea, Evento, Indicador, Instantanea, Slug, Tarea } from '../domain/types';
import type { Estado, Paso, Trabajo } from '../manual/oficina';
import { VERBO, decidePersona, esBloqueo, esperaCambios, esperaEntrega, porDecidir, situacion, suceso } from '../manual/trabajos';
import { CONTRATO_DATOS } from './adaptador';

const FUENTE = 'Encargos de la oficina';

function estadoTarea(t: Trabajo, p: Paso, todos: Trabajo[]): EstadoTarea {
  if (t.estado === 'bloqueado' && p.estado === 'queued') return 'blocked';
  // Lo que respondió espera a la persona, no al agente.
  const respuesta = t.estado === 'activo' && !p.salida ? porDecidir(t, p) : null;
  if (respuesta) return esBloqueo(respuesta) ? 'blocked' : 'review';
  // Una versión que ya se corrigió o se dio por cerrada no espera nada.
  if (p.estado === 'review' && !esperaCambios(t, todos)) return 'completed';
  // Aprobar el resultado no lo entrega: el encargo sigue abierto hasta entonces.
  if (p === t.pasos[0] && esperaEntrega(t)) return 'approved';
  return p.estado as EstadoTarea;
}

/** Los pasos a los que un trabajo ya cerrado nunca llegó no son tareas. */
const cuenta = (t: Trabajo, p: Paso) =>
  ['propuesto', 'activo', 'bloqueado'].includes(t.estado) || !['queued', 'blocked'].includes(p.estado);

export function crearInstantanea(estado: Estado | null, donde: string): Instantanea {
  const trabajos = estado?.trabajos ?? [];
  const idAgente = (agente: string, slug: string) => `${agente}:${slug}`;

  const tareas: Tarea[] = trabajos.flatMap((t) => t.pasos.filter((p) => cuenta(t, p)).map((p) => ({
    id: p.tarea,
    departamento: t.departamento as Slug,
    titulo: p.accion === 'revisar' ? `Revisar: ${t.nombre}` : t.nombre,
    objetivo: p.entrada.instrucciones ?? '',
    criterioAceptacion: p.entrada.entregables ?? '',
    estado: estadoTarea(t, p, trabajos),
    prioridad: null,
    responsable: p.agente,
    agenteId: idAgente(p.agente, t.departamento),
    vence: null,
    creada: t.creado,
  })));

  const agentes = new Map<string, Agente>();
  for (const t of tareas.filter((x) => abierta(x) && !['review', 'approved'].includes(x.estado)
    && x.responsable !== estado?.persona)) {
    const previo = agentes.get(t.agenteId!);
    agentes.set(t.agenteId!, {
      id: t.agenteId!, nombre: t.responsable, rol: 'Trabaja con tu suscripción', departamento: t.departamento,
      proveedor: t.responsable, ultimoLatido: null, capacidades: [],
      // Nadie avisa de si está escribiendo: solo se sabe que tomó el encargo.
      estado: t.estado === 'running' || previo?.estado === 'assigned' ? 'assigned' : 'idle',
    });
  }

  const eventos: Evento[] = trabajos.flatMap((t) => t.historial.map((s, i) => ({
    id: `${t.id}:${i}`,
    actor: s.accion === 'recibir' ? s.detalle.agente : estado!.persona,
    entidad: t.nombre,
    accion: `${suceso(s)}: ${t.nombre}`
      + (s.accion === 'iniciar' ? ` (${s.detalle.agente} ${VERBO[s.detalle.accion] ?? s.detalle.accion})` : ''),
    cuando: s.cuando,
    departamento: t.departamento as Slug,
    fuente: FUENTE,
    modo: 'real' as const,
  }))).sort((a, b) => Date.parse(b.cuando) - Date.parse(a.cuando));

  const aprobaciones: Aprobacion[] = trabajos
    .filter((t) => decidePersona(t, trabajos))
    .map((t) => ({
      id: t.id,
      tipo: t.estado === 'propuesto' ? 'Autorizar el encargo'
        : esperaCambios(t, trabajos) ? 'Pedir la corrección o cerrar'
          : situacion(t),
      resumen: t.nombre,
      solicitante: estado!.persona,
      departamento: t.departamento as Slug,
      estado: 'pendiente',
      creada: t.creado,
    }));

  const calculado = new Date().toISOString();
  const ind = (clave: string, etiqueta: string, valor: number, definicion: string, unidad?: string): Indicador =>
    ({ clave, etiqueta, valor, unidad, fuente: FUENTE, calculado, definicion });
  const contar = (lista: Tarea[]) => [
    ind('tareas_abiertas', 'Tareas abiertas', lista.filter(abierta).length, 'Pasos de los encargos que todavía esperan algo.'),
    ind('en_curso', 'Tomadas, sin respuesta', lista.filter((t) => t.estado === 'running').length, 'Tareas que un agente ya tiene y aún no se han entregado.'),
    ind('terminadas', 'Tareas cerradas', lista.filter((t) => t.estado === 'completed').length, 'Tareas entregadas con evidencia, y versiones ya sustituidas.'),
  ];
  const indicadores: Record<string, Indicador[]> = { global: [] };
  for (const d of DEPARTAMENTOS) indicadores[d.slug] = [];
  if (estado) {
    for (const d of DEPARTAMENTOS) indicadores[d.slug] = contar(tareas.filter((t) => t.departamento === d.slug));
    indicadores.global = [
      ...contar(tareas),
      ind('aprobaciones_pendientes', 'Esperan tu decisión', aprobaciones.length, 'Encargos por autorizar, por aceptar, bloqueados, por corregir o por entregar.'),
      ind('costo', 'Gasto en API', Number(estado.costoUsd), 'Lo gastado en llamadas a modelos. En modo manual es cero.', 'USD'),
    ];
    indicadores.lobby = indicadores.global;
  }

  return {
    contrato: CONTRATO_DATOS,
    modo: 'real',
    conexion: estado
      ? { conectado: true, detalle: `Datos reales de ${estado.organizacion}, guardados ${donde}.` }
      : { conectado: false, detalle: 'La oficina todavía no está creada.' },
    departamentos: DEPARTAMENTOS,
    agentes: [...agentes.values()],
    tareas, eventos, indicadores, aprobaciones,
    oportunidades: [],
  };
}
