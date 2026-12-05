import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Card, Button, Table, Modal, Form, Input, DatePicker, TimePicker, Segmented, Switch, Empty, Alert, message,
} from 'antd';
import {
  CalendarOutlined, PlusOutlined, TeamOutlined, CheckCircleOutlined, WarningOutlined, RightOutlined,
  EnvironmentOutlined, DollarOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { getReuniones, crearReunion } from '../services/servicios.js';
import Layout from '../components/Layout.jsx';
import { PageHeader, StatCard, StatGrid, Pill, ModalTitle } from '../components/ui.jsx';
import { money, formatFecha } from '../theme.js';

const TONO_ESTADO = { Programada: 'primary', Realizada: 'success', Cancelada: 'neutral' };

export default function Reuniones() {
  const navigate = useNavigate();
  const [datos, setDatos] = useState({ reuniones: [], socios_activos: 0, multas_categoria: [] });
  const [cargando, setCargando] = useState(true);
  const [modal, setModal] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [form] = Form.useForm();

  useEffect(() => { cargar(); }, []);

  async function cargar() {
    setCargando(true);
    try { setDatos((await getReuniones()).data); } finally { setCargando(false); }
  }

  async function guardar(v) {
    setGuardando(true);
    try {
      const { data } = await crearReunion({
        ...v,
        fecha: v.fecha.format('YYYY-MM-DD'),
        hora: v.hora ? v.hora.format('HH:mm') : null,
      });
      message.success(data.mensaje);
      setModal(false);
      navigate(`/reuniones/${data.reunion.id}`);
    } catch (err) {
      const errores = err.response?.data?.errors;
      message.error(errores ? Object.values(errores)[0][0] : (err.response?.data?.mensaje || 'No se pudo crear la reunión'));
    } finally {
      setGuardando(false);
    }
  }

  const r = datos.reuniones;
  const realizadas = r.filter((x) => x.estado === 'Realizada');
  const proxima = r.filter((x) => x.estado === 'Programada').sort((a, b) => a.fecha.localeCompare(b.fecha))[0];
  const asistenciaProm = realizadas.length
    ? Math.round(realizadas.reduce((a, x) => a + (x.presentes / Math.max(1, x.presentes + x.ausentes + x.justificados)), 0) / realizadas.length * 100)
    : null;
  const multasTotal = r.reduce((a, x) => a + Number(x.multas || 0), 0);
  const multasCat = datos.multas_categoria || [];
  const textoMultas = multasCat.map((c) => `${money(c.multa)} (${c.nombre_categoria})`).join(' · ');

  const columnas = [
    {
      title: 'Reunión', key: 't',
      render: (_, x) => (
        <div>
          <div style={{ fontWeight: 700 }}>{x.titulo}</div>
          <div style={{ fontSize: 12.5, color: '#64748B' }}>
            {x.tipo} · {formatFecha(x.fecha)}{x.hora ? ` · ${x.hora}` : ''}{x.lugar ? ` · ${x.lugar}` : ''}
          </div>
        </div>
      ),
    },
    { title: 'Estado', dataIndex: 'estado', key: 'e', render: (v) => <Pill tone={TONO_ESTADO[v]}>{v}</Pill> },
    {
      title: 'Asistencia', key: 'a', responsive: ['md'],
      render: (_, x) => (x.estado === 'Realizada' || x.presentes + x.ausentes + x.justificados > 0
        ? <span style={{ fontSize: 13 }}><b style={{ color: '#15803D' }}>{x.presentes}</b> presentes · <b style={{ color: '#B91C1C' }}>{x.ausentes}</b> ausentes · {x.justificados} justif.</span>
        : <span style={{ color: '#94A3B8' }}>Sin tomar</span>),
    },
    {
      title: 'Multas', key: 'm', align: 'right', responsive: ['lg'],
      render: (_, x) => (x.estado === 'Realizada'
        ? (x.multas ? <span>{x.multas} · {money(x.multas_total)}</span> : <span style={{ color: '#94A3B8' }}>Ninguna</span>)
        : <span style={{ color: '#CBD5E1' }}>—</span>),
    },
    { title: '', key: 'ir', align: 'right', width: 50, render: () => <RightOutlined style={{ color: '#94A3B8' }} /> },
  ];

  return (
    <Layout>
      <PageHeader
        eyebrow={<><TeamOutlined /> Gestión</>}
        title="Reuniones y asistencia"
        subtitle="Programa asambleas, reuniones y mingas, toma asistencia y aplica las multas por inasistencia."
        actions={<Button type="primary" icon={<PlusOutlined />} onClick={() => {
          form.resetFields();
          form.setFieldsValue({ tipo: 'Asamblea', fecha: dayjs().add(7, 'day'), convocar: true });
          setModal(true);
        }}>Nueva reunión</Button>}
      />

      {!cargando && !multasCat.length && (
        <Alert
          type="warning" showIcon style={{ marginBottom: 16, borderRadius: 12 }}
          title="Ninguna categoría tiene multa por inasistencia"
          description="La Directiva puede definirla en Configuración → Categorías, editando la categoría que corresponda."
        />
      )}

      <StatGrid>
        <StatCard featured label="Próxima reunión" value={proxima ? formatFecha(proxima.fecha) : 'Ninguna'} icon={<CalendarOutlined />}
          loading={cargando} hint={proxima ? proxima.titulo : 'Programa la siguiente'} />
        <StatCard label="Asistencia promedio" value={asistenciaProm === null ? '—' : `${asistenciaProm}%`} icon={<CheckCircleOutlined />}
          tone="success" loading={cargando} hint={`${realizadas.length} reuniones realizadas`} />
        <StatCard label="Multas aplicadas" value={multasTotal} icon={<WarningOutlined />} tone="danger" loading={cargando}
          hint={multasCat.length ? `Multa: ${textoMultas}` : 'Sin multa definida'} />
        <StatCard label="Socios activos" value={datos.socios_activos} icon={<TeamOutlined />} tone="primary" loading={cargando} hint="Deben asistir" />
      </StatGrid>

      <Card className="table-card">
        <Table
          columns={columnas}
          dataSource={r}
          rowKey="id"
          loading={cargando}
          rowClassName="fila-clic"
          onRow={(x) => ({ onClick: () => navigate(`/reuniones/${x.id}`) })}
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          locale={{ emptyText: <Empty description='Aún no hay reuniones. Usa "Nueva reunión" para programar la primera.' /> }}
        />
      </Card>

      <Modal
        title={<ModalTitle icon={<CalendarOutlined />} title="Nueva reunión" sub="Asamblea, reunión o minga" />}
        open={modal}
        onCancel={() => setModal(false)}
        onOk={() => form.submit()}
        okText="Crear reunión"
        cancelText="Cancelar"
        confirmLoading={guardando}
        width={560}
      >
        <Form form={form} layout="vertical" onFinish={guardar} style={{ marginTop: 20 }} requiredMark={false}>
          <Form.Item name="tipo" label="Tipo">
            <Segmented options={['Asamblea', 'Reunión', 'Minga']} />
          </Form.Item>
          <Form.Item name="titulo" label="Título" rules={[{ required: true, message: 'Escribe un título' }]}>
            <Input placeholder="Ej: Asamblea general ordinaria" maxLength={150} />
          </Form.Item>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Form.Item name="fecha" label="Fecha" rules={[{ required: true, message: 'Elige la fecha' }]}>
              <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
            </Form.Item>
            <Form.Item name="hora" label="Hora">
              <TimePicker style={{ width: '100%' }} format="HH:mm" minuteStep={15} />
            </Form.Item>
          </div>
          <Form.Item name="lugar" label="Lugar">
            <Input prefix={<EnvironmentOutlined style={{ color: '#94A3B8' }} />} placeholder="Ej: Casa comunal" maxLength={200} />
          </Form.Item>
          <Form.Item name="descripcion" label="Orden del día / detalles">
            <Input.TextArea rows={3} maxLength={2000} placeholder="Temas a tratar, qué llevar, etc." />
          </Form.Item>
          <Form.Item name="convocar" valuePropName="checked" label="Convocar a todos los socios activos"
            extra="Les llega un aviso al celular con la fecha, el lugar y, a quienes corresponda, el valor de la multa por inasistencia.">
            <Switch />
          </Form.Item>
          {multasCat.length > 0 && (
            <div style={{ fontSize: 12.5, color: '#64748B' }}><DollarOutlined /> Multa por inasistencia: <b>{textoMultas}</b></div>
          )}
        </Form>
      </Modal>
    </Layout>
  );
}
