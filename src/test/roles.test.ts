import {describe,it,expect} from 'vitest';
import {ROLES,rolesDe,porRol,rolDeEncargo,encargoDeRol,entregablesDeRol,tareasDeRol} from '../domain/roles';
import type {Tarea} from '../domain/types';
describe('roles operativos',()=>{
 it('cubre las siete áreas, con identificadores únicos',()=>{
  expect(new Set(ROLES.map(r=>r.departamento)).size).toBe(7);
  expect(new Set(ROLES.map(r=>r.id)).size).toBe(ROLES.length);
  expect(rolesDe('operations')).toHaveLength(7);
 });
 it('mantiene rol, entregable y brief sin conceder acciones externas',()=>{
  const rol=porRol('operations-instruction')!;
  const encargo=encargoDeRol(rol,'Módulo de inducción');
  expect(rolDeEncargo(encargo,'operations')).toBe(rol);
  expect(rolDeEncargo(encargo,'finance')).toBeUndefined();
  expect(rolDeEncargo('Texto sin rol\n'+encargo,'operations')).toBeUndefined();
  expect(encargo).toContain('No publiques, envíes, gastes');
  expect(entregablesDeRol(rol,'Ficha práctica')).toContain('Ficha práctica');
  expect(()=>encargoDeRol(rol,' ')).toThrow();
 });
 it('cuenta solo encargos vinculados al rol, no revisiones o tareas heredadas',()=>{
  const rol=porRol('growth-proposals')!;
  const tareas=[{id:'a',departamento:'growth',objetivo:encargoDeRol(rol,'Propuesta')},{id:'b',departamento:'growth',objetivo:'Revisar propuesta'},{id:'c',departamento:'creative',objetivo:encargoDeRol(rol,'Otro')} ] as Tarea[];
  expect(tareasDeRol(rol,tareas).map(t=>t.id)).toEqual(['a']);
 });
});

