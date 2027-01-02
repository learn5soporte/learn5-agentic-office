import type { RolOperativo } from './roles';
import { porRol } from './roles';

export interface Equipo {
  departamento: RolOperativo['departamento'];
  id: string;
  nombre: string;
  objetivo: string;
  roles: string[];
}
const definiciones: [Equipo['departamento'],string,string,string,string[]][] = [
  [
    "strategy",
    "strategy-direction",
    " Dirección estratégica",
    "Objetivos, prioridades y riesgos.",
    [
      "strategy-planning",
      "strategy-research",
      "strategy-coordination"
    ]
  ],
  [
    "growth",
    "growth-commercial",
    "Desarrollo comercial",
    "Oportunidades, propuestas y seguimiento B2B.",
    [
      "growth-research",
      "growth-proposals",
      "growth-followup"
    ]
  ],
  [
    "creative",
    "creative-design-studio",
    "Graphic Design Studio",
    "Marca, dirección de arte y diseño gráfico.",
    [
      "creative-brand",
      "creative-design"
    ]
  ],
  [
    "creative",
    "creative-marketing-studio",
    "Marketing & Content",
    "Copy, redes, campañas y medición.",
    [
      "creative-copy",
      "creative-social",
      "creative-analytics"
    ]
  ],
  [
    "operations",
    "operations-delivery",
    "Gestión de proyectos y clientes",
    "Alcance, coordinación y entregas.",
    [
      "operations-project"
    ]
  ],
  [
    "operations",
    "operations-instructional",
    "Instructional Design Studio",
    "Diseño pedagógico, autoría y evaluación.",
    [
      "operations-instruction",
      "operations-content",
      "operations-qa"
    ]
  ],
  [
    "operations",
    "operations-production",
    "Learning Production Studio",
    "Diseño visual educativo, multimedia e integración Moodle.",
    [
      "operations-visual",
      "operations-media",
      "operations-lms"
    ]
  ],
  [
    "innovation",
    "innovation-products",
    "Product & Research Lab",
    "Investigación y prototipos.",
    [
      "innovation-product",
      "innovation-research"
    ]
  ],
  [
    "innovation",
    "innovation-academy-team",
    "Learn5 Academy",
    "Diseño de oferta formativa y productos de aprendizaje.",
    [
      "innovation-academy"
    ]
  ],
  [
    "finance",
    "finance-control",
    "Administración y control financiero",
    "Costos, márgenes y seguimiento administrativo.",
    [
      "finance-costs",
      "finance-admin"
    ]
  ],
  [
    "tech",
    "tech-engineering-team",
    "Engineering & Automation",
    "Software, integraciones, automatización y calidad.",
    [
      "tech-engineering",
      "tech-integrations",
      "tech-quality"
    ]
  ]
];
export const EQUIPOS: Equipo[] = definiciones.map(([departamento,id,nombre,objetivo,roles]) => ({departamento,id,nombre:nombre.trim(),objetivo,roles}));
export const equiposDe = (departamento: string) => EQUIPOS.filter(e => e.departamento === departamento);
export function rolesDelEquipo(equipo: Equipo) {
  return equipo.roles.map(porRol).filter((r): r is RolOperativo => !!r && r.departamento === equipo.departamento);
}
export const urlRol = (rol: RolOperativo) => '/trabajo?departamento='+rol.departamento+'&rol='+rol.id;
export const urlProduccion = '/trabajo?departamento=operations&plantilla=produccion';
