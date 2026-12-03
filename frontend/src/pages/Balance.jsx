import { useEffect, useState } from 'react';
import { Card, Table, Select, Button, Empty, Skeleton, Segmented } from 'antd';
import {
  RiseOutlined, FallOutlined, FilePdfOutlined, BarChartOutlined,
  WalletOutlined, ExceptionOutlined, CalendarOutlined,
} from '@ant-design/icons';
import { getPeriodos, getBalance, abrirBalancePdf } from '../services/servicios.js';
import Layout from '../components/Layout.jsx';
import { PageHeader, StatCard, StatGrid, Pill, Person, Money } from '../components/ui.jsx';
import { MESES as meses, money, formatFecha, colors } from '../theme.js';

const { Option } = Select;

const formasPago = [
  { key: 'efectivo', label: 'Efectivo', color: '#15803D' },
  { key: 'transferencia', label: 'Transferencia', color: '#6D28D9' },
  { key: 'deposito', label: 'Depósito', color: '#1D4ED8' },
];

export default function Balance() {
  const [periodos, setPeriodos] = useState([]);
  const [periodoSel, setPeriodoSel] = useState('');
  const [modo, setModo] = useState('mes');                       // 'mes' | 'anio'
  const [anioSel, setAnioSel] = useState(new Date().getFullYear());
  const [balance, setBalance] = useState(null);
  const [cargando, setCargando] = useState(false);

  useEffect(() => { cargarPeriodos(); }, []);
  useEffect(() => { cargarBalance(); }, [periodoSel, modo, anioSel]); // eslint-disable-line react-hooks/exhaustive-deps

  async function cargarPeriodos() {
    const { data } = await getPeriodos();
    setPeriodos(data);
    if (data.length > 0) setPeriodoSel(String(data[0].id_periodo));
  }

  async function cargarBalance() {
    setCargando(true);
    try {
      const params = modo === 'anio' ? { anio: anioSel } : (periodoSel ? { id_periodo: periodoSel } : {});
      const { data } = await getBalance(params);
      setBalance(data);
    } finally {
      setCargando(false);
    }
  }

  function exportarPDF() {
    abrirBalancePdf(modo === 'anio' ? { anio: anioSel } : { id_periodo: periodoSel });
  }

  const r = balance?.resumen;
  const saldo = parseFloat(r?.saldo_disponible || 0);
  const ingresos = parseFloat(r?.total_ingresos || 0);
  const egresos = parseFloat(r?.total_egresos || 0);
  const pfp = r?.por_forma_pago;
  const totalPfp = formasPago.reduce((a, f) => a + parseFloat(pfp?.[f.key]?.total || 0), 0);
  const periodoActual = periodos.find((p) => String(p.id_periodo) === periodoSel);
  const maxBarra = Math.max(ingresos, egresos, 1);
  const anios = [...new Set([new Date().getFullYear(), ...periodos.map((p) => p.anio)])].sort((a, b) => b - a);
  const mensual = modo === 'anio' ? (balance?.mensual || []) : [];
  const signo = (v) => `${parseFloat(v) < 0 ? '−' : ''}${money(Math.abs(parseFloat(v || 0)))}`;
  const columnasMensual = [
    { title: 'Mes', dataIndex: 'nombre', key: 'nombre', render: (v) => <span style={{ fontWeight: 600 }}>{v}</span> },
    { title: 'Ingresos', dataIndex: 'ingresos', key: 'ingresos', align: 'right', render: (v) => <Money value={v} tone="success" strong={false} /> },
    { title: 'Egresos', dataIndex: 'egresos', key: 'egresos', align: 'right', render: (v) => <Money value={v} tone="danger" strong={false} /> },
    {
      title: 'Saldo del mes', dataIndex: 'saldo', key: 'saldo', align: 'right', responsive: ['sm'],
      render: (v) => <span className="num" style={{ color: parseFloat(v) < 0 ? colors.danger : undefined }}>{signo(v)}</span>,
    },
    {
      title: 'Acumulado', dataIndex: 'acumulado', key: 'acumulado', align: 'right',
      render: (v) => <span className="num" style={{ fontWeight: 800, color: parseFloat(v) < 0 ? colors.danger : colors.text }}>{signo(v)}</span>,
    },
  ];

  const columnasIngresos = [
    { title: 'Fecha', dataIndex: 'fecha_pago', key: 'fecha_pago', width: 120, render: formatFecha },
    { title: 'Socio', dataIndex: 'nombres_completos', key: 'nombres_completos', render: (v) => <Person name={v} /> },
    { title: 'Descripción', dataIndex: 'descripcion_rubro', key: 'descripcion_rubro', responsive: ['lg'] },
    {
      title: 'Forma de pago', dataIndex: 'forma_pago', key: 'forma_pago', responsive: ['md'],
      render: (v) => <Pill tone={v === 'Transferencia' ? 'violet' : v === 'Deposito' ? 'primary' : 'success'}>{v || 'Efectivo'}</Pill>,
    },
    { title: 'Monto', dataIndex: 'monto_cobrado', key: 'monto_cobrado', align: 'right', render: (v) => <Money value={v} tone="success" /> },
  ];

  const columnasEgresos = [
    { title: 'Fecha', dataIndex: 'fecha', key: 'fecha', width: 120, render: formatFecha },
    { title: 'Concepto', dataIndex: 'concepto', key: 'concepto', render: (v) => <span style={{ fontWeight: 600 }}>{v}</span> },
    { title: 'Responsable', dataIndex: 'responsable', key: 'responsable', responsive: ['md'], render: (v) => v || '—' },
    {
      title: 'Factura', key: 'factura', responsive: ['sm'],
      render: (_, row) => row.tiene_factura
        ? <Pill tone="success">{row.numero_factura || 'S/N'}</Pill>
        : <Pill tone="neutral">Sin factura</Pill>,
    },
    { title: 'Monto', dataIndex: 'monto', key: 'monto', align: 'right', render: (v) => <Money value={v} tone="danger" /> },
  ];

  return (
    <Layout>
      <PageHeader
        eyebrow={<><BarChartOutlined /> Finanzas</>}
        title="Balance financiero"
        subtitle={modo === 'anio' ? `Acumulado del año ${anioSel}, mes a mes`
          : periodoActual ? `Informe de ${meses[periodoActual.mes - 1]} ${periodoActual.anio}` : 'Acumulado de todos los períodos'}
        actions={<>
          <Segmented value={modo} onChange={setModo} options={[{ label: 'Por mes', value: 'mes' }, { label: 'Por año', value: 'anio' }]} />
          {modo === 'anio' ? (
            <Select value={anioSel} onChange={setAnioSel} style={{ width: 130 }} suffixIcon={<CalendarOutlined />}
              options={anios.map((a) => ({ value: a, label: `Año ${a}` }))} />
          ) : (
          <Select
            value={periodoSel || undefined}
            onChange={(val) => setPeriodoSel(val || '')}
            style={{ width: 210 }}
            allowClear
            placeholder="Todos los períodos"
            suffixIcon={<CalendarOutlined />}
          >
            {periodos.map((p) => (
              <Option key={p.id_periodo} value={String(p.id_periodo)}>
                {meses[p.mes - 1]} {p.anio}
              </Option>
            ))}
          </Select>
          )}
          <Button type="primary" icon={<FilePdfOutlined />} onClick={exportarPDF} disabled={!balance}>
            Exportar PDF
          </Button>
        </>}
      />

      <StatGrid>
        <StatCard featured label={modo === 'anio' ? `Saldo acumulado ${anioSel}` : 'Saldo disponible'} icon={<WalletOutlined />} loading={cargando}
          value={`${saldo >= 0 ? '+' : '−'}${money(Math.abs(saldo))}`}
          hint={saldo >= 0 ? 'Balance positivo' : 'Balance negativo'} />
        <StatCard label="Total ingresos" value={money(ingresos)} icon={<RiseOutlined />} tone="success" valueColor={colors.success} loading={cargando}
          hint={parseFloat(r?.total_saldos_anteriores || 0) > 0 ? `Incluye ${money(r.total_saldos_anteriores)} de saldos anteriores` : undefined} />
        <StatCard label="Total egresos" value={money(egresos)} icon={<FallOutlined />} tone="danger" valueColor={colors.danger} loading={cargando} />
        <StatCard label="Ingresos por multas" value={money(r?.total_multas)} icon={<ExceptionOutlined />} tone="warning" loading={cargando} />
      </StatGrid>

      <div className="dash-grid" style={{ marginBottom: 16 }}>
        <Card title="Ingresos vs. egresos">
          {cargando ? <Skeleton active /> : (
            <div style={{ display: 'grid', gap: 20 }}>
              {[
                { label: 'Ingresos', v: ingresos, color: '#15803D' },
                { label: 'Egresos', v: egresos, color: '#DC2626' },
              ].map((b) => (
                <div key={b.label}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                    <span style={{ fontWeight: 600 }}>{b.label}</span>
                    <span className="num" style={{ fontWeight: 700 }}>{money(b.v)}</span>
                  </div>
                  <div style={{ height: 14, borderRadius: 8, background: '#EEF1F6', overflow: 'hidden' }}>
                    <div style={{ width: `${(b.v / maxBarra) * 100}%`, height: '100%', background: b.color, borderRadius: 8, transition: 'width .6s ease' }} />
                  </div>
                </div>
              ))}
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 14, borderTop: '1px dashed #E6EAF1' }}>
                <span style={{ color: '#64748B' }}>Resultado neto</span>
                <span className="num" style={{ fontWeight: 800, fontSize: 18, color: saldo >= 0 ? colors.success : colors.danger }}>
                  {saldo >= 0 ? '+' : '−'}{money(Math.abs(saldo))}
                </span>
              </div>
            </div>
          )}
        </Card>

        <Card title="Ingresos por forma de pago">
          {cargando ? <Skeleton active /> : (
            <>
              <div style={{ display: 'flex', height: 12, borderRadius: 8, overflow: 'hidden', background: '#EEF1F6', marginBottom: 18 }}>
                {totalPfp > 0 && formasPago.map((f) => (
                  <div key={f.key} style={{ width: `${(parseFloat(pfp?.[f.key]?.total || 0) / totalPfp) * 100}%`, background: f.color }} />
                ))}
              </div>
              <div style={{ display: 'grid', gap: 10 }}>
                {formasPago.map((f) => (
                  <div key={f.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: 10, background: '#F8FAFC' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ width: 10, height: 10, borderRadius: 3, background: f.color }} />
                      <span>
                        <span style={{ fontWeight: 600, display: 'block' }}>{f.label}</span>
                        <span style={{ fontSize: 12, color: '#94A3B8' }}>{pfp?.[f.key]?.cantidad || 0} pagos</span>
                      </span>
                    </span>
                    <span className="num" style={{ fontWeight: 700 }}>{money(pfp?.[f.key]?.total)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </Card>
      </div>

      {modo === 'anio' && (
        <Card
          className="table-card"
          title={<span><CalendarOutlined style={{ color: colors.primary, marginRight: 8 }} />Mes a mes y saldo acumulado · {anioSel}</span>}
          style={{ marginBottom: 16 }}
        >
          <Table
            columns={columnasMensual}
            dataSource={mensual}
            rowKey="mes"
            loading={cargando}
            pagination={false}
            size="middle"
            locale={{ emptyText: <Empty description="Este año todavía no tiene meses transcurridos" /> }}
            summary={() => mensual.length > 0 && (
              <Table.Summary.Row>
                <Table.Summary.Cell index={0}><b>Total del año</b></Table.Summary.Cell>
                <Table.Summary.Cell index={1} align="right"><Money value={ingresos} tone="success" /></Table.Summary.Cell>
                <Table.Summary.Cell index={2} align="right"><Money value={egresos} tone="danger" /></Table.Summary.Cell>
                <Table.Summary.Cell index={3} />
                <Table.Summary.Cell index={4} align="right"><span className="num" style={{ fontWeight: 800 }}>{signo(saldo)}</span></Table.Summary.Cell>
              </Table.Summary.Row>
            )}
          />
        </Card>
      )}

      <Card
        className="table-card"
        title={<span><RiseOutlined style={{ color: colors.success, marginRight: 8 }} />Detalle de ingresos</span>}
        style={{ marginBottom: 16 }}
      >
        <Table
          columns={columnasIngresos}
          dataSource={(balance?.detalle_ingresos || []).map((x, i) => ({ ...x, _k: i }))}
          rowKey="_k"
          loading={cargando}
          pagination={{ pageSize: 8, showTotal: (t) => `${t} registros`, showSizeChanger: false }}
          locale={{ emptyText: <Empty description="Sin ingresos en este período" /> }}
        />
      </Card>

      <Card
        className="table-card"
        title={<span><FallOutlined style={{ color: colors.danger, marginRight: 8 }} />Detalle de egresos</span>}
      >
        <Table
          columns={columnasEgresos}
          dataSource={(balance?.detalle_egresos || []).map((x, i) => ({ ...x, _k: i }))}
          rowKey="_k"
          loading={cargando}
          pagination={{ pageSize: 8, showTotal: (t) => `${t} registros`, showSizeChanger: false }}
          locale={{ emptyText: <Empty description="Sin egresos registrados" /> }}
        />
      </Card>
    </Layout>
  );
}
