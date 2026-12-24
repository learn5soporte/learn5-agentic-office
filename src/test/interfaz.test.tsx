import { beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import App from '../App';

describe('interfaz', () => {
  /* cada prueba arranca en el Lobby y en modo demo */
  beforeEach(() => {
    cleanup();
    window.location.hash = '#/';
    try { localStorage.clear(); } catch { /* sin almacenamiento */ }
  });

  it('abre en el Lobby con los ocho espacios clicables y accesibles', async () => {
    render(<App />);
    await waitFor(() => expect(screen.getByRole('heading', { name: /Learn5 Lobby/i })).toBeInTheDocument());
    const salas = document.querySelectorAll('.capa-hotspots .sala');
    expect(salas).toHaveLength(8);
    salas.forEach((s) => expect(s.getAttribute('aria-label')).toMatch(/tareas? abiertas?/));
    expect(screen.getByRole('button', { name: /Strategy Hub — Dirección y estrategia/ })).toBeInTheDocument();
  });


  it('compone la escena en capas independientes sobre el render', async () => {
    render(<App />);
    await waitFor(() => expect(document.querySelectorAll('.capa-hotspots .sala')).toHaveLength(8));
    expect(document.querySelector('.capa-arte img')).toBeInTheDocument();
    expect(document.querySelector('.capa-arte img')!.getAttribute('alt')).toMatch(/Sede circular de Learn5/);
    expect(document.querySelector('.capa-personajes')).toBeInTheDocument();
    expect(document.querySelectorAll('.capa-rotulos .rotulo-flot')).toHaveLength(8);
    /* el arte no es clicable: los botones viven en su propia capa */
    expect(document.querySelectorAll('.capa-arte button')).toHaveLength(0);
    /* la lista equivalente da los nombres sin depender de la imagen */
    expect(document.querySelectorAll('.lista-salas li')).toHaveLength(8);
  });

  it('coloca personajes solo donde hay agentes, y anima solo a los que ejecutan', async () => {
    render(<App />);
    await waitFor(() => expect(document.querySelectorAll('.capa-hotspots .sala')).toHaveLength(8));
    const personas = document.querySelectorAll('.capa-personajes .persona');
    expect(personas.length).toBeGreaterThan(0);
    const vivas = document.querySelectorAll('.capa-personajes .persona.viva');
    vivas.forEach((v) => expect(v.className).toMatch(/working/));
    expect(document.querySelectorAll('.persona.offline')).toHaveLength(0);
  });

  it('en modo real la escena no muestra personajes ni cifras', async () => {
    render(<App />);
    await waitFor(() => expect(document.querySelectorAll('.capa-hotspots .sala')).toHaveLength(8));
    fireEvent.click(screen.getByRole('button', { name: 'Real' }));
    await waitFor(() => expect(screen.getByText(/Sin backend conectado/)).toBeInTheDocument());
    expect(document.querySelectorAll('.capa-personajes .persona')).toHaveLength(0);
    expect(document.querySelectorAll('.rotulo-flot em.n')).toHaveLength(0);
    expect(document.querySelectorAll('.capa-hotspots .sala')).toHaveLength(8);
    expect(document.querySelectorAll('.lista-salas button.reposo')).toHaveLength(8);
    expect(screen.getByRole('link', { name: /Sin encargos abiertos/ })).toBeInTheDocument();
  });

  it('vincula cada agente con la tarea en la que está', async () => {
    render(<App />);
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
    render(<App />);
    const logo = await screen.findByAltText('Learn5');
    expect(logo.tagName).toBe('IMG');
    expect(logo.getAttribute('src')).toMatch(/logo-learn5/);
  });


  it('usa el personaje 3D del kit, escalado por departamento', async () => {
    render(<App />);
    await waitFor(() => expect(document.querySelectorAll('.capa-hotspots .sala')).toHaveLength(8));
    const personas = Array.from(document.querySelectorAll('.capa-personajes .persona'));
    expect(personas.length).toBeGreaterThan(0);
    personas.forEach((p) => {
      const img = p.querySelector('img');
      expect(img).toBeInTheDocument();
      expect(img!.getAttribute('src')).toMatch(/agent-idle/);
      expect(p.querySelector('.indicador')).toBeInTheDocument();
      /* los pies van sobre el suelo: altura en % del encuadre */
      expect((p as HTMLElement).style.height).toMatch(/%$/);
    });
    const alto = (sel: string) => parseFloat(((document.querySelector(sel) as HTMLElement) || { style: { height: '0' } }).style.height);
    /* la recepción está más cerca de cámara: su personaje es mayor que el de una planta alta */
    const alturas = personas.map((p) => parseFloat((p as HTMLElement).style.height));
    expect(Math.max(...alturas)).toBeGreaterThan(Math.min(...alturas));
    void alto;
  });

  it('ofrece el recurso móvil del kit sin cambiar el encuadre', async () => {
    render(<App />);
    await waitFor(() => expect(document.querySelector('.capa-arte picture')).toBeInTheDocument());
    const fuente = document.querySelector('.capa-arte source');
    expect(fuente).toBeInTheDocument();
    expect(fuente!.getAttribute('media')).toMatch(/max-width/);
    expect(fuente!.getAttribute('srcset')).toMatch(/office-mobile/);
    expect(document.querySelector('.capa-arte img')!.getAttribute('src')).toMatch(/office-base/);
  });

  it('al pasar a Real no queda en pantalla ningún dato de la demostración', async () => {
    render(<App />);
    await waitFor(() => expect(document.querySelectorAll('.capa-personajes .persona').length).toBeGreaterThan(0));
    fireEvent.click(screen.getByRole('button', { name: /^Real$/ }));
    await waitFor(() => {
      expect(document.querySelectorAll('.capa-personajes .persona')).toHaveLength(0);
    });
    /* ni agentes, ni cifras, ni actividad heredadas del conjunto de demostración */
    expect(document.body.textContent).not.toMatch(/Conjunto de demostración · 05 dic/);
    expect(document.body.textContent).not.toMatch(/Calificó 4 cuentas/);
  });

  it('marca el modo demostración y el método', async () => {
    render(<App />);
    await waitFor(() => expect(screen.getAllByText(/Modo demostración/i).length).toBeGreaterThan(0));
    expect(screen.getByRole('heading', { name: 'Método Learn5' })).toBeInTheDocument();
    expect(screen.getByText('Explorar y comprender')).toBeInTheDocument();
  });

  it('navega a un departamento desde su sala', async () => {
    render(<App />);
    await waitFor(() => expect(document.querySelectorAll('.sala')).toHaveLength(8));
    fireEvent.click(screen.getByRole('button', { name: /Growth Hub —/ }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Growth Hub' })).toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'Pipeline' })).toBeInTheDocument();
    expect(window.location.hash).toBe('#/departments/growth');
  });

  it('en modo real no muestra cifras ni actividad inventada', async () => {
    render(<App />);
    await waitFor(() => expect(document.querySelectorAll('.sala')).toHaveLength(8));
    fireEvent.click(screen.getByRole('button', { name: 'Real' }));
    await waitFor(() => expect(screen.getByText(/Sin backend conectado/)).toBeInTheDocument());
    expect(screen.getByText(/Sin actividad registrada/)).toBeInTheDocument();
    expect(document.querySelectorAll('.sala')).toHaveLength(8);
    fireEvent.click(screen.getByRole('button', { name: 'Demo' }));
  });

  it('crea una tarea desde la solicitud de trabajo', async () => {
    render(<App />);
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

  it('exige criterio de aceptación', async () => {
    render(<App />);
    await waitFor(() => expect(document.querySelectorAll('.sala')).toHaveLength(8));
    fireEvent.click(screen.getByRole('button', { name: /Finance Center —/ }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Finance Center' })).toBeInTheDocument());
    fireEvent.change(screen.getByPlaceholderText('Qué hay que hacer'), { target: { value: 'Conciliar diciembre' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear tarea' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/criterio de aceptación/i));
  });
});
