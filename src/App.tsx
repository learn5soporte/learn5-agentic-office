import { useState } from 'react';
import { HashRouter, Route, Routes } from 'react-router-dom';
import { ProveedorDatos, useDatos } from './data/provider';
import { Cabecera } from './app/Cabecera';
import { Lateral } from './app/Lateral';
import { PanelActividad } from './app/PanelActividad';
import { Lobby } from './routes/Lobby';
import { Departamento } from './routes/Departamento';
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

export default function App() {
  const [menu, setMenu] = useState(false);

  return (
    <ProveedorDatos>
      <HashRouter>
        <a className="saltar" href="#principal">Saltar al contenido</a>
        <div className="shell">
          <Cabecera onMenu={() => setMenu((m) => !m)} />
          <Lateral abierta={menu} cerrar={() => setMenu(false)} />
          <main className="contenido" id="principal">
            <AvisoFallo />
            <Routes>
              <Route path="/" element={<Lobby />} />
              <Route path="/departments/:slug" element={<Departamento />} />
              <Route path="*" element={<Lobby />} />
            </Routes>
          </main>
          <PanelActividad />
        </div>
      </HashRouter>
    </ProveedorDatos>
  );
}
