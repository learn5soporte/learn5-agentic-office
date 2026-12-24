import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

/* Los archivos de sistema de PGlite vienen en un `.data` que no todos los
   alojamientos sirven. Se incluyen comprimidos, como un módulo más. */
const archivosDePostgres = {
  name: 'archivos-de-postgres',
  resolveId: (id: string) => (id === 'virtual:archivos-de-postgres' ? `\0${id}` : undefined),
  load(id: string) {
    if (id !== '\0virtual:archivos-de-postgres') return undefined;
    const datos = readFileSync(new URL('./node_modules/@electric-sql/pglite/dist/pglite.data', import.meta.url));
    return `export default ${JSON.stringify(gzipSync(datos).toString('base64'))}`;
  },
};

export default defineConfig({
  plugins: [react(), archivosDePostgres],
  base: './',
  build: { outDir: 'dist', assetsDir: 'assets', sourcemap: false },
  test: {
    environment: 'jsdom',
    globals: true,
    // El orquestador necesita Postgres y tiene su propia orden.
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/test/setup.ts'],
  },
} as any);
