import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { crearFichas } from '../data/fichas';
import type { EstadoFicha, EstadoTarea, Slug, Tarea } from '../domain/types';
import { actividadDe } from '../office/actividad';
import { ROLES } from '../domain/roles';
import { EscenaOficina } from '../office/EscenaOficina';
import { PLANO, SEDE } from '../office/recursos';
import { SalaDepartamento } from '../office/SalaDepartamento';

const tarea = (departamento: Slug, estado: EstadoTarea, extra: Partial<Tarea> = {}): Tarea => ({
  id: `${departamento}-${estado}`, departamento, estado, titulo: `Encargo ${estado}`, objetivo: '', criterioAceptacion: '',
  prioridad: 'media', responsable: 'Claude', vence: null, creada: '2026-12-24T10:00:00Z', ...extra,
});
const fichas = (cambios: Record<string, EstadoFicha> = {}) => {
  const f = crearFichas(null, [], []);
  for (const [id, estado] of Object.entries(cambios)) f[id] = { ...f[id], estado };
  return f;
};
const pintar = (tareas: Tarea[], animar = true, estados: Record<string, EstadoFicha> = {}) => render(
  <MemoryRouter><EscenaOficina tareas={tareas} fichas={fichas(estados)} animar={animar} /></MemoryRouter>);

describe('actividad por departamento', () => {
  it('sin tareas, o con todas cerradas, está en reposo', () => {
    const cerradas = (['completed', 'failed', 'cancelled'] as const).map((e) => tarea('growth', e));
    expect(actividadDe([], 'growth')).toMatchObject({ situacion: 'reposo', abiertas: 0, tarea: null });
    expect(actividadDe(cerradas, 'growth')).toMatchObject({ situacion: 'reposo', abiertas: 0 });
  });

  it('enseña primero lo que más atención pide', () => {
    const todas = (['queued', 'running', 'review', 'blocked'] as const).map((e) => tarea('tech', e));
    expect([1, 2, 3, 4].map((n) => actividadDe(todas.slice(0, n), 'tech').situacion))
      .toEqual(['cola', 'curso', 'espera', 'alerta']);
    expect(actividadDe(todas, 'tech').abiertas).toBe(4);
  });

  it('lo aprobado sigue abierto mientras no se publique', () => {
    expect(actividadDe([tarea('creative', 'approved')], 'creative'))
      .toMatchObject({ situacion: 'espera', abiertas: 1, texto: 'Falta entregarlo' });
  });

  it('no afirma que alguien trabaje ahora: dice quién tiene el encargo', () => {
    expect(actividadDe([tarea('creative', 'running')], 'creative').texto).toBe('En manos de Claude');
  });
});

describe('escena', () => {
  afterEach(cleanup);

  it('un encargo enciende solo su sala, su traza y el núcleo', () => {
    pintar([tarea('creative', 'running', { titulo: 'Posts de Navidad' })]);
    for (const capa of ['.sala', '.rotulo-flot', '.traza', '.suelo', '.lista-salas button']) {
      expect(document.querySelectorAll(`${capa}.curso`)).toHaveLength(1);
      expect(document.querySelectorAll(`${capa}.reposo`)).toHaveLength(capa.startsWith('.lista') ? 6 : 7);
    }
    expect(document.querySelectorAll('.nucleo .tramo.curso')).toHaveLength(1);
    expect(screen.getByRole('button', { name: /Creative Studio — .*1 tarea abierta\. En manos de Claude/ })).toBeInTheDocument();
    expect(screen.getByText('Posts de Navidad')).toBeInTheDocument();
  });

  it('el núcleo lleva a dar una instrucción y enseña el logotipo original', () => {
    pintar([]);
    const nucleo = screen.getByRole('link', { name: 'Núcleo Learn5: dar una instrucción. Sin tareas abiertas' });
    expect(nucleo).toHaveAttribute('href', '/trabajo');
    expect(nucleo.querySelector('img')!.getAttribute('src')).toMatch(/logo-learn5/);
  });

  it('hay un personaje por especialidad, y todos quietos si nadie ha avisado de que trabaja', () => {
    pintar([tarea('growth', 'running')], true, { 'growth-research': 'encargada', 'growth-proposals': 'espera_decision', 'tech-quality': 'en_revision', 'finance-costs': 'entregada' });
    expect(document.querySelectorAll('.capa-personajes .figura')).toHaveLength(26);
    expect(document.querySelectorAll('.figura.tono-reposo')).toHaveLength(22);
    expect(document.querySelectorAll('.gesto, .figura.viva, .traza.viva')).toHaveLength(0);
  });

  it('solo se mueve quien consta como trabajando, y la traza de su sala', () => {
    pintar([tarea('growth', 'running')], true, { 'growth-research': 'trabajando' });
    expect(document.querySelectorAll('.gesto')).toHaveLength(1);
    expect(document.querySelectorAll('.traza.viva')).toHaveLength(1);
  });

  it('con movimiento reducido no se anima nada', () => {
    pintar([tarea('growth', 'running')], false, { 'growth-research': 'trabajando' });
    expect(document.querySelector('.animada, .gesto')).toBeNull();
    expect(document.querySelectorAll('.figura.viva .marca-estado')).toHaveLength(1);
  });

  it('cada especialidad tiene sitio en la sede y en su sala, y su personaje lleva a la ficha', () => {
    for (const r of ROLES) {
      expect(SEDE.puestos[r.id], r.id).toHaveLength(2);
      expect(PLANO[r.departamento].puestos[r.id], r.id).toHaveLength(2);
    }
    render(<MemoryRouter><SalaDepartamento slug="finance" fichas={fichas()} animar /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Costos y márgenes. Sin encargos. Ver ficha' })).toHaveAttribute('href', '/agentes/finance-costs');
  });
});
