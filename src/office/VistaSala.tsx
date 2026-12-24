import type { Slug } from '../domain/types';
import { SALAS } from './salas';
import base from '../assets/office-base.webp';

/** La sala de un departamento, recortada del mismo arte de la escena. */
export function VistaSala({ slug }: { slug: Slug }) {
  const { x, y, w, h } = SALAS[slug];
  return (
    <span className="vista-sala" aria-hidden="true" style={{
      aspectRatio: `${w * 1536} / ${h * 1024}`,
      backgroundImage: `url(${base})`,
      backgroundSize: `${10000 / w}% ${10000 / h}%`,
      backgroundPosition: `${(x / (100 - w)) * 100}% ${(y / (100 - h)) * 100}%`,
    }} />
  );
}
