import { crearFichas } from '../data/fichas';
import type {
  Adaptador,
} from '../data/adaptador';
import { CONTRATO_DATOS, nuevoId } from '../data/adaptador';
import type {
  Agente, Aprobacion, Evento, Indicador, Instantanea, Oportunidad, Tarea, EstadoTarea,
} from '../domain/types';
import { DEPARTAMENTOS } from '../domain/departamentos';

/* DATOS DE EJEMPLO PARA LAS PRUEBAS · la aplicación no los incluye.
   Deterministas y etiquetados.
   Fechas ancladas a una fecha fija: el conjunto no cambia entre sesiones ni
   entre dispositivos. Ninguna cifra de aquí es un resultado real de Learn5. */
export const HOY_DEMO = '2026-12-05';
const T = (dia: string, hora: string) => `${dia}T${hora}:00-05:00`;

/* El latido es lo único del conjunto que sigue al reloj: un agente «ejecutando»
   solo se pinta como tal si su latido está vigente (regla de TarjetaAgente), así
   que un latido congelado haría que la demostración se apagara sola con las
   horas. El contenido del conjunto no cambia; la regla tampoco. */
const latidoVigente = (minutos: number) => new Date(Date.now() - minutos * 60000).toISOString();

const agentes: Agente[] = [
  { id: 'ag-coord', nombre: 'Coordinador', rol: 'Consolida reportes y propone asignaciones', departamento: 'strategy', proveedor: 'demo', estado: 'working', ultimoLatido: latidoVigente(2), capacidades: ['resumen', 'asignación'] },
  { id: 'ag-inv', nombre: 'Investigación', rol: 'Busca y verifica cuentas objetivo', departamento: 'growth', proveedor: 'demo', estado: 'working', ultimoLatido: latidoVigente(4), capacidades: ['búsqueda', 'verificación'] },
  { id: 'ag-cal', nombre: 'Calificación', rol: 'Puntúa oportunidades contra el ICP', departamento: 'growth', proveedor: 'demo', estado: 'waiting_approval', ultimoLatido: latidoVigente(9), capacidades: ['scoring'] },
  { id: 'ag-cont', nombre: 'Contenido', rol: 'Redacta borradores editoriales', departamento: 'creative', proveedor: 'demo', estado: 'working', ultimoLatido: latidoVigente(3), capacidades: ['redacción'] },
  { id: 'ag-dis', nombre: 'Diseño', rol: 'Prepara piezas y plantillas', departamento: 'creative', proveedor: 'demo', estado: 'idle', ultimoLatido: T(HOY_DEMO, '08:55'), capacidades: ['piezas'] },
  { id: 'ag-pm', nombre: 'Gestión de proyectos', rol: 'Cronograma, entregables y bloqueos', departamento: 'operations', proveedor: 'demo', estado: 'working', ultimoLatido: latidoVigente(6), capacidades: ['seguimiento'] },
  { id: 'ag-qa', nombre: 'Control de calidad', rol: 'Revisa entregables contra criterio', departamento: 'operations', proveedor: 'demo', estado: 'idle', ultimoLatido: T(HOY_DEMO, '08:10'), capacidades: ['QA'] },
  { id: 'ag-di', nombre: 'Diseño instruccional', rol: 'Objetivos, storyboard y actividades', departamento: 'innovation', proveedor: 'demo', estado: 'working', ultimoLatido: latidoVigente(11), capacidades: ['curso'] },
  { id: 'ag-dev', nombre: 'Integración', rol: 'Conectores y automatizaciones', departamento: 'tech', proveedor: 'demo', estado: 'error', ultimoLatido: T(HOY_DEMO, '07:58'), capacidades: ['API'] },
  { id: 'ag-fin', nombre: 'Análisis financiero', rol: 'Alertas de cobro y margen; no ejecuta pagos', departamento: 'finance', proveedor: 'demo', estado: 'idle', ultimoLatido: T(HOY_DEMO, '08:42'), capacidades: ['análisis'] },
];

