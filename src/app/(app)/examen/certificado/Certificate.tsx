import Image from "next/image";

/** Roseta de líneas finas, como la de los billetes: una sola curva girada muchas veces. */
function curve(R: number, waves: number, depth: number, inner: number) {
  const n = waves * 24;
  let d = "";
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI * 2;
    const r = R * (1 - depth + depth * Math.cos(waves * t)) * (1 - inner * Math.sin((waves / 2) * t) ** 2);
    d += `${i ? "L" : "M"}${(r * Math.cos(t)).toFixed(1)} ${(r * Math.sin(t)).toFixed(1)}`;
  }
  return `${d}Z`;
}
const OUT = curve(640, 12, 0.09, 0.12), MID = curve(500, 8, 0.16, 0.1);
const turns = (n: number, span: number) => Array.from({ length: n }, (_, i) => +((i * span) / n).toFixed(3));
const WORDS = "VENTA EN BLANCO · TRUD SALES · VENTAS · CONCIENCIA · COMUNICACIÓN";
const MICRO = Array(5).fill(WORDS).join(" · ");
const MICRO_V = `${Array(3).fill(WORDS).join(" · ")} · VENTA EN BLANCO`;

export type CertData = { name: string; date: Date; code: string; sample?: boolean };

export function Certificate({ name, date, code, sample }: CertData) {
  const day = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid" }).format(date);
  return (
    <article className="cert">
      <svg className="cert-art" viewBox="0 0 2970 2100" aria-hidden>
        {/* El marco no es una línea: es texto diminuto que da la vuelta */}
        <g className="cert-micro">
          <text x="92" y="100" textLength="2786" lengthAdjust="spacingAndGlyphs">{MICRO}</text>
          <text x="92" y="2014" textLength="2786" lengthAdjust="spacingAndGlyphs">{MICRO}</text>
          <text transform="translate(106 1972) rotate(-90)" textLength="1844" lengthAdjust="spacingAndGlyphs">{MICRO_V}</text>
          <text transform="translate(2864 126) rotate(90)" textLength="1844" lengthAdjust="spacingAndGlyphs">{MICRO_V}</text>
        </g>
        <defs><path id="cert-o" d={OUT} /><path id="cert-m" d={MID} /><path id="cert-c" d="M-262 0A262 262 0 1 1 262 0A262 262 0 1 1 -262 0" /></defs>
        <g transform="translate(2196 800) scale(.94)" fill="none">
          <g stroke="#16734b" strokeWidth="1.7" opacity=".5">{turns(20, 30).map((a) => <use key={a} href="#cert-o" transform={`rotate(${a})`} />)}</g>
          <g stroke="#0d4f33" strokeWidth="1.7" opacity=".6">{turns(16, 45).map((a) => <use key={a} href="#cert-m" transform={`rotate(${a})`} />)}</g>
          <circle r="322" fill="#0c1f15" />
          <circle r="306" stroke="#c5ff5b" strokeWidth="3" />
          <circle r="222" stroke="#c5ff5b" strokeWidth="1.6" opacity=".6" />
          <text className="cert-ring" textLength="1610" lengthAdjust="spacing"><textPath href="#cert-c">Ventas · Conciencia · Comunicación · Venta en Blanco · </textPath></text>
        </g>
      </svg>
      <span className="cert-eagle"><Image src="/isotipo.png" alt="" width={334} height={248} priority /></span>

      <div className="cert-in">
        <p className="cert-logo">Venta en <i>Blanco</i><small>by Trud Sales</small></p>
        <div>
          <p className="cert-kind">Certificado en Ventas,<br />Conciencia y Comunicación</p>
          <p className="cert-to">Trud Sales reconoce que</p>
          <h1 className={name.length > 24 ? "cert-long" : undefined}>{name}</h1>
          <p className="cert-text">ha aprobado el examen del programa Venta en Blanco: situaciones reales, análisis de llamadas, una venta de principio a fin y objeciones respondidas de viva voz.</p>
        </div>
        <footer>
          <div><span /><b>Javier Marco</b><small>CEO de Trud Sales</small></div>
          <div><span /><b>Ahmed Mirza</b><small>COO de Trud Sales</small></div>
          <div className="cert-meta"><b>{day}</b><small>Certificado n.º {code}</small></div>
        </footer>
      </div>
      {sample && <span className="cert-sample">Muestra</span>}
    </article>
  );
}
