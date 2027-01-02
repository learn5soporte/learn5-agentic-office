/** Con quién se trabaja. Otra organización puede poner los suyos. */
export const AGENTES = [
  { nombre: 'ChatGPT', url: 'https://chatgpt.com/' },
  { nombre: 'Claude', url: 'https://claude.ai/new' },
];

/** Cómo se pone en marcha cada uno. La oficina no despierta a ninguno: escribe
    el encargo en la bandeja, y alguien tiene que abrir la sesión. */
export const EJECUTORES: Record<string, { conectado: false; activacion: string }> = {
  ChatGPT: { conectado: false, activacion: 'Lee la bandeja cuando abres un chat con él, o en la tarea programada que tú le configuraste en ChatGPT. La oficina no puede iniciarlo.' },
  Claude: { conectado: false, activacion: 'Lee la bandeja cuando le escribes en este proyecto. No tiene ninguna tarea programada, y la oficina no puede iniciarlo.' },
  humano: { conectado: false, activacion: 'Lo haces tú, y pegas el resultado en la oficina.' },
};
