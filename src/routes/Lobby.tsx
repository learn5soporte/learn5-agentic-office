import { Link } from 'react-router-dom';
import { CalendarCheck, ShieldCheck } from 'lucide-react';
import { useDatos } from '../data/provider';
import { EscenaOficina } from '../office/EscenaOficina';
import { RejillaKPI } from '../components/RejillaKPI';
import { DirectorioOficina } from '../components/EquiposOficina';
import { MetodoLearn5 } from '../components/Metodo';
import { ColaAprobaciones } from '../components/ColaAprobaciones';
import { ETIQUETA } from '../components/TableroTareas';
import { porSlug } from '../domain/departamentos';
import { abierta } from '../domain/tareas';

export function Lobby() {
  const { datos, cargando, reducido } = useDatos();
  if (!datos) return cargando ? <p className="aviso" role="status">Abriendo la oficina…</p> : null;
  const abiertas = datos.tareas.filter(abierta);

  return (
    <div className="pila">
      <section>
        <div className="titulo-seccion">
          <h1 style={{ fontSize: 22 }}>Learn5 Lobby</h1>
          <p>Centro de operaciones · resumen ejecutivo</p>
        </div>
        <p className="aviso">
          {datos.conexion.detalle}{' '}
          <Link to="/trabajo">{datos.conexion.conectado ? 'Ir a los encargos' : 'Crear la oficina'}</Link>
        </p>
      </section>

      <RejillaKPI indicadores={datos.indicadores.global ?? []} />

      <EscenaOficina tareas={datos.tareas} agentes={datos.agentes} animar={!reducido} />

      <DirectorioOficina datos={datos} />

      <div className="dos-col">
        <section className="tarjeta">
          <div className="titulo-seccion">
            <h2><CalendarCheck size={16} style={{ verticalAlign: -2 }} /> Tareas abiertas</h2>
            <p>{abiertas.length}</p>
          </div>
          {abiertas.length === 0
            ? <p className="aviso">No hay tareas abiertas.</p>
            : (
              <div className="agentes">
                {abiertas.map((t) => (
                  <div key={t.id} className="agente">
                    <span><b>{t.titulo}</b><small>{t.responsable} · {porSlug(t.departamento)?.nombre}</small></span>
                    <span className="estado">{ETIQUETA[t.estado]}</span>
                  </div>
                ))}
              </div>
            )}
        </section>

        <section className="tarjeta">
          <div className="titulo-seccion">
            <h2><ShieldCheck size={16} style={{ verticalAlign: -2 }} /> Esperan tu decisión</h2>
          </div>
          <ColaAprobaciones />
        </section>
      </div>

      <MetodoLearn5 />
    </div>
  );
}
