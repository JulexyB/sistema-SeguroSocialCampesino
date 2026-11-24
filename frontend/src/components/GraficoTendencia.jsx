import { useEffect, useRef, useState } from 'react';
import { Segmented, Table, Empty } from 'antd';
import { MESES, money } from '../theme.js';

const ALTO = 260;
const M = { top: 16, right: 12, bottom: 30, left: 56 };
const ANCHO_BARRA = 18; // ≤ 24 px
const SEPARACION = 2;   // espacio entre las dos barras de un mes

// Escala "bonita" para el eje Y
function ticksBonitos(max) {
  if (max <= 0) return [0, 1];
  const paso0 = max / 4;
  const mag = 10 ** Math.floor(Math.log10(paso0));
  const paso = [1, 2, 2.5, 5, 10].map((x) => x * mag).find((p) => p >= paso0) || paso0;
  const tope = Math.ceil(max / paso) * paso;
  const ticks = [];
  for (let v = 0; v <= tope + 1e-9; v += paso) ticks.push(+v.toFixed(2));
  return ticks;
}

// Columna con extremo redondeado arriba y base recta
function columna(x, y, w, h) {
  if (h <= 0) return '';
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
}

/** Ingresos vs. egresos por mes (barras agrupadas, un solo eje en dólares) */
export default function GraficoTendencia({ datos = [] }) {
  const ref = useRef(null);
  const [ancho, setAncho] = useState(600);
  const [hover, setHover] = useState(null);
  const [vista, setVista] = useState('grafico');
  const hayDatos = datos.some((d) => d.ingresos > 0 || d.egresos > 0);

  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setAncho(Math.max(280, e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, [vista, hayDatos]);
  const max = Math.max(0, ...datos.flatMap((d) => [d.ingresos, d.egresos]));
  const ticks = ticksBonitos(max);
  const tope = ticks[ticks.length - 1] || 1;
  const w = ancho - M.left - M.right;
  const h = ALTO - M.top - M.bottom;
  const banda = w / Math.max(1, datos.length);
  const barra = Math.min(ANCHO_BARRA, (banda - 10) / 2);
  const y = (v) => M.top + h - (v / tope) * h;
  const etiquetaMes = (d, i) => (i === 0 || d.mes === 1 ? `${MESES[d.mes - 1].slice(0, 3)} ${String(d.anio).slice(2)}` : MESES[d.mes - 1].slice(0, 3));
  const mostrarCada = ancho < 520 ? 2 : 1;

  const tabla = (
    <Table
      size="small"
      pagination={false}
      rowKey="clave"
      dataSource={[...datos].reverse()}
      columns={[
        { title: 'Mes', key: 'm', render: (_, d) => `${MESES[d.mes - 1]} ${d.anio}` },
        { title: 'Ingresos', dataIndex: 'ingresos', align: 'right', render: money },
        { title: 'Egresos', dataIndex: 'egresos', align: 'right', render: money },
        { title: 'Resultado', key: 'n', align: 'right', render: (_, d) => <b>{money(d.ingresos - d.egresos)}</b> },
      ]}
    />
  );

  return (
    <div className="viz-root">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
        <div className="viz-legend" aria-hidden={vista !== 'grafico'}>
          <span><i style={{ background: 'var(--series-1)' }} />Ingresos</span>
          <span><i style={{ background: 'var(--series-2)' }} />Egresos</span>
        </div>
        <Segmented size="small" value={vista} onChange={setVista} options={[{ label: 'Gráfico', value: 'grafico' }, { label: 'Tabla', value: 'tabla' }]} />
      </div>

      {vista === 'tabla' ? tabla : !hayDatos ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Aún no hay movimientos en este período" style={{ padding: '48px 0' }} />
      ) : (
        <div ref={ref} style={{ position: 'relative' }} onMouseLeave={() => setHover(null)}>
          <svg width={ancho} height={ALTO} role="img" aria-label="Ingresos y egresos por mes">
            {/* Cuadrícula y eje Y */}
            {ticks.map((t) => (
              <g key={t}>
                <line x1={M.left} x2={ancho - M.right} y1={y(t)} y2={y(t)} stroke="var(--grid)" strokeWidth={t === 0 ? 1.5 : 1} />
                <text x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize="11" fill="var(--axis)">
                  ${t.toLocaleString('es-EC')}
                </text>
              </g>
            ))}

            {datos.map((d, i) => {
              const cx = M.left + banda * i + banda / 2;
              const x1 = cx - barra - SEPARACION / 2;
              const x2 = cx + SEPARACION / 2;
              const activo = hover?.i === i;
              return (
                <g key={d.clave} opacity={hover && !activo ? 0.45 : 1}>
                  <path d={columna(x1, y(d.ingresos), barra, y(0) - y(d.ingresos))} fill="var(--series-1)" />
                  <path d={columna(x2, y(d.egresos), barra, y(0) - y(d.egresos))} fill="var(--series-2)" />
                  {i % mostrarCada === 0 && (
                    <text x={cx} y={ALTO - 10} textAnchor="middle" fontSize="11" fill={activo ? '#0F172A' : 'var(--axis)'} fontWeight={activo ? 700 : 400}>
                      {etiquetaMes(d, i)}
                    </text>
                  )}
                  {/* Zona de hover más grande que las barras */}
                  <rect
                    x={M.left + banda * i} y={M.top} width={banda} height={h}
                    fill="transparent"
                    onMouseEnter={() => setHover({ i, x: cx, y: y(Math.max(d.ingresos, d.egresos)) })}
                  />
                </g>
              );
            })}
          </svg>

          {hover && (() => {
            const d = datos[hover.i];
            const neto = d.ingresos - d.egresos;
            return (
              <div className="viz-tooltip" style={{ left: Math.min(Math.max(hover.x, 90), ancho - 90), top: Math.max(hover.y, 70) }}>
                <b>{MESES[d.mes - 1]} {d.anio}</b>
                <div className="fila"><span><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: 'var(--series-1)', marginRight: 6 }} />Ingresos</span><b>{money(d.ingresos)}</b></div>
                <div className="fila"><span><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: 'var(--series-2)', marginRight: 6 }} />Egresos</span><b>{money(d.egresos)}</b></div>
                <div className="fila" style={{ borderTop: '1px solid rgba(255,255,255,0.15)', paddingTop: 4 }}><span>Resultado</span><b>{neto < 0 ? '−' : ''}{money(Math.abs(neto))}</b></div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
