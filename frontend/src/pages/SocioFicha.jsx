import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Card, Button, Tabs, Table, Modal, Form, Input, InputNumber, Select, DatePicker, Dropdown,
  Empty, Result, Skeleton, Tooltip, Segmented, Alert, message,
} from 'antd';
import {
  ArrowLeftOutlined, DollarOutlined, SendOutlined, WhatsAppOutlined, EditOutlined,
  SwapOutlined, MoreOutlined, WalletOutlined, CheckCircleOutlined, CalendarOutlined,
  WarningOutlined, MobileOutlined, PrinterOutlined, UserSwitchOutlined, FileExcelOutlined,
  SafetyCertificateOutlined, IdcardOutlined, DownOutlined, BookOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import {
  getFichaSocio, actualizarSocio, cambiarCategoria, getSociosPorCategoria, confirmarCategoria,
  enviarNotificacion, abrirRecibo, abrirCertificado,
} from '../services/servicios.js';
import Layout from '../components/Layout.jsx';
import CobroModal from '../components/CobroModal.jsx';
import ReciboBtn from '../components/ReciboBtn.jsx';
import { StatCard, StatGrid, Pill, ModalTitle, InfoItem, Money } from '../components/ui.jsx';

const edad = (fecha) => dayjs().diff(dayjs(fecha), 'year');
import { tipoNotif } from '../navegacion.jsx';
import { MESES, money, formatFecha, formatFechaHora, iniciales, tones, colors } from '../theme.js';
import { abrirWhatsApp, exportarExcel, primerNombre } from '../utils.js';
import { firmaOrg } from '../org.js';

const hoyISO = () => dayjs().format('YYYY-MM-DD');

function estadoMes(c) {
  if (!c) return { tone: 'neutral', label: 'Sin cuota' };
  if (c.estado_cobro === 'Pagado') return { tone: 'success', label: 'Pagado' };
  if (c.fecha_vencimiento < hoyISO()) return { tone: 'danger', label: 'Vencido' };
  if (c.estado_cobro === 'Parcial') return { tone: 'primary', label: 'Abonado' };
  return { tone: 'warning', label: 'Pendiente' };
}

export default function SocioFicha() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(false);
  const [categorias, setCategorias] = useState([]);
  const [anio, setAnio] = useState(new Date().getFullYear());
  const [modal, setModal] = useState(null); // 'editar' | 'categoria' | 'notificar' | 'cobrar'
  const [guardando, setGuardando] = useState(false);
  const [verMas, setVerMas] = useState(false); // datos personales desplegados en la cabecera
  const [formEditar] = Form.useForm();
  const [formCategoria] = Form.useForm();
  const [formAviso] = Form.useForm();

  // Objeto estable para el modal de cobro (si cambiara en cada render, el modal se recargaría sin fin)
  const socioMin = useMemo(() => (datos ? {
    id_socio: datos.socio.id, nombres_completos: datos.socio.nombres_completos, cedula: datos.socio.cedula,
  } : null), [datos]);

  useEffect(() => { cargar(); }, [id]);
  useEffect(() => { getSociosPorCategoria().then(({ data }) => setCategorias(data)).catch(() => {}); }, []);

  async function cargar() {
    try {
      const { data } = await getFichaSocio(id);
      setDatos(data);
      setError(false);
    } catch {
      setError(true);
    }
  }

  if (error) {
    return (
      <Layout>
        <Result status="404" title="Socio no encontrado" subTitle="Puede que el enlace sea incorrecto o el socio haya sido eliminado."
          extra={<Button type="primary" onClick={() => navigate('/socios')}>Volver a socios</Button>} />
      </Layout>
    );
  }

  if (!datos) {
    return <Layout><Card><Skeleton active avatar paragraph={{ rows: 6 }} /></Card></Layout>;
  }

  const { socio, resumen, cuotas, comprobantes, avisos, historial } = datos;
  const saldoAnterior = datos.saldo_anterior;
  const anios = [...new Set([new Date().getFullYear(), ...cuotas.map((c) => c.anio)])].sort((a, b) => b - a);
  const delAnio = Object.fromEntries(cuotas.filter((c) => c.anio === anio).map((c) => [c.mes, c]));

  // Datos personales opcionales que aún no se han registrado
  const faltantes = ['telefono', 'correo_personal', 'fecha_nacimiento', 'genero', 'lugar_nacimiento', 'direccion', 'fecha_ingreso']
    .filter((k) => !socio[k]).length;

  // ── Acciones ───────────────────────────────────────────────────────────
  function abrirEditar() {
    formEditar.setFieldsValue({
      ...socio,
      fecha_nacimiento: socio.fecha_nacimiento ? dayjs(socio.fecha_nacimiento) : null,
      fecha_ingreso: socio.fecha_ingreso ? dayjs(socio.fecha_ingreso) : null,
      fecha_fallecimiento: socio.fecha_fallecimiento ? dayjs(socio.fecha_fallecimiento) : null,
    });
    setModal('editar');
  }

  async function guardarEdicion(v) {
    setGuardando(true);
    try {
      const { numero_socio, ...resto } = v;
      await actualizarSocio(socio.id, {
        ...resto,
        ...(numero_socio ? { numero_socio } : {}),
        numero_afiliacion: v.numero_afiliacion?.trim() || null,
        cedula: v.cedula?.trim() || null,
        numero_jubilado: v.numero_jubilado || null,
        numero_carpeta: v.numero_carpeta?.trim() || null,
        observacion: v.observacion?.trim() || null,
        color_listado: v.color_listado || null,
        fecha_nacimiento: v.fecha_nacimiento?.format('YYYY-MM-DD') || null,
        fecha_ingreso: v.fecha_ingreso?.format('YYYY-MM-DD') || null,
        fecha_fallecimiento: v.estado_actividad === 'Fallecido' ? (v.fecha_fallecimiento?.format('YYYY-MM-DD') || null) : null,
        genero: v.genero || null,
        lugar_nacimiento: v.lugar_nacimiento?.trim() || null,
      });
      message.success('Datos actualizados');
      setModal(null);
      cargar();
    } catch (err) {
      const errores = err.response?.data?.errors;
      message.error(errores ? Object.values(errores)[0][0] : (err.response?.data?.mensaje || 'No se pudo guardar'));
    } finally {
      setGuardando(false);
    }
  }

  async function guardarCategoria(v) {
    setGuardando(true);
    try {
      await cambiarCategoria(socio.id, {
        id_categoria_nueva: v.id_categoria_nueva,
        fecha_cambio: v.fecha_cambio.format('YYYY-MM-DD'),
        motivo_cambio: v.motivo_cambio,
      });
      message.success('Categoría actualizada. Se aplicará desde las próximas cuotas generadas.');
      setModal(null);
      cargar();
    } catch (err) {
      message.error(err.response?.data?.mensaje || 'No se pudo cambiar la categoría');
    } finally {
      setGuardando(false);
    }
  }

  async function confirmar(idCategoria) {
    setGuardando(true);
    try {
      const { data } = await confirmarCategoria(socio.id, idCategoria);
      message.success(data.mensaje);
      cargar();
    } catch (err) {
      message.error(err.response?.data?.mensaje || 'No se pudo confirmar la categoría');
    } finally {
      setGuardando(false);
    }
  }

  async function enviarAviso(v) {
    setGuardando(true);
    try {
      await enviarNotificacion({ id_socio: socio.id, ...v });
      message.success(socio.tiene_cuenta ? 'Aviso enviado. Le llegará al celular.' : 'Aviso registrado (el socio aún no tiene cuenta en la app).');
      setModal(null);
      cargar();
    } catch {
      message.error('No se pudo enviar el aviso');
    } finally {
      setGuardando(false);
    }
  }

  function whatsapp() {
    const texto = resumen.deuda > 0
      ? `Hola ${primerNombre(socio.nombres_completos)}, le saluda la secretaría del ${firmaOrg()}. Le recordamos que tiene ${resumen.pendientes} ${resumen.pendientes === 1 ? 'cuota pendiente' : 'cuotas pendientes'} por ${money(resumen.deuda)}. Puede acercarse a la oficina o pagar por transferencia. ¡Gracias!`
      : `Hola ${primerNombre(socio.nombres_completos)}, le saluda la secretaría del ${firmaOrg()}.`;
    abrirWhatsApp(socio.telefono, texto);
  }

  function prepararAviso() {
    formAviso.setFieldsValue(resumen.deuda > 0
      ? {
        tipo: resumen.vencidas > 0 ? 'Mora' : 'Recordatorio',
        asunto: resumen.vencidas > 0 ? 'Cuotas vencidas' : 'Recordatorio de pago',
        mensaje: `Estimado/a ${socio.nombres_completos}, registra ${resumen.pendientes} ${resumen.pendientes === 1 ? 'cuota pendiente' : 'cuotas pendientes'} por un total de ${money(resumen.deuda)}. Le solicitamos regularizar su situación a la brevedad.`,
      }
      : { tipo: 'Informacion', asunto: '', mensaje: '' });
    setModal('notificar');
  }

  const masAcciones = {
    items: [
      { key: 'editar', icon: <EditOutlined />, label: 'Editar datos personales' },
      { key: 'categoria', icon: <SwapOutlined />, label: 'Cambiar categoría' },
      { type: 'divider' },
      { key: 'excel', icon: <FileExcelOutlined />, label: 'Exportar estado de cuenta' },
    ],
    onClick: ({ key }) => {
      if (key === 'editar') abrirEditar();
      if (key === 'categoria') { formCategoria.resetFields(); formCategoria.setFieldsValue({ fecha_cambio: dayjs() }); setModal('categoria'); }
      if (key === 'excel') {
        exportarExcel(`estado-cuenta-${socio.cedula}`, [
          { titulo: 'Período', valor: (c) => `${MESES[c.mes - 1]} ${c.anio}` },
          { titulo: 'Categoría', valor: (c) => c.nombre_categoria },
          { titulo: 'Monto', valor: (c) => c.monto_generado },
          { titulo: 'Saldo', valor: (c) => c.saldo_pendiente },
          { titulo: 'Estado', valor: (c) => estadoMes(c).label },
          { titulo: 'Vence', valor: (c) => c.fecha_vencimiento },
          { titulo: 'Recibos', valor: (c) => c.comprobantes.map((x) => x.numero_comprobante).join(', ') },
        ], cuotas);
      }
    },
  };

  // ── Tablas ─────────────────────────────────────────────────────────────
  const colCuotas = [
    { title: 'Período', key: 'p', render: (_, c) => <b>{MESES[c.mes - 1]} {c.anio}</b> },
    { title: 'Categoría', dataIndex: 'nombre_categoria', key: 'cat', responsive: ['lg'] },
    { title: 'Monto', dataIndex: 'monto_generado', key: 'm', align: 'right', render: (v) => <Money value={v} strong={false} /> },
    { title: 'Saldo', dataIndex: 'saldo_pendiente', key: 's', align: 'right', render: (v) => <Money value={v} tone={parseFloat(v) > 0 ? 'danger' : 'success'} /> },
    { title: 'Estado', key: 'e', render: (_, c) => { const e = estadoMes(c); return <Pill tone={e.tone}>{e.label}</Pill>; } },
    { title: 'Vence', dataIndex: 'fecha_vencimiento', key: 'v', responsive: ['md'], render: formatFecha },
    {
      title: '', key: 'a', align: 'right', width: 200,
      render: (_, c) => (
        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
          <ReciboBtn comprobantes={c.comprobantes} />
          {c.estado_cobro !== 'Pagado' && (
            <Button type="primary" icon={<DollarOutlined />} onClick={() => setModal({ cobrar: c })}>Cobrar</Button>
          )}
        </div>
      ),
    },
  ];

  const colRecibos = [
    { title: 'Recibo', dataIndex: 'numero_comprobante', key: 'n', render: (v) => <span className="num" style={{ fontWeight: 700 }}>{v}</span> },
    { title: 'Fecha', dataIndex: 'fecha_pago', key: 'f', render: formatFecha },
    { title: 'Forma de pago', dataIndex: 'forma_pago', key: 'fp', responsive: ['md'], render: (v) => (v === 'Deposito' ? 'Depósito' : v) },
    { title: 'Total', dataIndex: 'monto_total', key: 't', align: 'right', render: (v, r) => <Money value={v} tone={r.estado === 'Activo' ? 'success' : undefined} /> },
    {
      title: 'Estado', dataIndex: 'estado', key: 'e',
      render: (v, r) => (r.motivo_anulacion
        ? <Tooltip title={`Motivo: ${r.motivo_anulacion}`}><span><Pill estado={v} /></span></Tooltip>
        : <Pill estado={v} />),
    },
    { title: '', key: 'pdf', align: 'right', render: (_, r) => <Button icon={<PrinterOutlined />} onClick={() => abrirRecibo(r.id)}>Recibo</Button> },
  ];

  const pendientesCobro = modal?.cobrar;

  return (
    <Layout>
      <Button type="link" icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)} style={{ padding: 0, marginBottom: 12 }}>
        Volver
      </Button>

      {/* Encabezado del socio */}
      <div className="ficha-hero">
        <div className="ficha-avatar">{iniciales(socio.nombres_completos)}</div>
        <div style={{ flex: 1, minWidth: 220 }}>
          <h1 className="ficha-nombre">{socio.nombres_completos}</h1>
          <div className="ficha-sub">
            {socio.numero_socio ? <b>Socio Nº {socio.numero_socio} · </b> : null}
            {socio.numero_jubilado ? <b>Jubilado Nº {socio.numero_jubilado} · </b> : null}
            {socio.cedula ? `C.I. ${socio.cedula}` : 'Sin cédula'}
            {socio.numero_afiliacion ? ` · Afiliación ${socio.numero_afiliacion}` : ''}
            {socio.fecha_ingreso ? ` · Socio desde ${formatFecha(socio.fecha_ingreso)}` : ''}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
            <Pill estado={socio.estado_actividad} />
            {socio.estado_actividad === 'Fallecido' && socio.fecha_fallecimiento && (
              <Pill tone="neutral" dot={false}>Falleció el {formatFecha(socio.fecha_fallecimiento)}</Pill>
            )}
            {socio.categoria_por_confirmar
              ? <Pill tone="warning" dot={false}>Categoría por confirmar</Pill>
              : <Pill tone="violet" dot={false}>{socio.nombre_categoria} · {money(socio.cuota_mensual)}/mes</Pill>}
            {socio.tiene_cuenta
              ? <Pill tone="success" dot={false}><MobileOutlined /> Usa la app</Pill>
              : <Pill tone="neutral" dot={false}>Sin cuenta en la app</Pill>}
          </div>
          <Button type="link" className="ficha-mas" onClick={() => setVerMas((v) => !v)} aria-expanded={verMas}>
            <IdcardOutlined /> {verMas ? 'Ocultar información' : 'Más información'}
            {!verMas && faltantes > 0 && <span className="ficha-mas-falta">· faltan {faltantes} {faltantes === 1 ? 'dato' : 'datos'}</span>}
            <DownOutlined className={`ficha-mas-flecha${verMas ? ' abierta' : ''}`} />
          </Button>
        </div>
        <div className="ficha-acciones">
          <Button type="primary" size="large" icon={<DollarOutlined />} disabled={resumen.deuda <= 0} onClick={() => setModal('cobrar')}>
            Cobrar
          </Button>
          <Tooltip title={socio.telefono ? `Escribir al ${socio.telefono}` : 'Sin teléfono registrado'}>
            <Button size="large" icon={<WhatsAppOutlined />} disabled={!socio.telefono} onClick={whatsapp} style={{ color: socio.telefono ? '#15803D' : undefined }}>
              WhatsApp
            </Button>
          </Tooltip>
          <Button size="large" icon={<SendOutlined />} onClick={prepararAviso}>Aviso</Button>
          <Tooltip title={resumen.deuda > 0 ? `Tiene deudas por ${money(resumen.deuda)}: el certificado solo se emite a socios al día` : 'Certificado de no adeudar (PDF)'}>
            <Button size="large" icon={<SafetyCertificateOutlined />} disabled={resumen.deuda > 0} onClick={() => abrirCertificado(socio.id)}>
              Certificado
            </Button>
          </Tooltip>
          <Dropdown menu={masAcciones} trigger={['click']} placement="bottomRight">
            <Button size="large" icon={<MoreOutlined />} aria-label="Más acciones" />
          </Dropdown>
        </div>

        {verMas && (
          <div className="ficha-detalle">
            <div className="info-grid">
              <InfoItem label="Nº de socio">{socio.numero_socio}</InfoItem>
              <InfoItem label="Nº de afiliación">{socio.numero_afiliacion}</InfoItem>
              {(socio.numero_jubilado || socio.numero_carpeta) && <>
                <InfoItem label="Nº de jubilado">{socio.numero_jubilado}</InfoItem>
                <InfoItem label="Nº de carpeta">{socio.numero_carpeta}</InfoItem>
              </>}
              {socio.observacion && <InfoItem label="Observación del padrón">{socio.observacion}</InfoItem>}
              {socio.color_listado && <InfoItem label="Color en el listado">
                <span><span className={`punto-color ${socio.color_listado}`} /> {socio.color_listado === 'rojo' ? 'Rojo' : 'Amarillo'}</span>
              </InfoItem>}
              <InfoItem label="Cédula">{socio.cedula}</InfoItem>
              <InfoItem label="Teléfono">{socio.telefono}</InfoItem>
              <InfoItem label="Correo personal">{socio.correo_personal}</InfoItem>
              <InfoItem label="Fecha de nacimiento">{socio.fecha_nacimiento && `${formatFecha(socio.fecha_nacimiento)} · ${edad(socio.fecha_nacimiento)} años`}</InfoItem>
              <InfoItem label="Género">{socio.genero}</InfoItem>
              <InfoItem label="Lugar de nacimiento">{socio.lugar_nacimiento}</InfoItem>
              <InfoItem label="Dirección">{socio.direccion}</InfoItem>
              <InfoItem label="Fecha de ingreso">{socio.fecha_ingreso && formatFecha(socio.fecha_ingreso)}</InfoItem>
              <InfoItem label="Categoría">{socio.categoria_por_confirmar ? 'Por confirmar' : `${socio.nombre_categoria} · ${money(socio.cuota_mensual)}/mes`}</InfoItem>
            </div>
            <div className="ficha-detalle-pie">
              <span>{faltantes > 0 ? `Los datos con «—» no están registrados todavía.` : 'Todos los datos personales están completos.'}</span>
              <Button icon={<EditOutlined />} onClick={abrirEditar}>{faltantes > 0 ? 'Completar datos' : 'Editar datos'}</Button>
            </div>
          </div>
        )}
      </div>

      {socio.categoria_por_confirmar && (
        <Alert type="warning" showIcon style={{ marginBottom: 16, borderRadius: 12 }}
          title="Falta confirmar la categoría de este socio"
          description={<>
            <div style={{ marginBottom: 10 }}>
              Vino de la hoja del padrón donde están quienes pagan $2,00 (Comuneros) y $1,75 (jubilados).
              Mientras no se confirme, <b>no se le generan cuotas</b>. Elige la que corresponde según lo que paga:
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {categorias.filter((c) => c.estado_activo !== false).map((c) => (
                <Button key={c.id_categoria} loading={guardando} onClick={() => confirmar(c.id_categoria)}>
                  {c.nombre_categoria} · {money(c.cuota_mensual)}
                </Button>
              ))}
            </div>
          </>} />
      )}

      <StatGrid>
        <StatCard featured={resumen.deuda > 0} label="Deuda actual" value={money(resumen.deuda)} icon={<WalletOutlined />}
          tone={resumen.deuda > 0 ? 'danger' : 'success'} valueColor={resumen.deuda > 0 ? undefined : colors.success}
          hint={resumen.deuda > 0
            ? [
              resumen.pendientes && `${resumen.pendientes} ${resumen.pendientes === 1 ? 'cuota' : 'cuotas'}`,
              resumen.multas_pendientes && `${resumen.multas_pendientes} ${resumen.multas_pendientes === 1 ? 'multa' : 'multas'} (${money(resumen.deuda_multas)})`,
              resumen.deuda_anterior > 0 && `saldo anterior (${money(resumen.deuda_anterior)})`,
            ].filter(Boolean).join(' + ')
            : 'Al día con sus pagos'} />
        <StatCard label="Cuotas vencidas" value={resumen.vencidas} icon={<WarningOutlined />} tone={resumen.vencidas ? 'danger' : 'neutral'}
          valueColor={resumen.vencidas ? colors.danger : undefined} />
        <StatCard label="Cuotas pagadas" value={resumen.pagadas} icon={<CheckCircleOutlined />} tone="success" />
        <StatCard label="Total aportado" value={money(resumen.total_pagado)} icon={<CalendarOutlined />} tone="primary" hint="Suma de recibos vigentes" />
      </StatGrid>

      <Card>
        <Tabs
          items={[
            {
              key: 'cuenta',
              label: 'Estado de cuenta',
              children: (
                <>
                  {saldoAnterior && (
                    <div className={`saldo-anterior-ficha ${saldoAnterior.estado === 'Pagado' ? 'pagado' : ''}`}>
                      <div style={{ flex: 1, minWidth: 220 }}>
                        <div className="t"><BookOutlined /> Saldo anterior (del cuaderno)</div>
                        <div className="d">{saldoAnterior.descripcion}</div>
                      </div>
                      <div className="cifras">
                        <div><span>Registrado</span><b className="num">{money(saldoAnterior.monto_original)}</b></div>
                        <div><span>Abonado</span><b className="num">{money(saldoAnterior.abonado)}</b></div>
                        <div><span>Debe</span><b className="num" style={{ color: parseFloat(saldoAnterior.saldo_pendiente) > 0 ? colors.danger : colors.success }}>{money(saldoAnterior.saldo_pendiente)}</b></div>
                      </div>
                      <Pill estado={saldoAnterior.estado} />
                      <Button size="small" onClick={() => navigate('/saldos-anteriores')}>Gestionar</Button>
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                    <b>Pagos por mes</b>
                    {anios.length > 1 && <Segmented value={anio} onChange={setAnio} options={anios} />}
                  </div>
                  <div className="cal-grid">
                    {MESES.map((m, i) => {
                      const c = delAnio[i + 1];
                      const e = estadoMes(c);
                      const t = tones[e.tone];
                      return (
                        <Tooltip key={m} title={c ? `${m} ${anio}: ${e.label} · saldo ${money(c.saldo_pendiente)}` : `${m} ${anio}: sin cuota generada`}>
                          <button
                            type="button"
                            className={`cal-mes${c ? '' : ' vacio'}`}
                            style={c ? { background: t.bg, color: t.fg } : undefined}
                            onClick={() => c && c.estado_cobro !== 'Pagado' && setModal({ cobrar: c })}
                          >
                            <span className="cal-nombre">{m.slice(0, 3)}</span>
                            <span className="cal-estado">{e.label}</span>
                          </button>
                        </Tooltip>
                      );
                    })}
                  </div>
                  <Table
                    style={{ marginTop: 20 }}
                    columns={colCuotas}
                    dataSource={cuotas}
                    rowKey="id_cuota"
                    pagination={{ pageSize: 12, hideOnSinglePage: true }}
                    locale={{ emptyText: <Empty description="Aún no se le han generado cuotas" /> }}
                  />
                </>
              ),
            },
            {
              key: 'recibos',
              label: `Recibos (${comprobantes.length})`,
              children: (
                <Table columns={colRecibos} dataSource={comprobantes} rowKey="id" pagination={{ pageSize: 10, hideOnSinglePage: true }}
                  locale={{ emptyText: <Empty description="Sin recibos emitidos" /> }} />
              ),
            },
            {
              key: 'multas',
              label: `Multas${resumen.multas_pendientes ? ` (${resumen.multas_pendientes} pendientes)` : ''}`,
              children: (
                <Table
                  dataSource={datos.multas || []}
                  rowKey="id_multa"
                  pagination={{ pageSize: 10, hideOnSinglePage: true }}
                  locale={{ emptyText: <Empty description="Sin multas registradas" /> }}
                  columns={[
                    { title: 'Motivo', dataIndex: 'motivo', key: 'mo', render: (v, m) => (
                      <div>
                        <div style={{ fontWeight: 600 }}>{v}</div>
                        {m.motivo_anulacion && <div style={{ fontSize: 12, color: '#94A3B8' }}>Anulada: {m.motivo_anulacion}</div>}
                      </div>
                    ) },
                    { title: 'Emitida', dataIndex: 'fecha_emision', key: 'f', responsive: ['md'], render: formatFecha },
                    { title: 'Monto', dataIndex: 'monto', key: 'm', align: 'right', render: (v, m) => <Money value={v} tone={m.estado_cobro === 'Pendiente' ? 'danger' : undefined} /> },
                    { title: 'Estado', dataIndex: 'estado_cobro', key: 'e', render: (v) => (
                      <Pill tone={v === 'Cobrado' ? 'success' : v === 'Anulado' ? 'neutral' : 'danger'}>{v}</Pill>
                    ) },
                  ]}
                />
              ),
            },
            {
              key: 'avisos',
              label: `Avisos (${avisos.length})`,
              children: avisos.length === 0 ? <Empty description="No se le han enviado avisos" /> : (
                <div>
                  {avisos.map((n) => {
                    const cfg = tipoNotif[n.tipo] || tipoNotif.Recordatorio;
                    const t = tones[cfg.tone];
                    return (
                      <div key={n.id} className="notif">
                        <span className="ico" style={{ background: t.bg, color: t.fg }}>{cfg.icon}</span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                            <b>{n.asunto}</b>
                            <span style={{ fontSize: 12, color: '#94A3B8' }}>{formatFechaHora(n.created_at)}</span>
                          </div>
                          <div style={{ color: '#475569', fontSize: 13.5, marginTop: 4 }}>{n.mensaje}</div>
                          <div style={{ marginTop: 6 }}>{n.leida ? <Pill tone="success" dot={false}>Leído</Pill> : <Pill tone="neutral" dot={false}>No leído</Pill>}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ),
            },
            {
              key: 'datos',
              label: 'Datos y categoría',
              children: (
                <div className="dash-grid">
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <b>Datos personales</b>
                      <Button type="link" icon={<EditOutlined />} onClick={abrirEditar}>Editar</Button>
                    </div>
                    <div className="info-grid">
                      <InfoItem label="Cédula">{socio.cedula}</InfoItem>
                      <InfoItem label="Teléfono">{socio.telefono}</InfoItem>
                      <InfoItem label="Correo">{socio.correo_personal}</InfoItem>
                      <InfoItem label="Dirección">{socio.direccion}</InfoItem>
                      <InfoItem label="Fecha de nacimiento">{socio.fecha_nacimiento && `${formatFecha(socio.fecha_nacimiento)} · ${edad(socio.fecha_nacimiento)} años`}</InfoItem>
                      <InfoItem label="Género">{socio.genero}</InfoItem>
                      <InfoItem label="Lugar de nacimiento">{socio.lugar_nacimiento}</InfoItem>
                      <InfoItem label="Fecha de ingreso">{formatFecha(socio.fecha_ingreso)}</InfoItem>
                    </div>
                  </div>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                      <b>Historial de categorías</b>
                      <Button type="link" icon={<UserSwitchOutlined />} onClick={() => masAcciones.onClick({ key: 'categoria' })}>Cambiar</Button>
                    </div>
                    {historial.map((h, i) => (
                      <div key={i} className="hist-item">
                        <span className={`hist-dot${h.fecha_fin ? '' : ' actual'}`} />
                        <div>
                          <b>{h.nombre_categoria}</b> <span style={{ color: '#94A3B8' }}>· {money(h.cuota_mensual)}/mes</span>
                          <div style={{ fontSize: 12.5, color: '#64748B' }}>{formatFecha(h.fecha_inicio)} — {h.fecha_fin ? formatFecha(h.fecha_fin) : 'Actualidad'}</div>
                          {h.motivo_cambio && <div style={{ fontSize: 12.5, color: '#475569' }}>{h.motivo_cambio}</div>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ),
            },
          ]}
        />
      </Card>

      {/* Cobro */}
      <CobroModal
        open={modal === 'cobrar' || !!pendientesCobro}
        socio={socioMin}
        cuotaInicial={pendientesCobro}
        onClose={() => setModal(null)}
        onPagado={cargar}
      />

      {/* Editar datos */}
      <Modal
        title={<ModalTitle icon={<EditOutlined />} title="Editar datos del socio" sub={socio.nombres_completos} />}
        open={modal === 'editar'}
        onCancel={() => setModal(null)}
        onOk={() => formEditar.submit()}
        okText="Guardar cambios"
        cancelText="Cancelar"
        confirmLoading={guardando}
        width={620}
      >
        <Form form={formEditar} layout="vertical" onFinish={guardarEdicion} style={{ marginTop: 20 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0 16px' }}>
            <Form.Item name="nombres_completos" label="Nombres completos" rules={[{ required: true, message: 'Ingrese los nombres' }]} style={{ gridColumn: '1 / -1' }}>
              <Input />
            </Form.Item>
            <Form.Item name="numero_socio" label="Nº de socio" extra="Único y para siempre de esta persona">
              <InputNumber min={1} max={999999} precision={0} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="numero_afiliacion" label="Nº de afiliación" rules={[{ pattern: /^\d{1,20}$/, message: 'Solo números' }]}>
              <Input maxLength={20} placeholder="1600682" />
            </Form.Item>
            <Form.Item name="cedula" label="Cédula" rules={[{ len: 10, message: 'La cédula debe tener 10 dígitos' }]}>
              <Input maxLength={10} placeholder="Sin registrar" />
            </Form.Item>
            <Form.Item name="numero_jubilado" label="Nº de jubilado" extra="Numeración del padrón de jubilados">
              <InputNumber min={1} max={999999} precision={0} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="numero_carpeta" label="Nº de carpeta" rules={[{ max: 20 }]}>
              <Input maxLength={20} />
            </Form.Item>
            <Form.Item name="observacion" label="Observación del padrón">
              <Input maxLength={255} />
            </Form.Item>
            <Form.Item name="color_listado" label="Color en el listado" extra="Como aparece resaltado en el listado de la organización">
              <Select allowClear placeholder="Sin color" options={[
                { value: 'amarillo', label: <span><span className="punto-color amarillo" /> Amarillo</span> },
                { value: 'rojo', label: <span><span className="punto-color rojo" /> Rojo</span> },
              ]} />
            </Form.Item>
            <Form.Item name="telefono" label="Celular"><Input placeholder="0991234567" /></Form.Item>
            <Form.Item name="correo_personal" label="Correo" rules={[{ type: 'email', message: 'Correo no válido' }]}><Input /></Form.Item>
            <Form.Item name="fecha_nacimiento" label="Fecha de nacimiento"><DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" /></Form.Item>
            <Form.Item name="fecha_ingreso" label="Fecha de ingreso" extra="Pregúntasela al socio; si no la sabe, déjala en blanco.">
              <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" disabledDate={(d) => d.isAfter(dayjs(), 'day')} />
            </Form.Item>
            <Form.Item name="genero" label="Género"><Select allowClear placeholder="Seleccionar" options={[{ value: 'Masculino' }, { value: 'Femenino' }]} /></Form.Item>
            <Form.Item name="lugar_nacimiento" label="Lugar de nacimiento"><Input maxLength={100} placeholder="Portoviejo" /></Form.Item>
            <Form.Item name="direccion" label="Dirección" style={{ gridColumn: '1 / -1' }}><Input /></Form.Item>
            <Form.Item name="estado_actividad" label="Estado" extra="Solo a los socios activos se les generan cuotas.">
              <Select options={[{ value: 'Activo' }, { value: 'Inactivo' }, { value: 'Retirado' }, { value: 'Fallecido' }]} />
            </Form.Item>
            <Form.Item noStyle shouldUpdate={(a, b) => a.estado_actividad !== b.estado_actividad}>
              {({ getFieldValue }) => getFieldValue('estado_actividad') === 'Fallecido' && (
                <Form.Item name="fecha_fallecimiento" label="Fecha de fallecimiento"
                  extra="Su cuenta de la app se desactiva. Su Nº de socio no se le asigna a nadie más.">
                  <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" disabledDate={(d) => d.isAfter(dayjs(), 'day')} />
                </Form.Item>
              )}
            </Form.Item>
          </div>
        </Form>
      </Modal>

      {/* Cambiar categoría */}
      <Modal
        title={<ModalTitle icon={<SwapOutlined />} tone="violet" title="Cambiar categoría" sub={`Actual: ${socio.nombre_categoria}`} />}
        open={modal === 'categoria'}
        onCancel={() => setModal(null)}
        onOk={() => formCategoria.submit()}
        okText="Cambiar categoría"
        cancelText="Cancelar"
        confirmLoading={guardando}
      >
        <Form form={formCategoria} layout="vertical" onFinish={guardarCategoria} style={{ marginTop: 20 }}>
          <Form.Item name="id_categoria_nueva" label="Nueva categoría" rules={[{ required: true, message: 'Seleccione la categoría' }]}>
            <Select
              placeholder="Seleccionar"
              options={categorias.filter((c) => c.id_categoria !== socio.id_categoria_actual && c.estado_activo !== false).map((c) => ({
                value: c.id_categoria, label: `${c.nombre_categoria} — ${money(c.cuota_mensual)}/mes`,
              }))}
            />
          </Form.Item>
          <Form.Item name="fecha_cambio" label="Desde" rules={[{ required: true, message: 'Seleccione la fecha' }]}>
            <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
          </Form.Item>
          <Form.Item name="motivo_cambio" label="Motivo"><Input placeholder="Ej: Se jubiló" maxLength={200} /></Form.Item>
          <div style={{ fontSize: 12.5, color: '#64748B' }}>Las cuotas ya generadas mantienen su monto; el cambio aplica desde las próximas.</div>
        </Form>
      </Modal>

      {/* Aviso */}
      <Modal
        title={<ModalTitle icon={<SendOutlined />} title="Enviar aviso" sub={socio.tiene_cuenta ? 'Le llegará al celular' : 'El socio aún no tiene cuenta en la app'} />}
        open={modal === 'notificar'}
        onCancel={() => setModal(null)}
        onOk={() => formAviso.submit()}
        okText="Enviar"
        cancelText="Cancelar"
        confirmLoading={guardando}
        width={560}
      >
        <Form form={formAviso} layout="vertical" onFinish={enviarAviso} style={{ marginTop: 20 }}>
          <Form.Item name="tipo" label="Tipo">
            <Segmented options={[{ label: 'Información', value: 'Informacion' }, { label: 'Recordatorio', value: 'Recordatorio' }, { label: 'Mora', value: 'Mora' }]} />
          </Form.Item>
          <Form.Item name="asunto" label="Asunto" rules={[{ required: true, message: 'Ingrese el asunto' }]}><Input maxLength={200} /></Form.Item>
          <Form.Item name="mensaje" label="Mensaje" rules={[{ required: true, message: 'Ingrese el mensaje' }]}><Input.TextArea rows={5} maxLength={500} showCount /></Form.Item>
        </Form>
      </Modal>
    </Layout>
  );
}