const tareas: Tarea[] = [
  { id: 'tk-01', departamento: 'growth', titulo: 'Calificar 12 cuentas de instituciones educativas', objetivo: 'Puntuar contra ICP y descartar duplicados por dominio', criterioAceptacion: 'Cada cuenta con fuente y fecha de verificación', estado: 'running', prioridad: 'alta', responsable: 'Gelkin', agenteId: 'ag-cal', vence: '2026-12-09', creada: T('2026-12-02', '10:00') },
  { id: 'tk-02', departamento: 'growth', titulo: 'Propuesta para centro de distribución', objetivo: 'Alcance cerrado y precio por componente', criterioAceptacion: 'Dos páginas, exclusiones explícitas', estado: 'review', prioridad: 'alta', responsable: 'Gelkin', vence: '2026-12-08', creada: T('2026-12-01', '16:20') },
  { id: 'tk-03', departamento: 'growth', titulo: 'Lista de precios para institución educativa', objetivo: 'Tabla por volumen de aulas', criterioAceptacion: 'Revisada por Finance Center', estado: 'queued', prioridad: 'media', responsable: 'Gelkin', vence: '2026-12-12', creada: T('2026-12-03', '09:05') },
  { id: 'tk-04', departamento: 'creative', titulo: 'Calendario editorial de diciembre', objetivo: '12 publicaciones con fecha, canal y objetivo', criterioAceptacion: 'Aprobado antes de producir piezas', estado: 'approved', prioridad: 'media', responsable: 'Equipo de contenidos', agenteId: 'ag-cont', vence: '2026-12-06', creada: T('2026-11-28', '11:30') },
  { id: 'tk-05', departamento: 'creative', titulo: 'Serie LinkedIn sobre el método', objetivo: 'Cuatro piezas, una por fase del recorrido', criterioAceptacion: 'Cada pieza enlaza capacidad y CTA', estado: 'running', prioridad: 'media', responsable: 'Equipo de contenidos', agenteId: 'ag-cont', vence: '2026-12-15', creada: T('2026-12-02', '14:00') },
  { id: 'tk-06', departamento: 'operations', titulo: 'Acta de entrega del piloto de inducción', objetivo: 'Cerrar con aceptación firmada', criterioAceptacion: 'Responsable, fecha y evidencia adjunta', estado: 'blocked', prioridad: 'alta', responsable: 'Operaciones', agenteId: 'ag-pm', vence: '2026-12-10', creada: T('2026-11-30', '08:45') },
  { id: 'tk-07', departamento: 'operations', titulo: 'Cronograma de implementación por aulas', objetivo: 'Cuatro aulas, cuatro semanas', criterioAceptacion: 'Sin solapamiento de responsables', estado: 'running', prioridad: 'media', responsable: 'Operaciones', agenteId: 'ag-pm', vence: '2026-12-18', creada: T('2026-12-01', '09:15') },
  { id: 'tk-08', departamento: 'innovation', titulo: 'Módulo 3 de Learn5 Academy', objetivo: 'Storyboard pantalla por pantalla', criterioAceptacion: 'Objetivos medibles aprobados antes del contenido', estado: 'running', prioridad: 'media', responsable: 'Diseño instruccional', agenteId: 'ag-di', vence: '2026-12-16', creada: T('2026-11-29', '15:40') },
  { id: 'tk-09', departamento: 'innovation', titulo: 'Experimento: evaluación antes del contenido', objetivo: 'Medir reprocesos frente al orden habitual', criterioAceptacion: 'Resultado documentado, se adopte o no', estado: 'queued', prioridad: 'baja', responsable: 'Producto', vence: '2027-01-15', creada: T('2026-12-04', '10:10') },
  { id: 'tk-10', departamento: 'tech', titulo: 'Auditar automatizaciones existentes', objetivo: 'Inventario con credenciales, costo y responsable', criterioAceptacion: 'Ninguna credencial en el inventario', estado: 'review', prioridad: 'alta', responsable: 'Tecnología', agenteId: 'ag-dev', vence: '2026-12-09', creada: T('2026-12-02', '12:00') },
  { id: 'tk-11', departamento: 'tech', titulo: 'Reintentos del conector de correo', objetivo: 'Backoff e idempotencia por envío', criterioAceptacion: 'Sin envíos duplicados en la prueba', estado: 'failed', prioridad: 'alta', responsable: 'Tecnología', agenteId: 'ag-dev', vence: '2026-12-05', creada: T('2026-12-03', '17:25') },
  { id: 'tk-12', departamento: 'finance', titulo: 'Cobro de curso en plataforma externa', objetivo: 'Conciliar pagos del mes', criterioAceptacion: 'Cada cifra con documento de origen', estado: 'queued', prioridad: 'media', responsable: 'Administración', agenteId: 'ag-fin', vence: '2026-12-11', creada: T('2026-12-04', '08:30') },
  { id: 'tk-13', departamento: 'finance', titulo: 'Costo real del piloto por aula', objetivo: 'Horas y gastos contra lo presupuestado', criterioAceptacion: 'Separar proyección de cifra real', estado: 'running', prioridad: 'media', responsable: 'Administración', vence: '2026-12-19', creada: T('2026-12-01', '11:50') },
  { id: 'tk-14', departamento: 'strategy', titulo: 'Prioridades del primer trimestre', objetivo: 'Tres objetivos con indicador y responsable', criterioAceptacion: 'Aprobadas por dirección', estado: 'review', prioridad: 'alta', responsable: 'Gelkin', agenteId: 'ag-coord', vence: '2026-12-12', creada: T('2026-12-02', '07:40') },
  { id: 'tk-15', departamento: 'strategy', titulo: 'Registro de decisiones de noviembre', objetivo: 'Qué se decidió, por qué y quién', criterioAceptacion: 'Una línea por decisión, con fecha', estado: 'completed', prioridad: 'baja', responsable: 'Gelkin', vence: '2026-12-01', creada: T('2026-11-25', '09:00'), evidencia: 'acta-nov.md' },
];

