import { CalendarCheck, ShieldCheck } from 'lucide-react';
import { useDatos } from '../data/provider';
import { EscenaOficina } from '../office/EscenaOficina';
import { RejillaKPI } from '../components/RejillaKPI';
import { MetodoLearn5 } from '../components/Metodo';
import { ColaAprobaciones } from '../components/ColaAprobaciones';
import { HOY_DEMO } from '../data/demo';

export function Lobby() {
  const { datos, modo, cargando, reducido } = useDatos();
  if (cargando || !datos) return <p className="aviso">Cargando…</p>;

  const hoy = modo === 'demo' ? HOY_DEMO : new Date().toISOString().slice(0, 10);
  const deHoy = datos.tareas.filter((t) => t.vence === hoy);

  return (
    <div className="pila">
      <section>
        <div className="titulo-seccion">
          <h1 style={{ fontSize: 22 }}>Learn5 Lobby</h1>
          <p>Centro de operaciones · resumen ejecutivo</p>
          <span style={{ marginLeft: 'auto' }} className={`etq-demo${modo === 'real' ? ' etq-real' : ''}`}>
            {modo === 'demo' ? 'Modo demostración' : 'Modo real'}
          </span>
        </div>
        {modo === 'demo' ? (
          <p className="aviso amarillo">
            Todo lo que ves abajo es un conjunto de demostración determinista: nombres, tareas y cifras son ilustrativos,
            no resultados de Learn5. Sirve para probar la navegación y los flujos antes de conectar datos reales.
          </p>
        ) : (
          <p className="aviso">
            Modo real: {datos.conexion.detalle} Solo se muestran registros verificados; donde no los hay, dice «Sin datos».
          </p>
        )}
      </section>

      <RejillaKPI indicadores={datos.indicadores.global ?? []} />

      <EscenaOficina tareas={datos.tareas} agentes={datos.agentes} demo={modo === 'demo'} animar={!reducido} />

      <div className="dos-col">
        <section className="tarjeta">
          <div className="titulo-seccion">
            <h2><CalendarCheck size={16} style={{ verticalAlign: -2 }} /> Tareas de hoy</h2>
            <p>{hoy}</p>
          </div>
          {deHoy.length === 0
            ? <p className="aviso">Nada vence hoy.</p>
            : (
              <div className="agentes">
                {deHoy.map((t) => (
                  <div key={t.id} className="agente">
                    <span><b>{t.titulo}</b><small>{t.responsable} · prioridad {t.prioridad}</small></span>
                    <span className="estado">{t.estado}</span>
                  </div>
                ))}
              </div>
            )}
        </section>

        <section className="tarjeta">
          <div className="titulo-seccion">
            <h2><ShieldCheck size={16} style={{ verticalAlign: -2 }} /> Aprobaciones</h2>
            <p>decisión humana</p>
          </div>
          <ColaAprobaciones />
        </section>
      </div>

      <MetodoLearn5 />
    </div>
  );
}
