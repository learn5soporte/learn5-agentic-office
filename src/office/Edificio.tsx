/* Arte del edificio · SVG autoral, sin texto ni UI incrustada.
   PLACEHOLDER REEMPLAZABLE: cuando exista office-base.webp (brief §09), se
   sustituye este componente por la imagen y los hotspots siguen igual, porque
   están definidos en porcentajes sobre el mismo encuadre 1200×800. */
export const SALAS_PX = {
  strategy:   { x: 330, y: 120, w: 540, h: 124 },
  growth:     { x: 150, y: 264, w: 372, h: 124 },
  creative:   { x: 678, y: 264, w: 372, h: 124 },
  operations: { x: 150, y: 412, w: 372, h: 124 },
  innovation: { x: 678, y: 412, w: 372, h: 124 },
  finance:    { x: 150, y: 560, w: 372, h: 104 },
  tech:       { x: 678, y: 560, w: 372, h: 104 },
  lobby:      { x: 420, y: 676, w: 360, h: 88 },
} as const;

const COLORES: Record<string, string> = {
  strategy: '#7968B5', growth: '#35977E', creative: '#C16C9D', operations: '#5288BD',
  innovation: '#D5A04E', tech: '#329CA6', finance: '#6979AE', lobby: '#0E7490',
};

function Sala({ k }: { k: keyof typeof SALAS_PX }) {
  const s = SALAS_PX[k];
  const c = COLORES[k];
  const filas = Math.max(3, Math.round(s.w / 92));
  return (
    <g>
      {/* cristal */}
      <rect x={s.x} y={s.y} width={s.w} height={s.h} rx="14" fill="url(#cristal)" />
      <rect x={s.x} y={s.y} width={s.w} height={s.h} rx="14" fill="none" stroke="#B9D7E4" strokeWidth="2" />
      {/* interior: mobiliario insinuado en madera clara */}
      <rect x={s.x + 16} y={s.y + s.h - 34} width={s.w - 32} height="18" rx="7" fill="#E6D3B8" />
      {Array.from({ length: filas }).map((_, i) => (
        <g key={i} opacity="0.9">
          <rect x={s.x + 26 + i * ((s.w - 52) / filas)} y={s.y + s.h - 58} width="30" height="22" rx="5" fill="#FFFFFF" opacity=".85" />
          <circle cx={s.x + 41 + i * ((s.w - 52) / filas)} cy={s.y + s.h - 70} r="7" fill={c} opacity=".55" />
        </g>
      ))}
      {/* acento de color del departamento */}
      <rect x={s.x} y={s.y} width={s.w} height="7" rx="3.5" fill={c} opacity=".85" />
      {/* vegetación */}
      <g fill="#6FAE7E" opacity=".9">
        <ellipse cx={s.x + 14} cy={s.y + s.h - 20} rx="11" ry="15" />
        <ellipse cx={s.x + s.w - 14} cy={s.y + s.h - 20} rx="11" ry="15" />
      </g>
    </g>
  );
}

export function Edificio() {
  return (
    <svg viewBox="0 0 1200 800" width="100%" height="100%" role="presentation" focusable="false">
      <defs>
        <linearGradient id="cielo" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#CFE7F5" /><stop offset="1" stopColor="#EAF4F8" />
        </linearGradient>
        <linearGradient id="cristal" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F2FAFD" /><stop offset="1" stopColor="#D3E9F2" />
        </linearGradient>
        <linearGradient id="losa" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F0E3CE" /><stop offset="1" stopColor="#DCC7A8" />
        </linearGradient>
        <linearGradient id="suelo" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#E8EFF2" /><stop offset="1" stopColor="#D5E2E8" />
        </linearGradient>
      </defs>

      {/* cielo y ciudad */}
      <rect width="1200" height="800" fill="url(#cielo)" />
      <g fill="#C3D8E4" opacity=".75">
        <rect x="40" y="300" width="34" height="200" rx="5" /><rect x="84" y="340" width="26" height="160" rx="5" />
        <rect x="1096" y="280" width="36" height="220" rx="5" /><rect x="1146" y="330" width="26" height="170" rx="5" />
        <rect x="0" y="360" width="28" height="140" rx="5" />
      </g>
      <circle cx="980" cy="130" r="54" fill="#FFF6DF" opacity=".75" />

      {/* arco del edificio */}
      <path d="M96 772 V 400 A 504 504 0 0 1 1104 400 V 772 Z" fill="#FFFFFF" opacity=".92" />
      <path d="M96 772 V 400 A 504 504 0 0 1 1104 400 V 772 Z" fill="none" stroke="#C4D8E2" strokeWidth="3" />

      {/* losas de forjado */}
      {[248, 396, 544, 668].map((y) => (
        <rect key={y} x="112" y={y} width="976" height="14" rx="7" fill="url(#losa)" />
      ))}

      {/* atrio central con el motivo del infinito */}
      <rect x="534" y="264" width="132" height="400" rx="18" fill="#F7FBFD" opacity=".95" />
      <rect x="534" y="264" width="132" height="400" rx="18" fill="none" stroke="#CFE2EB" strokeWidth="2" />
      <g transform="translate(600 470)" opacity=".5">
        <path d="M-44 0 a22 22 0 1 1 44 0 a22 22 0 1 0 44 0 a22 22 0 1 0 -44 0 a22 22 0 1 1 -44 0 z"
              fill="none" stroke="#00B5C5" strokeWidth="7" strokeLinecap="round" />
      </g>
      <g fill="#6FAE7E" opacity=".85">
        <ellipse cx="560" cy="640" rx="14" ry="20" /><ellipse cx="640" cy="644" rx="12" ry="17" />
      </g>

      {/* salas */}
      {(Object.keys(SALAS_PX) as (keyof typeof SALAS_PX)[]).map((k) => <Sala key={k} k={k} />)}

      {/* recepción */}
      <path d="M420 764 h360 v8 h-360 z" fill="#C9B291" />
      <rect x="470" y="700" width="260" height="10" rx="5" fill="#E6D3B8" />

      {/* suelo y palmeras */}
      <rect x="0" y="772" width="1200" height="28" fill="url(#suelo)" />
      <g stroke="#7A5C3E" strokeWidth="7" strokeLinecap="round" fill="none">
        <path d="M60 772 q-6 -70 10 -120" /><path d="M1140 772 q6 -70 -10 -120" />
      </g>
      <g fill="#5F9E70" opacity=".95">
        <ellipse cx="70" cy="640" rx="46" ry="15" transform="rotate(-18 70 640)" />
        <ellipse cx="70" cy="648" rx="44" ry="14" transform="rotate(16 70 648)" />
        <ellipse cx="1130" cy="640" rx="46" ry="15" transform="rotate(18 1130 640)" />
        <ellipse cx="1130" cy="648" rx="44" ry="14" transform="rotate(-16 1130 648)" />
      </g>
    </svg>
  );
}
