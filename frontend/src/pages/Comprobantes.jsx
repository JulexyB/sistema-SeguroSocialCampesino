import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Table, Input, DatePicker, Select, Button, Empty, Tooltip, Modal, Form, Alert, message } from 'antd';
import {
  FileTextOutlined, SearchOutlined, PrinterOutlined, DollarOutlined,
  CalendarOutlined, StopOutlined, FileExcelOutlined, AuditOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { getComprobantes, abrirRecibo, anularComprobante, abrirCierreCaja } from '../services/servicios.js';
import { useAuth } from '../context/AuthContext.jsx';
import { exportarExcel } from '../utils.js';
import Layout from '../components/Layout.jsx';
import { PageHeader, StatCard, StatGrid, Pill, Person, Money, ModalTitle } from '../components/ui.jsx';
import { money, formatFecha } from '../theme.js';

const { RangePicker } = DatePicker;

const formaTone = { Efectivo: 'success', Transferencia: 'violet', Deposito: 'primary' };

export default function Comprobantes() {
  const [lista, setLista]       = useState([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [rango, setRango]       = useState(null);
  const [forma, setForma]       = useState();
  const [anulando, setAnulando] = useState(null);
  const [cierre, setCierre]     = useState(null); // fecha elegida para el cierre de caja
  const [guardando, setGuardando] = useState(false);
  const [formAnular] = Form.useForm();
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const esDirectiva = usuario?.rol === 'Directiva';

  useEffect(() => {
    const t = setTimeout(cargar, 300); // espera a que termine de escribir
    return () => clearTimeout(t);
  }, [busqueda, rango, forma]);

  async function cargar() {
    setCargando(true);
    try {
      const { data } = await getComprobantes({
        q: busqueda || undefined,
        desde: rango?.[0]?.format('YYYY-MM-DD'),
        hasta: rango?.[1]?.format('YYYY-MM-DD'),
        forma_pago: forma,
      });
      setLista(data);
    } finally {
      setCargando(false);
    }
  }

  const activos = lista.filter((c) => c.estado === 'Activo');
  const total = activos.reduce((a, c) => a + parseFloat(c.monto_total || 0), 0);
  const hoy = dayjs().format('YYYY-MM-DD');
  const deHoy = activos.filter((c) => c.fecha_pago === hoy);

  const columnas = [
    {
      title: 'Comprobante', dataIndex: 'numero_comprobante', key: 'numero_comprobante',
      render: (v, r) => (
        <div>
          <div className="num" style={{ fontWeight: 700 }}>{v}</div>
          <div style={{ fontSize: 12, color: '#94A3B8' }}>{formatFecha(r.fecha_pago)}{r.hora ? ` · ${r.hora}` : ''}</div>
        </div>
      ),
    },
    {
      title: 'Socio', dataIndex: 'nombres_completos', key: 'socio',
      render: (v, r) => (
        <div className="link-socio" onClick={(e) => { e.stopPropagation(); navigate(`/socios/${r.id_socio}`); }}>
          <Person name={v} sub={`${r.cedula ? `C.I. ${r.cedula}` : 'Sin cédula'}`} seed={r.id_socio} />
        </div>
      ),
    },
    { title: 'Períodos', dataIndex: 'periodos', key: 'periodos', responsive: ['lg'], render: (v) => <span style={{ color: '#475569' }}>{v}</span> },
    {
      title: 'Forma de pago', dataIndex: 'forma_pago', key: 'forma_pago', responsive: ['md'],
      render: (v) => <Pill tone={formaTone[v] || 'neutral'} dot={false}>{v === 'Deposito' ? 'Depósito' : v}</Pill>,
    },
    { title: 'Registrado por', dataIndex: 'registrado_por', key: 'registrado_por', responsive: ['xl'], render: (v) => <span style={{ color: '#64748B', fontSize: 13 }}>{v || '—'}</span> },
    {
      title: 'Total', dataIndex: 'monto_total', key: 'monto_total', align: 'right',
      render: (v, r) => (r.estado === 'Activo'
        ? <Money value={v} tone="success" />
        : <span className="num" style={{ color: '#94A3B8', textDecoration: 'line-through' }}>{money(v)}</span>),
    },
    {
      title: 'Estado', dataIndex: 'estado', key: 'estado', responsive: ['sm'],
      render: (v, r) => (r.estado === 'Anulado'
        ? (
          <Tooltip title={<span>Anulado {r.fecha_anulacion ? `el ${r.fecha_anulacion}` : ''}{r.anulado_por ? ` por ${r.anulado_por}` : ''}<br />Motivo: {r.motivo_anulacion}</span>}>
            <span><Pill estado={v} /></span>
          </Tooltip>
        )
        : <Pill estado={v} />),
    },
    {
      title: '', key: 'pdf', align: 'right', width: esDirectiva ? 170 : 120,
      render: (_, r) => (
        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }} onClick={(e) => e.stopPropagation()}>
          <Tooltip title="Abrir para imprimir o descargar">
            <Button icon={<PrinterOutlined />} onClick={() => abrirRecibo(r.id)}>Recibo</Button>
          </Tooltip>
          {esDirectiva && r.estado === 'Activo' && (
            <Tooltip title="Anular recibo">
              <Button danger type="text" icon={<StopOutlined />} onClick={() => { formAnular.resetFields(); setAnulando(r); }} />
            </Tooltip>
          )}
        </div>
      ),
    },
  ];

  async function confirmarAnulacion({ motivo }) {
    setGuardando(true);
    try {
      const { data } = await anularComprobante(anulando.id, motivo);
      message.success(data.mensaje);
      setAnulando(null);
      cargar();
    } catch (err) {
      const errores = err.response?.data?.errors;
      message.error(errores ? Object.values(errores)[0][0] : (err.response?.data?.mensaje || 'No se pudo anular'));
    } finally {
      setGuardando(false);
    }
  }

  function exportar() {
    exportarExcel('recibos', [
      { titulo: 'Recibo', valor: (c) => c.numero_comprobante },
      { titulo: 'Fecha', valor: (c) => c.fecha_pago },
      { titulo: 'Hora', valor: (c) => c.hora },
      { titulo: 'Cédula', valor: (c) => c.cedula },
      { titulo: 'Socio', valor: (c) => c.nombres_completos },
      { titulo: 'Períodos', valor: (c) => c.periodos },
      { titulo: 'Forma de pago', valor: (c) => (c.forma_pago === 'Deposito' ? 'Depósito' : c.forma_pago) },
      { titulo: 'Monto', valor: (c) => Number(c.monto_total).toFixed(2) },
      { titulo: 'Estado', valor: (c) => c.estado },
      { titulo: 'Registrado por', valor: (c) => c.registrado_por },
      { titulo: 'Motivo de anulación', valor: (c) => c.motivo_anulacion },
    ], lista);
  }

  return (
    <Layout>
      <PageHeader
        eyebrow={<><FileTextOutlined /> Respaldo</>}
        title="Comprobantes emitidos"
        subtitle="Historial de todos los recibos de pago. Puedes reimprimir cualquiera en cualquier momento."
        actions={<>
          <Button icon={<FileExcelOutlined />} onClick={exportar}>Exportar</Button>
          <Button type="primary" icon={<AuditOutlined />} onClick={() => setCierre(dayjs())}>Cierre de caja</Button>
        </>}
      />

      <StatGrid>
        <StatCard featured label="Total recaudado" value={money(total)} icon={<DollarOutlined />} loading={cargando}
          hint={rango ? 'En el rango seleccionado' : 'Todos los registros'} />
        <StatCard label="Comprobantes" value={activos.length} icon={<FileTextOutlined />} tone="primary" loading={cargando} />
        <StatCard label="Emitidos hoy" value={deHoy.length} icon={<CalendarOutlined />} tone="violet" loading={cargando}
          hint={money(deHoy.reduce((a, c) => a + parseFloat(c.monto_total || 0), 0))} />
      </StatGrid>

      <div className="toolbar">
        <Input
          className="grow"
          placeholder="Buscar por N° de comprobante, nombre o cédula…"
          prefix={<SearchOutlined style={{ color: '#94A3B8' }} />}
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          allowClear
        />
        <RangePicker value={rango} onChange={setRango} format="DD/MM/YYYY" placeholder={['Desde', 'Hasta']} />
        <Select
          value={forma}
          onChange={setForma}
          allowClear
          placeholder="Forma de pago"
          style={{ width: 170 }}
          options={[
            { value: 'Efectivo', label: 'Efectivo' },
            { value: 'Transferencia', label: 'Transferencia' },
            { value: 'Deposito', label: 'Depósito' },
          ]}
        />
      </div>

      <Card className="table-card">
        <Table
          columns={columnas}
          dataSource={lista}
          rowKey="id"
          loading={cargando}
          pagination={{ pageSize: 15, showTotal: (t) => `${t} comprobantes`, showSizeChanger: false }}
          locale={{ emptyText: <Empty description="No hay comprobantes con esos filtros" /> }}
        />
      </Card>

      {/* Anular recibo (solo Directiva) */}
      <Modal
        title={<ModalTitle icon={<StopOutlined />} tone="danger" title="Anular recibo" sub={anulando && `${anulando.numero_comprobante} · ${anulando.nombres_completos}`} />}
        open={!!anulando}
        onCancel={() => setAnulando(null)}
        onOk={() => formAnular.submit()}
        okText="Anular recibo"
        okButtonProps={{ danger: true }}
        cancelText="Cancelar"
        confirmLoading={guardando}
      >
        {anulando && (
          <Alert
            type="warning" showIcon style={{ margin: '16px 0', borderRadius: 12 }}
            title={`Se anulará el recibo por ${money(anulando.monto_total)}`}
            description={`Las cuotas que pagó (${anulando.periodos}) volverán a quedar pendientes y el socio recibirá un aviso. El recibo se conserva marcado como ANULADO para la auditoría.`}
          />
        )}
        <Form form={formAnular} layout="vertical" onFinish={confirmarAnulacion}>
          <Form.Item name="motivo" label="Motivo de la anulación" rules={[{ required: true, min: 5, message: 'Explica brevemente el motivo (mínimo 5 caracteres)' }]}>
            <Input.TextArea rows={3} maxLength={300} showCount placeholder="Ej: Se registró el pago a un socio equivocado" />
          </Form.Item>
        </Form>
      </Modal>

      {/* Cierre de caja */}
      <Modal
        title={<ModalTitle icon={<AuditOutlined />} title="Cierre de caja" sub="Resumen imprimible de lo cobrado en un día" />}
        open={!!cierre}
        onCancel={() => setCierre(null)}
        onOk={() => { abrirCierreCaja(cierre.format('YYYY-MM-DD')); setCierre(null); }}
        okText="Generar PDF"
        cancelText="Cancelar"
        width={420}
      >
        <div style={{ margin: '20px 0 8px', fontWeight: 600 }}>Día</div>
        <DatePicker
          value={cierre}
          onChange={(d) => setCierre(d || dayjs())}
          format="dddd DD/MM/YYYY"
          style={{ width: '100%' }}
          disabledDate={(d) => d.isAfter(dayjs(), 'day')}
          allowClear={false}
        />
        <div style={{ fontSize: 12.5, color: '#64748B', marginTop: 10 }}>
          Incluye cada recibo del día, los totales por forma de pago, los recibos anulados y espacios para el arqueo y las firmas.
        </div>
      </Modal>
    </Layout>
  );
}
