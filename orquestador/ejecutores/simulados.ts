import type { Ejecutor } from '../contrato';

/* Dos agentes SIMULADOS. No llaman a ningún modelo ni a la red; su costo es
   ficticio y sirve para ejercitar el control de presupuesto. El revisor sí
   comprueba de verdad lo que le entrega el redactor. */

export const MODELO_SIMULADO = 'simulado';
export const COSTO_SIMULADO_USD = 0.002;

export interface Encargo { tema: string; puntos: string[]; maximoCaracteres: number }
export interface Borrador { texto: string }

export const redactorSimulado = (agente = 'claude-simulado'): Ejecutor => ({
  agente,
  modelos: [MODELO_SIMULADO],
  async ejecutar({ entrada }) {
    const { tema, puntos } = entrada as unknown as Encargo;
    const salida: Borrador = { texto: `${tema}. ${puntos.map((p) => `${p}.`).join(' ')}` };
    return { estado: 'completada', salida, costoUsd: COSTO_SIMULADO_USD };
  },
});

export const revisorSimulado = (agente = 'chatgpt-simulado'): Ejecutor => ({
  agente,
  modelos: [MODELO_SIMULADO],
  async ejecutar({ entrada, previa }) {
    const { puntos, maximoCaracteres } = entrada as unknown as Encargo;
    const texto = (previa as Borrador | null)?.texto ?? '';
    const hallazgos = puntos.filter((p) => !texto.includes(p)).map((p) => `Falta: ${p}`);
    if (texto.length > maximoCaracteres) hallazgos.push(`Supera ${maximoCaracteres} caracteres`);
    const aprobado = hallazgos.length === 0;
    return {
      estado: aprobado ? 'completada' : 'revision',
      salida: { aprobado, hallazgos },
      costoUsd: COSTO_SIMULADO_USD,
      motivo: aprobado ? undefined : hallazgos.join('; '),
    };
  },
});