const eventos: Evento[] = [
  { id: 'ev-1', actor: 'Agente de calificación', entidad: 'oportunidad', accion: 'Calificó 4 cuentas y pidió aprobación de contacto', cuando: T(HOY_DEMO, '09:41'), departamento: 'growth', fuente: 'demo', modo: 'demo' },
  { id: 'ev-2', actor: 'Agente de contenido', entidad: 'borrador', accion: 'Dejó 2 borradores en revisión', cuando: T(HOY_DEMO, '09:18'), departamento: 'creative', fuente: 'demo', modo: 'demo' },
  { id: 'ev-3', actor: 'Gestión de proyectos', entidad: 'entregable', accion: 'Marcó bloqueo: falta aceptación del cliente', cuando: T(HOY_DEMO, '08:52'), departamento: 'operations', fuente: 'demo', modo: 'demo' },
  { id: 'ev-4', actor: 'Integración', entidad: 'ejecución', accion: 'Falló el reintento del conector de correo', cuando: T(HOY_DEMO, '07:58'), departamento: 'tech', fuente: 'demo', modo: 'demo' },
  { id: 'ev-5', actor: 'Diseño instruccional', entidad: 'curso', accion: 'Avanzó el módulo 3 al 60 % del storyboard', cuando: T('2026-12-04', '18:20'), departamento: 'innovation', fuente: 'demo', modo: 'demo' },
  { id: 'ev-6', actor: 'Gelkin', entidad: 'decisión', accion: 'Aprobó el calendario editorial de diciembre', cuando: T('2026-12-04', '16:05'), departamento: 'creative', fuente: 'demo', modo: 'demo' },
  { id: 'ev-7', actor: 'Análisis financiero', entidad: 'alerta', accion: 'Señaló una cuenta por cobrar a 30 días', cuando: T('2026-12-04', '09:30'), departamento: 'finance', fuente: 'demo', modo: 'demo' },
];

const aprobaciones: Aprobacion[] = [
  { id: 'ap-1', tipo: 'Contacto externo', resumen: 'Escribir a 4 cuentas calificadas del sector educativo', solicitante: 'Agente de calificación', departamento: 'growth', estado: 'pendiente', creada: T(HOY_DEMO, '09:12') },
  { id: 'ap-2', tipo: 'Publicación', resumen: 'Publicar la pieza 1 de la serie del método en LinkedIn', solicitante: 'Agente de contenido', departamento: 'creative', estado: 'pendiente', creada: T(HOY_DEMO, '08:40') },
  { id: 'ap-3', tipo: 'Prioridades', resumen: 'Fijar los tres objetivos del primer trimestre', solicitante: 'Coordinador', departamento: 'strategy', estado: 'pendiente', creada: T('2026-12-04', '17:10') },
];

