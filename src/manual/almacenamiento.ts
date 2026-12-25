/* Dónde se guarda la copia de la oficina entre visitas. */

export class Conflicto extends Error {
  constructor() {
    super('La oficina cambió en otra pestaña o dispositivo. Ya tienes lo último: repite el paso.');
  }
}

export interface Imagen {
  id: string;
  nombre: string;
  /** Para qué es: LinkedIn, Instagram… */
  uso?: string;
  /** Si es parte de una composición, cuándo se publica. En la lista, las piezas
      van de izquierda a derecha, que no tiene por qué ser el mismo orden. */
  turno?: number;
  /** Texto con el que se publica, si lleva uno propio. */
  pie?: string;
}
/** Las imágenes de cada trabajo, por el id del trabajo. */
export type Imagenes = Record<string, Imagen[]>;

export interface Almacenamiento {
  donde: string;
  /** Nulo si nunca se guardó nada. Si no se puede saber, falla. */
  leer(): Promise<string | null>;
  /** Falla con `Conflicto` si otro guardó desde la última lectura. */
  guardar(copia: string): Promise<void>;
  /** ¿Guardó otro desde la última lectura? */
  cambio(): Promise<boolean>;
  /** Página de Notion de la bandeja compartida, si se eligió una. */
  bandeja(): Promise<string | null>;
  fijarBandeja(pagina: string | null): Promise<void>;
  /** Qué imágenes tiene cada trabajo. Va aparte de la copia, para que un agente
      pueda dejar una sin tocar lo demás. */
  imagenes(): Promise<Imagenes>;
  fijarImagenes(todas: Imagenes): Promise<void>;
}

const CLAVE = 'oficina-manual';
const CLAVE_BANDEJA = 'oficina-bandeja';
const CLAVE_IMAGENES = 'oficina-imagenes';

export function enNavegador(): Almacenamiento {
  let ultima: string | null = null;
  return {
    donde: 'solo en este navegador',
    async leer() { return (ultima = localStorage.getItem(CLAVE)); },
    async guardar(copia) {
      if (localStorage.getItem(CLAVE) !== ultima) throw new Conflicto();
      localStorage.setItem(CLAVE, copia);
      ultima = copia;
    },
    async cambio() { return localStorage.getItem(CLAVE) !== ultima; },
    async bandeja() { return localStorage.getItem(CLAVE_BANDEJA); },
    async fijarBandeja(pagina) {
      if (pagina) localStorage.setItem(CLAVE_BANDEJA, pagina); else localStorage.removeItem(CLAVE_BANDEJA);
    },
    async imagenes() { return JSON.parse(localStorage.getItem(CLAVE_IMAGENES) ?? '{}'); },
    async fijarImagenes(todas) { localStorage.setItem(CLAVE_IMAGENES, JSON.stringify(todas)); },
  };
}

/* La parte que se usa de la base privada de un artefacto de Claude. */
interface Documento {
  get(): Promise<{ exists: boolean; data(): any; metadata: { fromCache: boolean } }>;
  set(datos: Record<string, unknown>): Promise<void>;
  delete(): Promise<void>;
}
export interface BaseArtefacto { doc(ruta: string): Documento }

/* Un documento admite 256 KiB: la copia va en trozos, y el índice se escribe
   al final para que nunca apunte a una copia a medias. */
const TROZO = /[\s\S]{1,40000}/gu;

export function enArtefacto(db: BaseArtefacto): Almacenamiento {
  let revision: string | null = null;
  let trozos = 0;
  const indice = db.doc('oficina/indice');
  const ajuste = db.doc('oficina/bandeja');
  const imagenes = db.doc('oficina/imagenes');
  const trozo = (rev: string, i: number) => db.doc(`oficina/${rev}-${i}`);

  async function leerIndice(): Promise<{ revision: string; trozos: number } | null> {
    const doc = await indice.get();
    if (doc.metadata.fromCache) throw new Error('No hay conexión con los datos guardados.');
    return doc.exists ? doc.data() : null;
  }

  return {
    donde: 'en tu cuenta de Claude, solo para ti',
    async leer() {
      const actual = await leerIndice();
      const partes = await Promise.all(Array.from({ length: actual?.trozos ?? 0 },
        (_, i) => trozo(actual!.revision, i).get()));
      if (partes.some((p) => !p.exists)) throw new Error('La copia guardada está incompleta. Recarga la página.');
      revision = actual?.revision ?? null;
      trozos = partes.length;
      return actual && partes.map((p) => p.data().texto).join('');
    },
    async guardar(copia) {
      const nueva = crypto.randomUUID();
      const partes = copia.match(TROZO) ?? [];
      await Promise.all(partes.map((texto, i) => trozo(nueva, i).set({ texto })));
      const limpiar = (rev: string, n: number) =>
        Promise.allSettled(Array.from({ length: n }, (_, i) => trozo(rev, i).delete()));
      if (((await leerIndice())?.revision ?? null) !== revision) {
        await limpiar(nueva, partes.length);
        throw new Conflicto();
      }
      await indice.set({ revision: nueva, trozos: partes.length });
      if (revision) void limpiar(revision, trozos);
      revision = nueva;
      trozos = partes.length;
    },
    async cambio() { return ((await leerIndice())?.revision ?? null) !== revision; },
    async bandeja() {
      const doc = await ajuste.get();
      return doc.exists ? doc.data().pagina ?? null : null;
    },
    async fijarBandeja(pagina) { await ajuste.set({ pagina }); },
    async imagenes() {
      const doc = await imagenes.get();
      return doc.exists ? doc.data() : {};
    },
    async fijarImagenes(todas) { await imagenes.set({ ...todas }); },
  };
}

/** En un artefacto de Claude usa su base; en cualquier otro sitio, el navegador. */
export async function elegirAlmacenamiento(): Promise<Almacenamiento> {
  const claude = (window as any).claude;
  if (!claude?.use) return enNavegador();
  const db = await claude.use('db');
  if (!db) throw new Error('No se pudo abrir el almacenamiento privado. Recarga la página.');
  return enArtefacto(db);
}
