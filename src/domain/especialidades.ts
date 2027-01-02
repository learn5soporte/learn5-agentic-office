/* La ficha de cada especialidad: qué hace, quién la ejecuta de partida y de
   quién depende. Es configuración, no actividad: que una especialidad exista no
   quiere decir que haya una sesión de IA conectada ni trabajando en ella. Lo que
   de verdad pasa se calcula aparte, en `data/fichas.ts`, con los encargos. */
import { EQUIPOS } from './equipos';
import { ROLES, type RolOperativo } from './roles';

/** «humano» es la persona que lleva la oficina. */
export type Ejecutor = 'ChatGPT' | 'Claude' | 'humano';

export interface Especialidad {
  id: string;
  departamento: RolOperativo['departamento'];
  equipo: string;
  nombre: string;
  funcion: string;
  capacidades: string[];
  instrucciones: string[];
  entregables: string[];
  /** Quién la hace si el encargo no dice otra cosa. */
  ejecutor: Ejecutor;
  revisor: Ejecutor;
  /** Otras especialidades cuyo resultado suele necesitar antes. */
  depende: string[];
  /** Palabras de una necesidad que la señalan. Solo sirven para sugerir. */
  pistas: string[];
}

type Datos = Omit<Especialidad, 'id' | 'departamento' | 'equipo' | 'nombre' | 'entregables' | 'revisor'> & { revisor?: Ejecutor };

