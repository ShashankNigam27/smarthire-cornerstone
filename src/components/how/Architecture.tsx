// The system at a glance: three programs and a database. Dashes travel along each line in the direction the data moves.

function Arrow({ d, reverse = false, slow = false }: { d: string; reverse?: boolean; slow?: boolean }) {
  return <path d={d} fill="none" className={`stroke-gold ${slow ? 'flow-slow' : 'flow'}`} strokeWidth={2} strokeLinecap="round" style={reverse ? { animationDirection: 'reverse' } : undefined} markerEnd="url(#arrowhead)" />
}

function Node({ x, y, w, h, title, sub, lines }: { x: number; y: number; w: number; h: number; title: string; sub: string; lines?: string[] }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={8} className="fill-white stroke-line" strokeWidth={1.25} />
      <text x={x + 16} y={y + 28} className="fill-navy" fontSize={15} fontWeight={600}>
        {title}
      </text>
      <text x={x + 16} y={y + 48} className="fill-faint" fontSize={12}>
        {sub}
      </text>
      {lines?.map((l, i) => (
        <text key={l} x={x + 16} y={y + 74 + i * 17} className="fill-muted" fontSize={12}>
          {l}
        </text>
      ))}
    </g>
  )
}

const ML_STAGES = [
  { n: '1', title: 'Read', sub: 'PyMuPDF · python-docx · RapidOCR' },
  { n: '2', title: 'Understand', sub: 'rules for jobs, degrees, contact' },
  { n: '3', title: 'Redact', sub: 'blind screening only' },
  { n: '4', title: 'Score', sub: 'spaCy skills · TF-IDF · SBERT' },
]

export default function Architecture() {
  return (
    <div className="overflow-x-auto">
      <svg viewBox="0 0 980 440" role="img" aria-label="SmartHire architecture: the browser talks to an API server, which stores data in MongoDB and sends each résumé to a Python ML service for reading and scoring." className="mx-auto h-auto w-full min-w-[720px]">
        <defs>
          <marker id="arrowhead" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" className="fill-gold" />
          </marker>
        </defs>

        {/* browser */}
        <Node x={10} y={150} w={190} h={130} title="Your browser" sub="React + TypeScript" lines={['upload · ranking', 'weights · compare', 'export CSV / PDF']} />

        {/* api */}
        <Node x={290} y={150} w={200} h={130} title="API server" sub="Node.js + Express" lines={['login and roles', 'queue (2 at a time)', 'score maths · audit log']} />

        {/* database */}
        <g>
          <rect x={290} y={340} width={200} height={80} rx={8} className="fill-paper stroke-line" strokeWidth={1.25} />
          <text x={306} y={368} className="fill-navy" fontSize={15} fontWeight={600}>
            MongoDB Atlas
          </text>
          <text x={306} y={388} className="fill-faint" fontSize={12}>
            users · jobs · résumés
          </text>
          <text x={306} y={405} className="fill-faint" fontSize={12}>
            scores · audit log
          </text>
        </g>

        {/* ml service */}
        <g>
          <rect x={590} y={20} width={380} height={400} rx={10} className="fill-ok-tint stroke-ok" strokeWidth={1.25} strokeOpacity={0.35} />
          <text x={610} y={50} className="fill-navy" fontSize={15} fontWeight={600}>
            ML service
          </text>
          <text x={610} y={69} className="fill-faint" fontSize={12}>
            Python 3.11 + FastAPI
          </text>
          {ML_STAGES.map((s, i) => (
            <g key={s.n}>
              <rect x={610} y={90 + i * 80} width={340} height={58} rx={8} className="fill-white stroke-line" strokeWidth={1.25} />
              <circle cx={638} cy={119 + i * 80} r={13} className="fill-navy" />
              <text x={638} y={124 + i * 80} textAnchor="middle" className="fill-white" fontSize={12} fontWeight={600}>
                {s.n}
              </text>
              <text x={664} y={115 + i * 80} className="fill-navy" fontSize={14} fontWeight={600}>
                {s.title}
              </text>
              <text x={664} y={134 + i * 80} className="fill-faint" fontSize={12}>
                {s.sub}
              </text>
              {i < ML_STAGES.length - 1 && <path d={`M780 ${148 + i * 80} L780 ${170 + i * 80}`} className="stroke-gold flow" strokeWidth={2} fill="none" markerEnd="url(#arrowhead)" />}
            </g>
          ))}
        </g>

        {/* arrows: browser <-> api */}
        <Arrow d="M200 195 L286 195" />
        <Arrow d="M286 240 L204 240" reverse />
        <text x={243} y={183} textAnchor="middle" className="fill-faint" fontSize={11}>
          files
        </text>
        <text x={243} y={262} textAnchor="middle" className="fill-faint" fontSize={11}>
          ranking
        </text>

        {/* api <-> db */}
        <Arrow d="M370 280 L370 336" slow />
        <Arrow d="M410 336 L410 284" reverse slow />

        {/* api <-> ml */}
        <Arrow d="M490 195 L586 195" />
        <Arrow d="M586 240 L494 240" reverse />
        <text x={538} y={183} textAnchor="middle" className="fill-faint" fontSize={11}>
          file + job
        </text>
        <text x={538} y={262} textAnchor="middle" className="fill-faint" fontSize={11}>
          part scores
        </text>
      </svg>
    </div>
  )
}
