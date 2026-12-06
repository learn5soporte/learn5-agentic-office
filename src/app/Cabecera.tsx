import { Bell, Calendar, Menu, Search, Zap } from 'lucide-react';
import logo from '../assets/logo-learn5.png';
import { useDatos } from '../data/provider';

export function Cabecera({ onMenu }: { onMenu: () => void }) {
  const { modo, setModo, datos, reducido, setReducido } = useDatos();
  const pendientes = datos?.aprobaciones.filter((a) => a.estado === 'pendiente').length ?? 0;

  return (
    <header className="cab">
      <button className="icono-btn menu-movil" onClick={onMenu} aria-label="Abrir menú de departamentos">
        <Menu size={18} />
      </button>

      <div className="marca">
        <img src={logo} alt="Learn5" className="logo" />
        <span className="sub-marca">Oficina Agéntica</span>
      </div>

      <div className="buscar">
        <Search size={16} aria-hidden="true" color="#64748B" />
        <label className="sr" htmlFor="q">Buscar proyectos, tareas y documentos</label>
        <input id="q" placeholder="Buscar proyectos, tareas y documentos…" />
      </div>

      <div className="der">
        <div className="modo" role="group" aria-label="Modo de datos">
          <button aria-pressed={modo === 'demo'} onClick={() => setModo('demo')}>Demo</button>
          <button className="real" aria-pressed={modo === 'real'} onClick={() => setModo('real')}>Real</button>
        </div>
        <button className="icono-btn" aria-pressed={reducido} onClick={() => setReducido(!reducido)}
                title="Movimiento reducido" aria-label="Movimiento reducido">
          <Zap size={17} />
        </button>
        <button className="icono-btn" aria-label={`Notificaciones: ${pendientes} aprobaciones pendientes`}>
          <Bell size={17} />{pendientes > 0 && <span className="punto" />}
        </button>
        <button className="icono-btn oculta-movil" aria-label="Agenda"><Calendar size={17} /></button>
        <div className="perfil">
          <span className="ini" aria-hidden="true">GP</span>
          <span><b>Gelkin Pulido</b><span>CEO · Learn5</span></span>
        </div>
      </div>
    </header>
  );
}
