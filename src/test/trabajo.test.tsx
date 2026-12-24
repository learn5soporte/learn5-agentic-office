import { beforeEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import App from '../App';

const abrir = () => { window.location.hash = '#/trabajo'; return render(<App />); };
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
  await escribir('Qué hay que hacer', 'Escribe un guion.');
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
  expect((await screen.findByLabelText('Encargo')).textContent).toContain('Guion v1');
  await escribir(/Pega aquí/, 'Falta el cierre');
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

it('no mezcla el trabajo real con los datos de demostración', async () => {
  abrir();
  await boton('Crear oficina');
  expect(document.querySelector('.actividad')).toBeNull();
  expect(screen.getByText('Datos reales')).toBeInTheDocument();
}, 20_000);
