import { describe, expect, it, beforeEach, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Adaptador } from '../data/adaptador';
import { crearAdaptadorDemo } from './datos-ejemplo';
import { ProveedorDatos } from '../data/provider';
import { SolicitudTrabajo } from '../components/SolicitudTrabajo';

/* Regresión del defecto de «confirmación falsa» (TECH-002).

   La prueba va contra la frontera real: el proveedor de React de verdad, con
   un adaptador inyectado cuyo `crearTarea` rechaza. No se simula `useDatos`,
   porque eso escondería justamente el fallo del proveedor. */

function adaptadorQueFallaAlCrear(error = 'conexión perdida'): Adaptador {
  const base = crearAdaptadorDemo();
  return { ...base, crearTarea: () => Promise.reject(new Error(error)) };
}

function rellenarFormulario() {
  fireEvent.change(screen.getByPlaceholderText('Qué hay que hacer'),
    { target: { value: 'Preparar propuesta para Televisa' } });
  fireEvent.change(screen.getByPlaceholderText('Cómo se sabe que quedó bien'),
    { target: { value: 'Propuesta enviada y acusada' } });
}

beforeEach(() => {
  cleanup();
  localStorage.clear();
});

describe('creación de tareas · fallo de persistencia', () => {
  it('no confirma éxito cuando el adaptador rechaza', async () => {
    render(
      <ProveedorDatos fabrica={() => adaptadorQueFallaAlCrear()}>
        <SolicitudTrabajo slug="growth" />
      </ProveedorDatos>,
    );
    rellenarFormulario();
    fireEvent.click(screen.getByRole('button', { name: /Crear tarea/ }));

    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
    expect(screen.queryByText(/Tarea creada en la columna/)).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('conserva lo escrito para que se pueda reintentar sin teclear de nuevo', async () => {
    render(
      <ProveedorDatos fabrica={() => adaptadorQueFallaAlCrear()}>
        <SolicitudTrabajo slug="growth" />
      </ProveedorDatos>,
    );
    rellenarFormulario();
    fireEvent.click(screen.getByRole('button', { name: /Crear tarea/ }));

    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
    expect(screen.getByPlaceholderText('Qué hay que hacer')).toHaveValue('Preparar propuesta para Televisa');
    expect(screen.getByPlaceholderText('Cómo se sabe que quedó bien')).toHaveValue('Propuesta enviada y acusada');
  });

  it('dice el motivo y advierte que pudo haberse guardado', async () => {
    render(
      <ProveedorDatos fabrica={() => adaptadorQueFallaAlCrear('tiempo de espera agotado')}>
        <SolicitudTrabajo slug="growth" />
      </ProveedorDatos>,
    );
    rellenarFormulario();
    fireEvent.click(screen.getByRole('button', { name: /Crear tarea/ }));

    const aviso = await screen.findByRole('alert');
    expect(aviso.textContent).toMatch(/tiempo de espera agotado/);
    /* Ante una respuesta perdida no se afirma que la escritura no ocurrió. */
    expect(aviso.textContent).toMatch(/puede haberse guardado/i);
  });

  it('un doble clic no dispara dos escrituras', async () => {
    const crear = vi.fn(() => new Promise<never>(() => { /* nunca resuelve */ }));
    const base = crearAdaptadorDemo();
    render(
      <ProveedorDatos fabrica={() => ({ ...base, crearTarea: crear }) as unknown as Adaptador}>
        <SolicitudTrabajo slug="growth" />
      </ProveedorDatos>,
    );
    rellenarFormulario();
    const boton = screen.getByRole('button', { name: /Crear tarea/ });
    fireEvent.click(boton);
    await waitFor(() => expect(screen.getByRole('button', { name: /Creando/ })).toBeDisabled());
    fireEvent.click(screen.getByRole('button', { name: /Creando/ }));
    expect(crear).toHaveBeenCalledTimes(1);
  });
});

describe('creación de tareas · éxito', () => {
  it('confirma y limpia solo después de que el adaptador resuelva', async () => {
    render(
      <ProveedorDatos fabrica={() => crearAdaptadorDemo()}>
        <SolicitudTrabajo slug="growth" />
      </ProveedorDatos>,
    );
    rellenarFormulario();
    fireEvent.click(screen.getByRole('button', { name: /Crear tarea/ }));

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/Tarea creada en la columna/));
    expect(screen.getByPlaceholderText('Qué hay que hacer')).toHaveValue('');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('la validación local sigue bloqueando antes de llamar al adaptador', async () => {
    const crear = vi.fn(() => Promise.resolve({} as never));
    const base = crearAdaptadorDemo();
    render(
      <ProveedorDatos fabrica={() => ({ ...base, crearTarea: crear }) as unknown as Adaptador}>
        <SolicitudTrabajo slug="growth" />
      </ProveedorDatos>,
    );
    fireEvent.change(screen.getByPlaceholderText('Qué hay que hacer'), { target: { value: 'ab' } });
    fireEvent.click(screen.getByRole('button', { name: /Crear tarea/ }));
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
    expect(crear).not.toHaveBeenCalled();
  });
});
