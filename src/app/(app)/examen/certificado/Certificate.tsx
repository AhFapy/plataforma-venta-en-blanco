const WORDS = "VENTA EN BLANCO · TRUD SALES · VENTAS · CONCIENCIA · COMUNICACIÓN";
const MICRO = Array(5).fill(WORDS).join(" · ");
const MICRO_V = `${Array(3).fill(WORDS).join(" · ")} · VENTA EN BLANCO`;

export type CertData = { name: string; date: Date; code: string; sample?: boolean };

export function Certificate({ name, date, code, sample }: CertData) {
  const day = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid" }).format(date);
  return (
    <article className="cert">
      <svg className="cert-art" viewBox="0 0 2970 2100" aria-hidden>
        <image href="/aguila-fondo.svg" x="1305" y="249" width="2050" height="1522" />
        {/* El marco no es una línea: es texto diminuto que da la vuelta */}
        <g className="cert-micro">
          <text x="92" y="100" textLength="2786" lengthAdjust="spacingAndGlyphs">{MICRO}</text>
          <text x="92" y="2014" textLength="2786" lengthAdjust="spacingAndGlyphs">{MICRO}</text>
          <text transform="translate(106 1972) rotate(-90)" textLength="1844" lengthAdjust="spacingAndGlyphs">{MICRO_V}</text>
          <text transform="translate(2864 126) rotate(90)" textLength="1844" lengthAdjust="spacingAndGlyphs">{MICRO_V}</text>
        </g>
      </svg>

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