const oportunidades: Oportunidad[] = [
  { id: 'op-1', cuenta: 'Institución educativa · piloto de aula', segmento: 'Instituciones educativas', capacidad: 'Formación y desarrollo', etapa: 'propuesta', valor: null, moneda: 'USD', fuente: 'demo', verificado: '2026-12-02', responsable: 'Gelkin' },
  { id: 'op-2', cuenta: 'Centro de distribución · inducción por turnos', segmento: 'Empresas y corporaciones', capacidad: 'Consultoría y transformación', etapa: 'negociacion', valor: null, moneda: 'USD', fuente: 'demo', verificado: '2026-12-01', responsable: 'Gelkin' },
  { id: 'op-3', cuenta: 'Universidad · ruta de IA para docentes', segmento: 'Instituciones educativas', capacidad: 'Formación y desarrollo', etapa: 'reunion', valor: null, moneda: 'USD', fuente: 'demo', verificado: '2026-11-28', responsable: 'Gelkin' },
  { id: 'op-4', cuenta: 'Entidad pública · alfabetización en IA', segmento: 'Gobiernos y entidades públicas', capacidad: 'Formación y desarrollo', etapa: 'calificado', valor: null, moneda: 'USD', fuente: 'demo', verificado: '2026-12-03', responsable: 'Gelkin' },
  { id: 'op-5', cuenta: 'Pyme de servicios · contenidos internos', segmento: 'Pymes y startups', capacidad: 'Contenidos y experiencias', etapa: 'contactado', valor: null, moneda: 'USD', fuente: 'demo', verificado: '2026-12-04', responsable: 'Gelkin' },
];

function ind(clave: string, etiqueta: string, valor: number | string, definicion: string, unidad?: string): Indicador {
  return { clave, etiqueta, valor, unidad, fuente: 'Conjunto de demostración', calculado: T(HOY_DEMO, '09:45'), definicion };
}

function indicadores(tareasAhora: Tarea[]): Record<string, Indicador[]> {
  const abiertas = (s?: string) =>
    tareasAhora.filter((t) => (!s || t.departamento === s) && !['approved', 'completed', 'cancelled'].includes(t.estado)).length;
  const base: Record<string, Indicador[]> = {
    global: [
      ind('tareas_abiertas', 'Tareas abiertas', abiertas(), 'Tareas que no están aprobadas, completadas ni canceladas.'),
      ind('aprobaciones_pendientes', 'Aprobaciones pendientes', aprobaciones.filter((a) => a.estado === 'pendiente').length, 'Solicitudes que esperan decisión humana.'),
      ind('agentes_activos', 'Agentes en ejecución', agentes.filter((a) => a.estado === 'working').length, 'Agentes con ejecución en curso y latido vigente.'),
      ind('bloqueos', 'Bloqueos', tareasAhora.filter((t) => t.estado === 'blocked').length, 'Tareas detenidas a la espera de un tercero.'),
    ],
    strategy: [
      ind('objetivos_cumplidos', 'Objetivos cumplidos', '1 de 3', 'Objetivos del trimestre con criterio verificado.'),
      ind('decisiones_pendientes', 'Decisiones pendientes', 2, 'Decisiones registradas sin resolver.'),
      ind('antiguedad_bloqueos', 'Bloqueo más antiguo', 5, 'Días del bloqueo más viejo sin resolver.', 'días'),
    ],
    growth: [
      ind('oportunidades_calificadas', 'Oportunidades calificadas', oportunidades.filter((o) => o.etapa !== 'identificado').length, 'Oportunidades que pasaron el filtro de ICP.'),
      ind('reuniones', 'Reuniones agendadas', 1, 'Reuniones confirmadas en el período.'),
      ind('valor_pipeline', 'Valor de pipeline', 'Sin datos', 'Requiere montos confirmados por contrato; el conjunto de demostración no los inventa.'),
      ind('ventas_confirmadas', 'Ventas confirmadas', 0, 'Oportunidades en etapa ganado.'),
    ],
    creative: [
      ind('publicaciones_verificadas', 'Publicaciones verificadas', 3, 'Publicaciones con enlace comprobado.'),
      ind('leads_atribuibles', 'Leads atribuibles', 2, 'Leads con origen en una campaña identificada.'),
      ind('trafico', 'Tráfico', 'Sin datos', 'Requiere analítica conectada.'),
      ind('conversiones', 'Conversiones', 'Sin datos', 'Requiere analítica conectada.'),
    ],
    operations: [
      ind('cumplimiento', 'Entregas en fecha', '4 de 5', 'Entregables aceptados dentro del plazo acordado.'),
      ind('bloqueos', 'Bloqueos', 1, 'Entregables detenidos.'),
      ind('entregables_aceptados', 'Entregables aceptados', 4, 'Con aceptación registrada del cliente.'),
    ],
    innovation: [
      ind('productos_validados', 'Productos validados', 1, 'Con prueba documentada frente a criterio.'),
      ind('tiempo_desarrollo', 'Tiempo de desarrollo', 18, 'Días promedio de idea a prototipo revisable.', 'días'),
      ind('adopcion', 'Adopción', 'Sin datos', 'Requiere datos de uso de Learn5 Academy.'),
    ],
    finance: [
      ind('ingresos_confirmados', 'Ingresos confirmados', 'Sin datos', 'Solo con datos contables autorizados.'),
      ind('margen', 'Margen', 'Sin datos', 'Solo con costos reales cargados.'),
      ind('liquidez', 'Liquidez', 'Sin datos', 'Solo con datos bancarios autorizados.'),
    ],
    tech: [
      ind('exito_ejecuciones', 'Éxito de ejecuciones', '6 de 8', 'Ejecuciones terminadas sin error.'),
      ind('latencia', 'Latencia media', 4.2, 'Tiempo medio por ejecución.', 's'),
      ind('errores', 'Errores', 2, 'Ejecuciones fallidas en el período.'),
      ind('costo', 'Costo técnico', 'Sin datos', 'Requiere facturación de proveedores conectada.'),
    ],
    lobby: [],
  };
  base.lobby = base.global;
  return base;
}