const DATOS: Record<string, Datos> = {
  'strategy-planning': {
    funcion: 'Convierte una meta de la empresa en objetivos, prioridades y un plan que se puede seguir.',
    capacidades: ['Objetivos medibles', 'Priorización por impacto y esfuerzo', 'Plan por etapas'],
    instrucciones: ['Parte de la meta y del plazo que dio la dirección.', 'Da a cada objetivo una medida y una fecha.', 'Deja por escrito lo que se decide no hacer.'],
    ejecutor: 'ChatGPT', depende: ['strategy-research'], pistas: ['estrategia', 'plan anual', 'plan de negocio', 'objetivos', 'prioridades', 'hoja de ruta', 'metas'],
  },
  'strategy-research': {
    funcion: 'Estudia el mercado y la empresa para que las decisiones se apoyen en hechos.',
    capacidades: ['Oportunidades y riesgos', 'Competencia', 'Separar hechos de hipótesis'],
    instrucciones: ['Cita la fuente de cada dato.', 'Marca como hipótesis lo que no esté comprobado.', 'Termina con las decisiones que el análisis permite tomar.'],
    ejecutor: 'Claude', depende: [], pistas: ['mercado', 'competencia', 'competidores', 'riesgos', 'oportunidades de negocio', 'análisis estratégico', 'diagnóstico'],
  },
  'strategy-coordination': {
    funcion: 'Ordena proyectos de varias áreas para que nadie espere a nadie sin saberlo.',
    capacidades: ['Dependencias', 'Responsables y fechas', 'Registro de decisiones'],
    instrucciones: ['Parte de los encargos reales de la oficina.', 'Señala qué bloquea a qué.', 'Propón el siguiente paso de cada frente.'],
    ejecutor: 'ChatGPT', depende: [], pistas: ['coordinar', 'coordinación', 'varias áreas', 'transversal'],
  },
  'growth-research': {
    funcion: 'Encuentra y califica organizaciones que pueden necesitar lo que ofrece la empresa.',
    capacidades: ['Perfil de cliente', 'Señales de compra', 'Fuentes verificables'],
    instrucciones: ['Da la fuente pública de cada cuenta.', 'Explica por qué encaja.', 'No contactes a nadie ni copies datos personales a la bandeja.'],
    ejecutor: 'Claude', depende: [], pistas: ['prospectos', 'leads', 'clientes potenciales', 'clientes nuevos', 'nuevos clientes', 'oportunidades comerciales', 'licitación', 'convocatoria'],
  },
  'growth-proposals': {
    funcion: 'Escribe la propuesta que un cliente puede leer, comparar y aceptar.',
    capacidades: ['Alcance y supuestos', 'Solución a medida', 'Resumen para quien decide'],
    instrucciones: ['Empieza por el problema del cliente, con sus palabras.', 'Separa lo incluido de lo que no.', 'Deja el precio como pendiente si Finance Center no lo ha validado.'],
    ejecutor: 'ChatGPT', depende: ['growth-research'], pistas: ['propuesta', 'cotización', 'oferta comercial', 'vender', 'ventas', 'cliente'],
  },
  'growth-followup': {
    funcion: 'Prepara el siguiente contacto con cada oportunidad abierta.',
    capacidades: ['Historial de la cuenta', 'Mensajes listos para aprobar', 'Próximo paso y fecha'],
    instrucciones: ['Lee antes lo último que se habló.', 'Propón un solo paso por mensaje.', 'Entrega borradores: los envía la persona.'],
    ejecutor: 'ChatGPT', depende: ['growth-proposals'], pistas: ['seguimiento', 'retomar contacto', 'recordatorio', 'reactivar', 'correo comercial'],
  },
  'creative-brand': {
    funcion: 'Cuida que todo lo que sale de la empresa se reconozca como suyo.',
    capacidades: ['Concepto visual', 'Uso de logo, color y tipografía', 'Revisión de coherencia'],
    instrucciones: ['Usa la identidad oficial; no la rediseñes sin que se pida.', 'Da ejemplos de lo que sí y lo que no.', 'Comprueba el contraste.'],
    ejecutor: 'Claude', depende: [], pistas: ['marca', 'branding', 'identidad', 'logo', 'dirección de arte', 'manual de marca'],
  },
  'creative-design': {
    funcion: 'Produce las piezas gráficas en el formato de cada canal.',
    capacidades: ['Piezas para redes', 'Presentaciones y documentos', 'Archivos listos para usar'],
    instrucciones: ['Parte de la dirección de arte y del texto aprobado.', 'Entrega el archivo, no su descripción.', 'Di qué recursos son propios y cuáles tienen licencia.'],
    ejecutor: 'Claude', depende: ['creative-brand', 'creative-copy'], pistas: ['diseño gráfico', 'gráfica', 'imagen', 'imágenes', 'banner', 'flyer', 'afiche', 'infografía', 'presentación', 'pieza'],
  },
  'creative-copy': {
    funcion: 'Escribe los textos que explican y venden, con la voz de la empresa.',
    capacidades: ['Textos por canal', 'Titulares y llamadas a la acción', 'Artículos y correos'],
    instrucciones: ['Una idea por pieza.', 'No prometas resultados que no estén demostrados.', 'Entrega el texto final y una variante.'],
    ejecutor: 'ChatGPT', depende: [], pistas: ['texto', 'copy', 'artículo', 'blog', 'newsletter', 'boletín', 'guion publicitario', 'página web', 'landing', 'campaña', 'contenido para redes'],
  },
  'creative-social': {
    funcion: 'Organiza qué se publica, dónde y cuándo.',
    capacidades: ['Calendario por canal', 'Adaptación de formatos', 'Lista para publicar'],
    instrucciones: ['Une cada texto con su imagen.', 'Indica el orden si son varias piezas.', 'No publiques: la persona publica y anota el enlace.'],
    ejecutor: 'ChatGPT', depende: ['creative-copy', 'creative-design'], pistas: ['redes', 'redes sociales', 'instagram', 'linkedin', 'facebook', 'tiktok', 'post', 'posts', 'publicación', 'publicaciones', 'calendario editorial', 'campaña'],
  },
  'creative-analytics': {
    funcion: 'Mide qué funcionó y propone la siguiente prueba.',
    capacidades: ['Lectura de métricas', 'Comparación entre periodos', 'Experimentos'],
    instrucciones: ['Usa solo métricas que puedas enseñar.', 'Di el periodo y la fuente.', 'Si no hay datos, dilo; no los estimes.'],
    ejecutor: 'Claude', depende: [], pistas: ['métricas', 'analítica', 'rendimiento', 'alcance', 'conversiones', 'tráfico'],
  },
  'operations-project': {
    funcion: 'Lleva cada proyecto de cliente desde el alcance hasta la entrega aceptada.',
    capacidades: ['Plan de entregas', 'Incidencias', 'Comunicación con el cliente, en borrador'],
    instrucciones: ['Fija el alcance antes que las fechas.', 'Registra cada cambio de alcance.', 'Avisa de un retraso en cuanto se vea venir.'],
    ejecutor: 'ChatGPT', depende: [], pistas: ['proyecto', 'cronograma', 'entregas', 'project management', 'gestión de clientes'],
  },
  'operations-instruction': {
    funcion: 'Decide qué tiene que saber hacer quien aprende y en qué orden lo consigue.',
    capacidades: ['Ficha curricular', 'Mapa de aprendizaje', 'Actividades y evaluación alineadas'],
    instrucciones: ['Escribe resultados de aprendizaje que se puedan observar.', 'Une cada resultado con una actividad y una pregunta.', 'Ajusta los tiempos a la duración pedida.'],
    ejecutor: 'ChatGPT', depende: [], pistas: ['curso', 'cursos', 'capacitación', 'formación', 'taller', 'módulo', 'microaprendizaje', 'diseño instruccional', 'currículo', 'diplomado', 'e-learning', 'elearning'],
  },
  'operations-content': {
    funcion: 'Escribe el contenido que lee, ve y practica quien aprende.',
    capacidades: ['Guion completo', 'Ejemplos y casos', 'Preguntas con retroalimentación'],
    instrucciones: ['Sigue el mapa instruccional.', 'Escribe los ejemplos para ese público.', 'Señala toda fuente por verificar.'],
    ejecutor: 'ChatGPT', depende: ['operations-instruction'], pistas: ['curso', 'cursos', 'capacitación', 'taller', 'módulo', 'microaprendizaje', 'guion didáctico', 'contenido educativo', 'e-learning', 'elearning'],
  },
  'operations-visual': {
    funcion: 'Diseña las pantallas y recursos para que el contenido se entienda de un vistazo.',
    capacidades: ['Storyboard anotado', 'Recursos gráficos', 'Texto alternativo y contraste'],
    instrucciones: ['Parte del guion aprobado.', 'Anota cada pantalla: qué se ve, qué se lee y qué se hace.', 'Distingue el boceto del arte final.'],
    ejecutor: 'Claude', depende: ['operations-content'], pistas: ['curso', 'cursos', 'capacitación', 'módulo', 'microaprendizaje', 'storyboard', 'diseño visual educativo', 'e-learning', 'elearning'],
  },
  'operations-qa': {
    funcion: 'Comprueba que se aprende lo prometido y que cualquiera puede usarlo.',
    capacidades: ['Alineación de objetivos y evaluación', 'Exactitud y fuentes', 'Accesibilidad'],
    instrucciones: ['Revisa la versión exacta que se entregó.', 'Da cada cambio con su motivo y su lugar.', 'No revises lo que tú mismo hiciste.'],
    ejecutor: 'Claude', depende: ['operations-instruction', 'operations-content'], pistas: ['curso', 'cursos', 'capacitación', 'módulo', 'microaprendizaje', 'calidad pedagógica', 'accesibilidad', 'evaluación', 'e-learning', 'elearning'],
  },
  'operations-media': {
    funcion: 'Produce audio, video y animación con guion técnico.',
    capacidades: ['Guion técnico', 'Grabación y edición', 'Subtítulos'],
    instrucciones: ['Usa recursos propios o con licencia, y guarda la licencia.', 'Entrega el archivo y sus subtítulos.', 'Las voces e imágenes de personas necesitan su permiso.'],
    ejecutor: 'humano', depende: ['operations-content', 'operations-visual'], pistas: ['video', 'vídeo', 'audio', 'podcast', 'animación', 'multimedia', 'grabación'],
  },
  'operations-lms': {
    funcion: 'Deja el curso listo para montarse en Moodle u otra plataforma.',
    capacidades: ['Preguntas en GIFT', 'Contenido en HTML o SCORM', 'Guía de montaje'],
    instrucciones: ['Prepara los archivos; no los subas a la plataforma.', 'Di si se probaron y dónde.', 'Explica el montaje para quien no hizo el curso.'],
    ejecutor: 'ChatGPT', depende: ['operations-content', 'operations-visual', 'operations-qa'], pistas: ['curso', 'cursos', 'capacitación', 'moodle', 'lms', 'scorm', 'plataforma educativa', 'aula virtual', 'e-learning', 'elearning'],
  },
  'innovation-product': {
    funcion: 'Da forma a un producto nuevo y a cómo se sabrá si vale la pena.',
    capacidades: ['Problema y público', 'Alcance mínimo', 'Prueba de validación'],
    instrucciones: ['Describe el problema antes que la solución.', 'Define la señal que haría abandonar la idea.', 'Propón la prueba más barata.'],
    ejecutor: 'ChatGPT', depende: ['innovation-research'], pistas: ['producto nuevo', 'nuevo producto', 'prototipo', 'diseño de producto', 'lanzar un producto'],
  },
  'innovation-research': {
    funcion: 'Busca qué existe, qué funciona y qué se puede aprovechar.',
    capacidades: ['Comparación de opciones', 'Tendencias con fuente', 'Recomendación'],
    instrucciones: ['Compara con los mismos criterios.', 'Cita fuentes recientes.', 'Cierra con una recomendación y sus límites.'],
    ejecutor: 'Claude', depende: [], pistas: ['investigar', 'investigación', 'innovación', 'tendencias', 'comparar', 'herramientas'],
  },
  'innovation-academy': {
    funcion: 'Decide qué se ofrece en la academia y cómo se encadenan los programas.',
    capacidades: ['Catálogo', 'Itinerarios', 'Encaje con el público'],
    instrucciones: ['Parte de lo que ya existe en el catálogo.', 'Explica a quién sirve cada programa.', 'No cambies precios ni la plataforma.'],
    ejecutor: 'ChatGPT', depende: ['innovation-research'], pistas: ['academy', 'academia', 'oferta formativa', 'catálogo de cursos', 'itinerario', 'programa formativo'],
  },
  'finance-costs': {
    funcion: 'Calcula cuánto cuesta y cuánto deja cada proyecto.',
    capacidades: ['Costeo', 'Escenarios de margen', 'Supuestos explícitos'],
    instrucciones: ['Usa los datos disponibles y nombra los que faltan.', 'Da un escenario prudente.', 'No fijes el precio final: lo decide la persona.'],
    ejecutor: 'Claude', depende: [], pistas: ['costo', 'costos', 'precio', 'precios', 'margen', 'presupuesto', 'rentabilidad', 'cotización', 'tarifa'],
  },
  'finance-admin': {
    funcion: 'Lleva el control de cobros, pagos y documentos.',
    capacidades: ['Cuentas por cobrar', 'Vencimientos', 'Archivo de comprobantes'],
    instrucciones: ['Los pagos los ejecuta siempre la persona.', 'Guarda los documentos en su carpeta, no en la bandeja.', 'Avisa de lo que vence pronto.'],
    ejecutor: 'humano', depende: [], pistas: ['factura', 'facturas', 'cobro', 'cobrar', 'pago', 'pagos', 'contabilidad', 'impuestos', 'administración', 'contrato'],
  },
  'tech-engineering': {
    funcion: 'Construye y corrige el software de la empresa.',
    capacidades: ['Desarrollo con pruebas', 'Corrección de fallos', 'Cambios en ramas revisables'],
    instrucciones: ['Trabaja en una rama aparte.', 'Entrega el commit y las pruebas.', 'No fusiones ni despliegues.'],
    ejecutor: 'Claude', depende: [], pistas: ['software', 'aplicación', 'app', 'código', 'desarrollar', 'programar', 'error en la web', 'sitio web', 'página web', 'landing', 'formulario'],
  },
  'tech-integrations': {
    funcion: 'Conecta herramientas para no copiar datos a mano.',
    capacidades: ['Diseño de integración', 'Permisos mínimos', 'Prueba sin costo'],
    instrucciones: ['Di el costo antes de proponer un servicio.', 'Pide el permiso mínimo.', 'No actives automatizaciones: entrégalas listas para aprobar.'],
    ejecutor: 'Claude', depende: [], pistas: ['integración', 'integrar', 'automatizar', 'automatización', 'conectar', 'make', 'api', 'sincronizar'],
  },
  'tech-quality': {
    funcion: 'Revisa lo que otro construyó, buscando fallos y riesgos.',
    capacidades: ['Revisión independiente', 'Pruebas reproducibles', 'Riesgos de seguridad'],
    instrucciones: ['Revisa la versión exacta.', 'Explica cómo reproducir cada hallazgo.', 'No pruebes contra producción.'],
    ejecutor: 'ChatGPT', depende: ['tech-engineering', 'tech-integrations'], pistas: ['seguridad', 'auditoría técnica', 'pruebas de software', 'revisión técnica', 'vulnerabilidad'],
  },
};

const otro = (e: Ejecutor): Ejecutor => (e === 'Claude' ? 'ChatGPT' : 'Claude');

export const ESPECIALIDADES: Especialidad[] = ROLES.map((r) => {
  const d = DATOS[r.id];
  return {
    id: r.id, departamento: r.departamento, nombre: r.nombre, entregables: [r.entregable],
    equipo: EQUIPOS.find((e) => e.roles.includes(r.id))!.id, revisor: otro(d.ejecutor), ...d,
  };
});
export const especialidad = (id: string | null | undefined) => ESPECIALIDADES.find((e) => e.id === id);
