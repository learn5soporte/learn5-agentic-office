import { beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import App from '../App';
import { cerrarOficina } from '../manual/sesion';
import { crearAdaptadorDemo } from './datos-ejemplo';

describe('interfaz', () => {
  /* cada prueba arranca en el Lobby, con los datos de ejemplo salvo que diga otra cosa */
  beforeEach(() => {
    cleanup();
    window.location.hash = '#/';
    try { localStorage.clear(); } catch { /* sin almacenamiento */ }
  });

  it('abre en el Lobby con los ocho espacios clicables y accesibles', async () => {
    render(<App fabrica={crearAdaptadorDemo} />);
    await waitFor(() => expect(screen.getByRole('heading', { name: /Learn5 Lobby/i })).toBeInTheDocument());
    const salas = document.querySelectorAll('.capa-hotspots .sala');
    expect(salas).toHaveLength(8);
    salas.forEach((s) => expect(s.getAttribute('aria-label')).toMatch(/tareas? abiertas?/));
    expect(screen.getByRole('button', { name: /Strategy Hub — Dirección y estrategia/ })).toBeInTheDocument();
  });


  it('compone la escena en capas independientes sobre el render', async () => {
    render(<App fabrica={crearAdaptadorDemo} />);
    await waitFor(() => expect(document.querySelectorAll('.capa-hotspots .sala')).toHaveLength(8));
    expect(document.querySelector('.capa-arte img')).toBeInTheDocument();
    expect(document.querySelector('.capa-arte img')!.getAttribute('alt')).toMatch(/Sede circular de Learn5/);
    expect(document.querySelector('.capa-personajes')).toBeInTheDocument();
    expect(document.querySelectorAll('.capa-rotulos .rotulo-flot')).toHaveLength(8);
    /* el arte no es clicable: los botones viven en su propia capa */
    expect(document.querySelectorAll('.capa-arte button')).toHaveLength(0);
    /* la lista equivalente da los nombres sin depender de la imagen */
    expect(document.querySelectorAll('.lista-salas li')).toHaveLength(7);
  });

  it('sin encargos, la oficina abre vacía y no ofrece datos de demostración', async () => {
    cerrarOficina();
    render(<App />);
    expect(await screen.findByText(/todavía no está creada/, {}, { timeout: 10_000 })).toBeInTheDocument();
    expect(document.querySelectorAll('.sala')).toHaveLength(8);
    expect(document.querySelectorAll('.marca-estado, .gesto, .rotulo-flot em, .pastilla:not([aria-disabled] *)')).toHaveLength(0);
    expect(screen.getByText('Sin actividad registrada.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Demo' })).toBeNull();
    expect(document.body.textContent).not.toMatch(/demostración/i);
    fireEvent.click(screen.getByRole('link', { name: 'Crear la oficina' }));
    expect(await screen.findByRole('button', { name: 'Crear oficina' }, { timeout: 10_000 })).toBeInTheDocument();
  }, 20_000);

  it('vincula cada agente con la tarea en la que está', async () => {
    render(<App fabrica={crearAdaptadorDemo} />);
    await waitFor(() => expect(document.querySelectorAll('.capa-hotspots .sala')).toHaveLength(8));
    fireEvent.click(screen.getByRole('button', { name: /Operations Center —/ }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Operations Center' })).toBeInTheDocument());
    const vinculos = document.querySelectorAll('.vinculo');
    expect(vinculos.length).toBeGreaterThan(0);
    expect(document.body.textContent).toMatch(/Ejecutando: |Asignado a: /);
    /* el mismo dato aparece en la tarjeta de la tarea */
    expect(document.querySelector('.tarea .agente-tag')).toBeInTheDocument();
  });

  it('usa el logotipo original en la cabecera', async () => {
    render(<App fabrica={crearAdaptadorDemo} />);
    const logo = await screen.findByAltText('Learn5');
    expect(logo.tagName).toBe('IMG');
    expect(logo.getAttribute('src')).toMatch(/logo-learn5/);
  });


  it('ofrece un recurso móvil sin cambiar el encuadre', async () => {
    render(<App fabrica={crearAdaptadorDemo} />);
    await waitFor(() => expect(document.querySelector('.capa-arte picture')).toBeInTheDocument());
    const fuente = document.querySelector('.capa-arte source');
    expect(fuente).toBeInTheDocument();
    expect(fuente!.getAttribute('media')).toMatch(/max-width/);
    expect(fuente!.getAttribute('srcset')).toMatch(/sede-movil/);
    expect(document.querySelector('.capa-arte img')!.getAttribute('src')).toMatch(/sede/);
  });

  it('muestra el método', async () => {
    render(<App fabrica={crearAdaptadorDemo} />);
    expect(await screen.findByRole('heading', { name: 'Método Learn5' })).toBeInTheDocument();
    expect(screen.getByText('Explorar y comprender')).toBeInTheDocument();
  });

  it('navega a un departamento desde su sala', async () => {
    render(<App fabrica={crearAdaptadorDemo} />);
    await waitFor(() => expect(document.querySelectorAll('.sala')).toHaveLength(8));
    fireEvent.click(screen.getByRole('button', { name: /Growth Hub —/ }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Growth Hub' })).toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'Pipeline' })).toBeInTheDocument();
    expect(window.location.hash).toBe('#/departments/growth');
  });

  it('crea una tarea desde la solicitud de trabajo', async () => {
    render(<App fabrica={crearAdaptadorDemo} />);
    await waitFor(() => expect(document.querySelectorAll('.sala')).toHaveLength(8));
    fireEvent.click(screen.getByRole('button', { name: /Tech Lab —/ }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Tech Lab' })).toBeInTheDocument());
    fireEvent.change(screen.getByPlaceholderText('Qué hay que hacer'), { target: { value: 'Revisar webhook de entrada' } });
    fireEvent.change(screen.getByPlaceholderText('Cómo se sabe que quedó bien'), { target: { value: 'Sin eventos duplicados' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear tarea' }));
    await waitFor(() => expect(screen.getByText(/Tarea creada en la columna/)).toBeInTheDocument());
    const cola = document.querySelector('.col')!;
    expect(within(cola as HTMLElement).getByText('Revisar webhook de entrada')).toBeInTheDocument();
  });

  it('de la sala se llega a la ficha, que separa la configuración de lo que consta', async () => {
    render(<App fabrica={crearAdaptadorDemo} />);
    await waitFor(() => expect(document.querySelectorAll('.sala')).toHaveLength(8));
    fireEvent.click(screen.getByRole('button', { name: /Operations Center —/ }));
    fireEvent.click(await screen.findByRole('link', { name: /^Calidad pedagógica\. Sin encargos\. Ver ficha/ }));
    expect(await screen.findByRole('heading', { name: 'Calidad pedagógica', level: 1 })).toBeInTheDocument();
    for (const h of ['Capacidades', 'Instrucciones operativas', 'Entregables esperados', 'Tareas asignadas', 'Dependencias', 'Resultados y evidencias', 'Historial']) {
      expect(screen.getByRole('heading', { name: h })).toBeInTheDocument();
    }
    expect(screen.getByText('Sin sesión de IA conectada')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Asignar encargo/ })).toHaveAttribute('href', '#/trabajo?departamento=operations&rol=operations-qa');
    expect(screen.getByRole('link', { name: /^Diseño instruccional/ })).toHaveAttribute('href', '#/agentes/operations-instruction');
  });

  it('el Lobby ofrece dar un mandato de trabajo', async () => {
    render(<App fabrica={crearAdaptadorDemo} />);
    expect(await screen.findByRole('link', { name: /Nuevo mandato de trabajo/ })).toHaveAttribute('href', '#/mandatos');
  });

  it('exige criterio de aceptación', async () => {
    render(<App fabrica={crearAdaptadorDemo} />);
    await waitFor(() => expect(document.querySelectorAll('.sala')).toHaveLength(8));
    fireEvent.click(screen.getByRole('button', { name: /Finance Center —/ }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Finance Center' })).toBeInTheDocument());
    fireEvent.change(screen.getByPlaceholderText('Qué hay que hacer'), { target: { value: 'Conciliar diciembre' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear tarea' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/criterio de aceptación/i));
  });
});
