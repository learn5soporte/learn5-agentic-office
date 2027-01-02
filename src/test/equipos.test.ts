import {describe,it,expect} from 'vitest';
import {EQUIPOS,equiposDe,rolesDelEquipo,urlRol,urlProduccion} from '../domain/equipos';
import {ROLES} from '../domain/roles';
import {DEPTOS_SIN_LOBBY} from '../domain/departamentos';
describe('estructura de la oficina',()=>{
 it('cubre cada especialidad exactamente una vez y respeta el departamento',()=>{
  const ids=EQUIPOS.flatMap(e=>rolesDelEquipo(e).map(r=>r.id));
  expect(ids.sort()).toEqual(ROLES.map(r=>r.id).sort());
  expect(new Set(ids).size).toBe(ROLES.length);
  expect(EQUIPOS.every(e=>e.roles.length===rolesDelEquipo(e).length)).toBe(true);
  expect(DEPTOS_SIN_LOBBY.every(d=>equiposDe(d.slug).length>0)).toBe(true);
 });
 it('permite abrir el encargo de cada especialidad y el flujo completo de producción',()=>{
  for(const r of ROLES) expect(urlRol(r)).toBe('/trabajo?departamento='+r.departamento+'&rol='+r.id);
  expect(urlProduccion).toBe('/trabajo?departamento=operations&plantilla=produccion');
 });
});
