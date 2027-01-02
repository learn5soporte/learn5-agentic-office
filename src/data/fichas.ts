/* Lo que consta de cada especialidad, sacado solo de los encargos reales. Una
   especialidad sin encargos está configurada y nada más. «Trabajando» exige que
   su ejecutor lo haya avisado en la bandeja hace poco: la oficina no ve las
   sesiones de ChatGPT ni de Claude. */
import { ESPECIALIDADES } from '../domain/especialidades';
import { rolDeEncargo } from '../domain/roles';
import type { EstadoFicha, Evento, Ficha, Tarea } from '../domain/types';
import { nombreDe } from '../manual/necesidades';
import type { Estado, Trabajo } from '../manual/oficina';
import {
  codigo, constancia, decidePersona, entregablesDe, esBloqueo, leerEnlaces, respuestaPorAceptar, senalDe, situacion, turnoDe,
} from '../manual/trabajos';

/** Cuánto vale un aviso de que alguien empezó. Después ya no se da por hecho. */
export const HORAS_SENAL = 3;
const hora = (iso: string) => new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));

export const especialidadesDe = (t: Trabajo): string[] => {
  const { especialidades, instrucciones = '' } = t.pasos[0].entrada;
  const rol = rolDeEncargo(instrucciones, t.departamento);
  return especialidades ?? (rol ? [rol.id] : []);
};

/** Cómo está un encargo, para quien lo ejecuta. */
function estadoDe(t: Trabajo, todos: Trabajo[], ahora: Date): { estado: EstadoFicha; motivo: string } | null {
  const turno = turnoDe(t);
  if (t.estado === 'cancelado' || t.estado === 'fallido') return null;
  if (t.estado === 'bloqueado' || esBloqueo(respuestaPorAceptar(t))) return { estado: 'bloqueada', motivo: `Bloqueado en ${t.nombre}. Necesita tu respuesta.` };
  if (t.estado === 'propuesto') {
    return { estado: 'por_autorizar', motivo: t.enMandato ? `${t.nombre}: ${situacion(t).toLowerCase().replace(/enc-/g, 'ENC-')}.` : `${t.nombre} espera tu autorización.` };
  }
  if (decidePersona(t, todos)) return { estado: 'espera_decision', motivo: `${situacion(t)}: ${t.nombre}. Te toca a ti.` };
  if (!turno) return { estado: 'entregada', motivo: `Lo último que entregó fue ${t.nombre}.` };
  const aviso = senalDe(t, turno);
  const reciente = aviso && ahora.getTime() - Date.parse(aviso.cuando) < HORAS_SENAL * 3_600_000;
  const verbo = turno.accion === 'revisar' ? 'revisarlo' : 'hacerlo';
  const dicho = aviso ? ` ${turno.agente} avisó el ${hora(aviso.cuando)} de que empezaba.` : ` A ${turno.agente} le toca ${verbo} y no ha avisado de que empezara.`;
  if (turno.accion === 'revisar') return { estado: 'en_revision', motivo: `${t.nombre} está en revisión.${dicho}` };
  return reciente ? { estado: 'trabajando', motivo: `Trabaja en ${t.nombre}.${dicho}` } : { estado: 'encargada', motivo: `Tiene encargado ${t.nombre}.${dicho}` };
}

/* Si una especialidad tiene varios encargos, manda el que más atención pide. */
const ORDEN: EstadoFicha[] = ['bloqueada', 'espera_decision', 'trabajando', 'en_revision', 'encargada', 'por_autorizar', 'entregada', 'configurada'];

export function crearFichas(estado: Estado | null, tareas: Tarea[], eventos: Evento[], ahora = new Date()): Record<string, Ficha> {
  const todos = estado?.trabajos ?? [];
  return Object.fromEntries(ESPECIALIDADES.map((e): [string, Ficha] => {
    const suyos = todos.filter((t) => especialidadesDe(t).includes(e.id));
    const situados = suyos.flatMap((t) => { const s = estadoDe(t, todos, ahora); return s ? [{ t, ...s }] : []; })
      .sort((a, b) => ORDEN.indexOf(a.estado) - ORDEN.indexOf(b.estado));
    const manda = situados[0];
    const abierto = manda && manda.estado !== 'entregada' ? manda.t : undefined;
    const ids = new Set(suyos.map((t) => t.id));
    const historial = eventos.filter((v) => ids.has(v.id.slice(0, v.id.lastIndexOf(':'))));
    return [e.id, {
      id: e.id, ejecutor: abierto?.pasos[0].agente ?? nombreDe(e.ejecutor, estado?.persona ?? 'La persona'),
      asignado: abierto ? 'encargo' : 'configuracion', estado: manda?.estado ?? 'configurada',
      motivo: manda?.motivo ?? 'Está configurada. Nadie le ha encargado nada todavía.',
      desde: historial[0]?.cuando ?? null,
      tareas: tareas.filter((t) => suyos.some((x) => x.pasos.some((p) => p.tarea === t.id))),
      historial,
      resultados: suyos.filter((t) => t.pasos[0].salida).map((t) => ({
        encargo: codigo(t), titulo: t.nombre, texto: t.pasos[0].salida!.texto, version: t.pasos[0].version ?? 1,
        cuando: t.historial.filter((s) => ['cerrar', 'adoptar'].includes(s.accion) && (s.entidad === t.pasos[0].tarea || s.detalle.tarea === t.pasos[0].tarea)).at(-1)?.cuando ?? null,
      })),
      evidencias: suyos.filter((t) => t.estado === 'completado').flatMap((t) => entregablesDe(t).flatMap((x) => {
        const texto = constancia(t, x)?.evidencia;
        return texto ? [{
          encargo: codigo(t), texto: `${x.texto}: ${texto}`, enlaces: leerEnlaces(texto) ?? [],
          cuando: t.historial.filter((s) => s.accion === 'evidencia' && s.detalle.entregable === x.clave).at(-1)!.cuando,
        }] : [];
      })),
    }];
  }));
}
