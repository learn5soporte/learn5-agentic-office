/// <reference types="vite/client" />

/** Archivos de sistema de Postgres: gzip en base64. Los produce vite.config.ts. */
declare module 'virtual:archivos-de-postgres' {
  const base64: string;
  export default base64;
}
