import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { EstadoTarea, Slug, Tarea } from '../domain/types';
import { actividadDe } from '../office/actividad';
import { EscenaOficina } from '../office/EscenaOficina';

const tarea = (departamento: Slug, estado: EstadoTarea, extra: Partial<Tarea> = {}): Tarea => ({
  id: `${departamento}-${estado}`, departamento, estado, titulo: `Encargo ${estado}`, objetivo: '', criterioAceptacion: '',
  prioridad: 'media', responsable: 'Claude', vence: null, creada: '2026-12-24T10:00:00Z', ...extra,
});
const pintar = (tareas: Tarea[], animar = true) => render(
  <MemoryRouter><EscenaOficina tareas={tareas} agentes={[]} animar={animar} /></MemoryRouter>);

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
      .toMatchObject({ situacion: 'espera', abiertas: 1, texto: 'Aprobado, sin publicar' });
  });

  it('no afirma que alguien trabaje ahora: dice quién tiene el encargo', () => {
    expect(actividadDe([tarea('creative', 'running')], 'creative').texto).toBe('En manos de Claude');
  });
});

describe('escena', () => {
  afterEach(cleanup);

  it('un encargo enciende solo su sala, su traza y el núcleo', () => {
    pintar([tarea('creative', 'running', { titulo: 'Posts de Navidad' })]);
    for (const capa of ['.sala', '.rotulo-flot', '.traza', '.lista-salas button']) {
      expect(document.querySelectorAll(`${capa}.curso`)).toHaveLength(1);
      expect(document.querySelectorAll(`${capa}.reposo`)).toHaveLength(7);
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

  it('con movimiento reducido no se anima nada', () => {
    pintar([tarea('growth', 'running')], false);
    expect(document.querySelector('.animada')).toBeNull();
  });
});
