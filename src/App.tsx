import { useState } from 'react';
import { HashRouter, Route, Routes, useLocation } from 'react-router-dom';
import { ProveedorDatos, useDatos } from './data/provider';
import { ProveedorBandeja } from './data/bandeja';
import type { Adaptador } from './data/adaptador';
import { Cabecera } from './app/Cabecera';
import { Lateral } from './app/Lateral';
import { PanelActividad } from './app/PanelActividad';
import { Lobby } from './routes/Lobby';
import { Departamento } from './routes/Departamento';
import { Trabajo } from './routes/Trabajo';
import { Mandatos } from './routes/Mandatos';
import { Agentes } from './routes/Agentes';
import { Especialidad } from './routes/Especialidad';
import '@fontsource-variable/plus-jakarta-sans';
import './styles/tokens.css';
import './styles/base.css';

/* Un fallo de carga o de escritura se dice en pantalla, no solo en consola. */
function AvisoFallo() {
  const { fallo, reintentar } = useDatos();
  if (!fallo) return null;
  return (
    <div className="aviso-fallo" role="alert">
      <span>{fallo}</span>
      <button type="button" onClick={reintentar}>Reintentar</button>
    </div>
  );
}

function Oficina() {
  const [menu, setMenu] = useState(false);
  // En la pantalla de encargos, el panel lateral repetiría lo mismo.
  const trabajando = ['/trabajo', '/mandatos'].includes(useLocation().pathname);

  return (
    <>
        <a className="saltar" href="#principal">Saltar al contenido</a>
        <div className={`shell${trabajando ? ' sin-actividad' : ''}`}>
          <Cabecera onMenu={() => setMenu((m) => !m)} />
          <Lateral abierta={menu} cerrar={() => setMenu(false)} />
          <main className="contenido" id="principal">
            <AvisoFallo />
            <Routes>
              <Route path="/" element={<Lobby />} />
              <Route path="/departments/:slug" element={<Departamento />} />
              <Route path="/trabajo" element={<Trabajo />} />
              <Route path="/mandatos" element={<Mandatos />} />
              <Route path="/agentes" element={<Agentes />} />
              <Route path="/agentes/:rol" element={<Especialidad />} />
              <Route path="*" element={<Lobby />} />
            </Routes>
          </main>
          {!trabajando && <PanelActividad />}
        </div>
    </>
  );
}

export default function App({ fabrica }: { fabrica?: () => Adaptador }) {
  return (
    <ProveedorDatos fabrica={fabrica}>
      {/* Con datos de ejemplo no hay oficina que poner al día. */}
      {fabrica ? <HashRouter><Oficina /></HashRouter>
        : <ProveedorBandeja><HashRouter><Oficina /></HashRouter></ProveedorBandeja>}
    </ProveedorDatos>
  );
}