export function crearAdaptadorDemo(): Adaptador {
  let tareasEstado: Tarea[] = tareas.map((t) => ({ ...t }));
  let aprobEstado: Aprobacion[] = aprobaciones.map((a) => ({ ...a }));
  let eventosEstado: Evento[] = eventos.map((e) => ({ ...e }));
  let n = 0;
  const yaCreadas = new Map<string, Tarea>();

  return {
    modo: 'demo',
    escribible: true,
    async cargar(): Promise<Instantanea> {
      return {
        contrato: CONTRATO_DATOS,
        modo: 'demo',
        conexion: { conectado: true, detalle: 'Conjunto de demostración local · sin sistemas externos' },
        departamentos: DEPARTAMENTOS,
        agentes,
        tareas: tareasEstado,
        eventos: eventosEstado,
        fichas: crearFichas(null, [], []), mandatos: [],
        indicadores: indicadores(tareasEstado),
        aprobaciones: aprobEstado,
        oportunidades,
      };
    },
    async crearTarea(t, idemKey) {
      if (idemKey) {
        const ya = yaCreadas.get(idemKey);
        if (ya) return ya;
      }
      n += 1;
      const nueva: Tarea = { ...t, id: nuevoId('tarea'), estado: 'queued', creada: T(HOY_DEMO, '10:00') };
      if (idemKey) yaCreadas.set(idemKey, nueva);
      tareasEstado = [nueva, ...tareasEstado];
      eventosEstado = [{
        id: nuevoId('evento'), actor: t.responsable || 'CEO', entidad: 'tarea',
        accion: `Creó la tarea «${t.titulo}»`, cuando: T(HOY_DEMO, '10:00'),
        departamento: t.departamento, fuente: 'demo', modo: 'demo',
      }, ...eventosEstado];
      return nueva;
    },
    async moverTarea(id: string, estado: EstadoTarea) {
      tareasEstado = tareasEstado.map((t) => (t.id === id ? { ...t, estado } : t));
    },
    async resolverAprobacion(id, decision) {
      aprobEstado = aprobEstado.map((a) => (a.id === id ? { ...a, estado: decision } : a));
    },
  };
}
