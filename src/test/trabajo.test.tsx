import { beforeEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import App from '../App';
import { cerrarOficina } from '../manual/sesion';

/** Como cargar la página de nuevo. */
const abrir = () => { cerrarOficina(); window.location.hash = '#/trabajo'; return render(<App />); };
const boton = (name: string | RegExp) => screen.findByRole('button', { name }, { timeout: 10_000 });
const escribir = async (etiqueta: string | RegExp, value: string) =>
  fireEvent.change(await screen.findByLabelText(etiqueta, {}, { timeout: 10_000 }), { target: { value } });

beforeEach(() => { cleanup(); localStorage.clear(); });

it('lleva un encargo de ChatGPT a Claude desde la pantalla, y sobrevive a una recarga', async () => {
  abrir();
  await escribir('Organización', 'Empresa ficticia');
  await escribir('Tu nombre', 'Persona');
  fireEvent.click(await boton('Crear oficina'));
  await escribir('Título', 'Guion');
  await escribir('Objetivo y qué hay que hacer', 'Escribe un guion.');
  await escribir('Entregables', 'Un guion de una página.');
  fireEvent.click(await boton('Crear y autorizar'));

  fireEvent.click(await boton('Empezar: ChatGPT redacta'));
  expect((await screen.findByLabelText('Encargo')).textContent).toContain('Escribe un guion.');
  expect(await boton('Sí, pasar a revisión')).toBeDisabled();
  await escribir(/Pega aquí/, 'Guion v1');

  // Recargar no pierde ni la tarea empezada ni lo que se estaba pegando.
  cleanup();
  abrir();
  expect(await screen.findByLabelText(/Pega aquí/, {}, { timeout: 10_000 })).toHaveValue('Guion v1');
  fireEvent.click(await boton('Sí, pasar a revisión'));

  fireEvent.click(await boton('Empezar: Claude revisa'));
  expect((await screen.findByLabelText('Encargo')).textContent).toContain('Versión para revisar: 1.');
  await escribir(/Pega aquí/, 'Falta el cierre');
  fireEvent.click(await boton('Necesita cambios'));
  expect(await screen.findByText(/no dice qué versión revisó/)).toBeInTheDocument();
  await escribir(/Pega aquí/, 'CAMBIOS\nVersión revisada: 1\nFalta el cierre');
  fireEvent.click(await boton('Necesita cambios'));

  // La corrección es un trabajo nuevo, y el anterior deja de pedir atención.
  fireEvent.click(await boton('Pedir la corrección'));
  await boton('Empezar: ChatGPT redacta');
  expect(screen.getByRole('article', { name: 'Guion (vuelta 2)' })).toBeInTheDocument();
  expect(screen.queryByRole('article', { name: 'Guion' })).toBeNull();
  expect(screen.getByText('0.00 USD')).toBeInTheDocument();

  // Si la corrección se cancela, el original vuelve a admitir otra.
  fireEvent.click(await boton('Cancelar trabajo'));
  fireEvent.click(await boton('Sí, cancelarlo'));
  await screen.findByRole('article', { name: 'Guion' });
  fireEvent.click(await boton('Pedir la corrección'));
  await boton('Empezar: ChatGPT redacta');
  expect(screen.queryByRole('article', { name: 'Guion' })).toBeNull();
}, 40_000);

it('el resto de la oficina refleja los encargos reales, y se encarga desde cada departamento', async () => {
  abrir();
  await escribir('Organización', 'Empresa ficticia');
  await escribir('Tu nombre', 'Persona');
  fireEvent.click(await boton('Crear oficina'));
  await boton('Crear y autorizar');

  fireEvent.click(screen.getByRole('link', { name: /Growth Hub/ }));
  fireEvent.click(await screen.findByRole('link', { name: 'Nuevo encargo' }));
  expect(await screen.findByLabelText('Departamento')).toHaveValue('growth');
  await escribir('Título', 'Lista de prospectos');
  await escribir('Objetivo y qué hay que hacer', 'Busca diez.');
  await escribir('Entregables', 'Una lista.');
  fireEvent.click(await boton('Crear y autorizar'));
  fireEvent.click(await boton('Empezar: ChatGPT redacta'));
  await screen.findByLabelText('Encargo');

  fireEvent.click(screen.getByRole('link', { name: /Growth Hub/ }));
  expect(await screen.findByText('Tomó:', { exact: false })).toHaveTextContent('Lista de prospectos');
  expect(document.querySelector('[aria-label="En curso: 1 tareas"]')).toBeInTheDocument();
  expect(screen.getAllByText('Tarea empezada: Lista de prospectos (ChatGPT redacta)')).not.toHaveLength(0);
  fireEvent.click(screen.getByRole('link', { name: /Finance Center/ }));
  await screen.findByRole('heading', { name: 'Finance Center' });
  expect(document.querySelector('.contenido .kpi .v')).toHaveTextContent('0');
}, 40_000);
