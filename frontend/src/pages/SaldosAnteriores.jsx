import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Table, InputNumber, DatePicker, Input, Button, Segmented, Tooltip, Alert, Modal, Form, Card, message,
} from 'antd';
import {
  BookOutlined, SaveOutlined, SearchOutlined, WalletOutlined, CheckCircleOutlined, TeamOutlined,
  LockOutlined, StopOutlined, RightOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import Layout from '../components/Layout.jsx';
import { PageHeader, Pill, Person, StatCard, StatGrid, ModalTitle } from '../components/ui.jsx';
import { getSaldosAnteriores, guardarSaldosAnteriores, anularSaldoAnterior } from '../services/servicios.js';
import { useAuth } from '../context/AuthContext.jsx';
import { MESES, money, colors } from '../theme.js';

const normalizar = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const redondear = (n) => Math.round((Number(n) || 0) * 100) / 100;
const descripcionPara = (fecha) =>
  `Deuda anterior al sistema, según el cuaderno (hasta ${MESES[fecha.month()]} ${fecha.year()})`;

/**
 * Saldos anteriores: lo que cada socio debía antes de usar el sistema, copiado del cuaderno.
 * Se escribe el monto de cada socio y se guarda todo de una vez.
 */
export default function SaldosAnteriores() {
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const esDirectiva = usuario?.rol === 'Directiva';

  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [editados, setEditados] = useState({});           // { id_socio: monto }
  const [corte, setCorte] = useState(null);
  const [descripcion, setDescripcion] = useState('');
  const [descripcionPropia, setDescripcionPropia] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState('todos');
  const [anulando, setAnulando] = useState(null);
  const [formAnular] = Form.useForm();

  function aplicar(data) {
    setDatos(data);
    setEditados({});
    const registrado = data.socios.find((s) => s.saldo)?.saldo;
    const fecha = dayjs(registrado?.fecha_corte || data.fecha_corte_sugerida);
    setCorte(fecha);
    setDescripcion(registrado?.descripcion || data.descripcion_sugerida);
    setDescripcionPropia(Boolean(registrado) && registrado.descripcion !== descripcionPara(fecha));
  }

  function cargar() {
    setCargando(true);
    return getSaldosAnteriores()
      .then(({ data }) => aplicar(data))
      .catch(() => message.error('No se pudieron cargar los saldos anteriores'))
      .finally(() => setCargando(false));
  }

  useEffect(() => {
    getSaldosAnteriores()
      .then(({ data }) => aplicar(data))
      .catch(() => message.error('No se pudieron cargar los saldos anteriores'))
      .finally(() => setCargando(false));
  }, []);

  // Avisar si se intenta salir con cambios sin guardar
  const cambios = Object.keys(editados).length;
  useEffect(() => {
    if (!cambios) return undefined;
    const aviso = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', aviso);
    return () => window.removeEventListener('beforeunload', aviso);
  }, [cambios]);

  function cambiarCorte(fecha) {
    if (!fecha) return;
    const fin = fecha.endOf('month');
    setCorte(fin);
    if (!descripcionPropia) setDescripcion(descripcionPara(fin));
  }

  const montoDe = (s) => (s.id_socio in editados ? editados[s.id_socio] : (s.saldo ? parseFloat(s.saldo.monto_original) : null));
  const bloqueado = (s) => Boolean(s.saldo && parseFloat(s.saldo.abonado) > 0);

  function editar(s, valor) {
    const original = s.saldo ? parseFloat(s.saldo.monto_original) : null;
    const nuevo = valor === null || valor === undefined || valor === '' ? null : redondear(valor);
    setEditados((prev) => {
      const copia = { ...prev };
      if ((nuevo || null) === (original || null)) delete copia[s.id_socio];
      else copia[s.id_socio] = nuevo;
      return copia;
    });
  }

  const socios = datos?.socios || [];
  const n = normalizar(busqueda.trim());
  const visibles = useMemo(() => socios.filter((s) => {
    const monto = montoDe(s);
    if (filtro === 'con' && !monto) return false;
    if (filtro === 'sin' && monto) return false;
    return !n || normalizar(s.nombres_completos).includes(n) || String(s.cedula).includes(n);
  }), [socios, filtro, n, editados]); // eslint-disable-line react-hooks/exhaustive-deps

  // Totales con lo que se está escribiendo
  const totalEscrito = socios.reduce((a, s) => a + (montoDe(s) || 0), 0);
  const conSaldo = socios.filter((s) => montoDe(s) > 0).length;

  // Enter: pasar al siguiente socio (para copiar el cuaderno de corrido)
  function siguiente(indice) {
    for (let i = indice + 1; i < visibles.length; i++) {
      const el = document.getElementById(`saldo-${visibles[i].id_socio}`);
      if (el && !el.disabled) { el.focus(); el.select?.(); return; }
    }
  }

  async function guardar() {
    if (!corte) return message.warning('Elige hasta qué mes es la deuda');
    setGuardando(true);
    try {
      // Si cambió la fecha o la descripción, se actualizan todos los saldos sin abonos
      const general = datos.socios.some((s) => s.saldo && !bloqueado(s)
        && (s.saldo.fecha_corte !== corte.format('YYYY-MM-DD') || s.saldo.descripcion !== descripcion));
      const items = datos.socios
        .filter((s) => s.id_socio in editados || (general && s.saldo && !bloqueado(s)))
        .map((s) => ({ id_socio: s.id_socio, monto: montoDe(s) ?? 0 }));
      if (!items.length) { message.info('No hay cambios que guardar'); return; }

      const { data } = await guardarSaldosAnteriores({
        items, fecha_corte: corte.format('YYYY-MM-DD'), descripcion: descripcion.trim(),
      });
      const partes = [
        data.creados && `${data.creados} registrados`,
        data.actualizados && `${data.actualizados} corregidos`,
        data.eliminados && `${data.eliminados} quitados`,
      ].filter(Boolean);
      message.success(partes.length ? `Saldos guardados: ${partes.join(', ')}` : data.mensaje);
      if (data.bloqueados?.length) {
        Modal.warning({
          title: 'Algunos saldos no se cambiaron',
          content: `Ya tienen abonos cobrados: ${data.bloqueados.join(', ')}. Para corregirlos, anula el recibo del abono o el saldo.`,
        });
      }
      cargar();
    } catch (err) {
      const e = err.response?.data;
      message.error(e?.errors ? Object.values(e.errors)[0][0] : (e?.mensaje || 'No se pudieron guardar los saldos'));
    } finally {
      setGuardando(false);
    }
  }

  async function confirmarAnular({ motivo }) {
    try {
      await anularSaldoAnterior(anulando.saldo.id_saldo_anterior, motivo);
      message.success('Saldo anterior anulado');
      setAnulando(null);
      formAnular.resetFields();
      cargar();
    } catch (err) {
      message.error(err.response?.data?.mensaje || 'No se pudo anular');
    }
  }

  const columnas = [
    {
      title: 'Socio', dataIndex: 'nombres_completos',
      render: (v, s) => <Person name={v} sub={`${s.cedula ? `C.I. ${s.cedula}` : 'Sin cédula'} · ${s.nombre_categoria || ''}`} seed={s.id_socio} />,
    },
    {
      title: 'Debía según el cuaderno', width: 210,
      render: (_, s, i) => {
        const fijo = bloqueado(s);
        const editado = s.id_socio in editados;
        const input = (
          <InputNumber
            id={`saldo-${s.id_socio}`}
            prefix="$" min={0} max={99999} step={1} precision={2} placeholder="0.00"
            style={{ width: '100%', ...(editado ? { borderColor: colors.primary, background: '#F5F8FF' } : {}) }}
            value={montoDe(s)}
            disabled={fijo}
            onChange={(v) => editar(s, v)}
            onPressEnter={() => siguiente(i)}
          />
        );
        return fijo
          ? <Tooltip title="Ya tiene abonos cobrados: no se puede cambiar. Para corregirlo, anula el recibo o el saldo.">{input}</Tooltip>
          : input;
      },
    },
    {
      title: 'Estado', width: 210, responsive: ['md'],
      render: (_, s) => {
        if (s.id_socio in editados) return <Pill tone="primary">Sin guardar</Pill>;
        if (!s.saldo) return <span style={{ color: colors.textLight }}>Sin saldo anterior</span>;
        const ab = parseFloat(s.saldo.abonado);
        return (
          <div>
            <Pill estado={s.saldo.estado === 'Pendiente' ? 'Pendiente' : s.saldo.estado} />
            {ab > 0 && (
              <div style={{ fontSize: 12, color: colors.textMuted, marginTop: 4 }}>
                {fijoTexto(s.saldo)} <LockOutlined />
              </div>
            )}
          </div>
        );
      },
    },
    {
      title: '', width: 90, align: 'right',
      render: (_, s) => (
        <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
          {esDirectiva && s.saldo && ['Pendiente', 'Parcial'].includes(s.saldo.estado) && !(s.id_socio in editados) && (
            <Tooltip title="Anular saldo (por ejemplo, si la asamblea lo condonó)">
              <Button type="text" danger icon={<StopOutlined />} onClick={() => setAnulando(s)} aria-label="Anular saldo" />
            </Tooltip>
          )}
          <Tooltip title="Ver ficha">
            <Button type="text" icon={<RightOutlined />} onClick={() => navigate(`/socios/${s.id_socio}`)} aria-label="Ver ficha" />
          </Tooltip>
        </div>
      ),
    },
  ];

  const r = datos?.resumen;

  return (
    <Layout>
      <PageHeader
        eyebrow={<><BookOutlined /> Finanzas</>}
        title="Saldos anteriores"
        subtitle="Lo que cada socio debía antes de usar el sistema, según el cuaderno. Se registra una sola vez y luego se cobra como cualquier deuda, completo o por partes."
        actions={
          <Button type="primary" icon={<SaveOutlined />} loading={guardando} onClick={guardar}
            disabled={!cambios && !(datos && corte && datos.socios.some((s) => s.saldo && !bloqueado(s)
              && (s.saldo.fecha_corte !== corte.format('YYYY-MM-DD') || s.saldo.descripcion !== descripcion)))}>
            Guardar{cambios ? ` ${cambios} ${cambios === 1 ? 'cambio' : 'cambios'}` : ''}
          </Button>
        }
      />

      <StatGrid>
        <StatCard label="Socios con saldo anterior" value={cambios ? conSaldo : (r?.registrados ?? 0)} icon={<TeamOutlined />} tone="primary" loading={cargando}
          hint={`de ${socios.length} socios`} />
        <StatCard label="Total registrado" value={money(cambios ? totalEscrito : r?.total_original)} icon={<BookOutlined />} tone="violet" loading={cargando}
          hint={cambios ? 'Incluye lo que aún no se guarda' : 'Según el cuaderno'} />
        <StatCard label="Ya cobrado" value={money(r?.total_cobrado)} icon={<CheckCircleOutlined />} tone="success" loading={cargando} />
        <StatCard label="Por cobrar" value={money(r?.total_pendiente)} icon={<WalletOutlined />} tone="warning" loading={cargando}
          hint={r?.por_cobrar ? `${r.por_cobrar} ${r.por_cobrar === 1 ? 'socio' : 'socios'}` : undefined} />
      </StatGrid>

      <Card style={{ marginBottom: 16 }}>
        <div className="saldos-config">
          <div>
            <div className="saldos-k">Deuda acumulada hasta</div>
            <DatePicker picker="month" format="MMMM YYYY" value={corte} onChange={cambiarCorte} allowClear={false}
              disabledDate={(d) => d && d.isAfter(dayjs(), 'month')} style={{ width: 200 }} />
          </div>
          <div style={{ flex: 1, minWidth: 260 }}>
            <div className="saldos-k">Descripción en el recibo</div>
            <Input value={descripcion} maxLength={250}
              onChange={(e) => { setDescripcion(e.target.value); setDescripcionPropia(true); }} />
          </div>
        </div>
        <Alert type="info" showIcon style={{ marginTop: 14 }}
          title="Cómo pasar el cuaderno"
          description={<>
            Escribe lo que debe cada socio y presiona <b>Enter</b> para pasar al siguiente. Deja vacío a quien está al día.
            Al terminar pulsa <b>Guardar</b>. Mientras un saldo no tenga abonos se puede corregir; las cuotas de los meses
            que ya genera el sistema <b>no</b> se incluyen aquí.
          </>} />
      </Card>

      <Card>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
          <Input allowClear prefix={<SearchOutlined />} placeholder="Buscar por nombre o cédula" value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)} style={{ maxWidth: 320 }} />
          <Segmented value={filtro} onChange={setFiltro} options={[
            { value: 'todos', label: 'Todos' }, { value: 'con', label: 'Con saldo' }, { value: 'sin', label: 'Sin saldo' },
          ]} />
        </div>
        <Table rowKey="id_socio" columns={columnas} dataSource={visibles} loading={cargando} size="middle"
          pagination={{ pageSize: 50, showSizeChanger: false, hideOnSinglePage: true }}
          locale={{ emptyText: 'No hay socios que coincidan' }} />
      </Card>

      <Modal
        open={Boolean(anulando)}
        onCancel={() => { setAnulando(null); formAnular.resetFields(); }}
        onOk={() => formAnular.submit()}
        okText="Anular saldo" okButtonProps={{ danger: true }} cancelText="Cancelar"
        title={<ModalTitle icon={<StopOutlined />} tone="danger" title="Anular saldo anterior"
          sub={anulando && `${anulando.nombres_completos} · pendiente ${money(anulando.saldo?.saldo_pendiente)}`} />}
        destroyOnHidden
      >
        <p style={{ color: colors.textMuted }}>
          El socio dejará de deber este saldo. Lo que ya abonó se mantiene en sus recibos. Queda registrado en la bitácora y se le avisa.
        </p>
        <Form form={formAnular} layout="vertical" onFinish={confirmarAnular}>
          <Form.Item name="motivo" label="Motivo" rules={[{ required: true, min: 5, message: 'Escribe el motivo (mínimo 5 letras)' }]}>
            <Input.TextArea rows={3} maxLength={300} placeholder="Ej: Condonado por resolución de asamblea del 15/11/2026" />
          </Form.Item>
        </Form>
      </Modal>
    </Layout>
  );
}

function fijoTexto(saldo) {
  return `Abonó ${money(saldo.abonado)} · debe ${money(saldo.saldo_pendiente)}`;
}
