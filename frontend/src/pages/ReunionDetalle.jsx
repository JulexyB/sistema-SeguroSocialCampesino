import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Card, Button, Segmented, Input, Modal, Alert, Empty, Skeleton, Result, Tooltip, Popconfirm, message,
} from 'antd';
import {
  ArrowLeftOutlined, SaveOutlined, CheckSquareOutlined, LockOutlined, StopOutlined, SearchOutlined,
  CalendarOutlined, EnvironmentOutlined, DollarOutlined, ClockCircleOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import {
  getReunion, guardarAsistencia, cerrarReunion, cancelarReunion, anularMulta,
} from '../services/servicios.js';
import { useAuth } from '../context/AuthContext.jsx';
import Layout from '../components/Layout.jsx';
import CobroModal from '../components/CobroModal.jsx';
import { Person, Pill, ModalTitle, StatCard, StatGrid } from '../components/ui.jsx';
import { money, formatFecha } from '../theme.js';

const normalizar = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const TONO = { Presente: 'success', Ausente: 'danger', Justificado: 'warning' };

export default function ReunionDetalle() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const esDirectiva = usuario?.rol === 'Directiva';
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(false);
  const [marcas, setMarcas] = useState({});   // id_socio → { estado, observacion }
  const [cambios, setCambios] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [cierre, setCierre] = useState(false);
  const [anulando, setAnulando] = useState(null);
  const [motivo, setMotivo] = useState('');
  const [cobro, setCobro] = useState(null);

  useEffect(() => { cargar(); }, [id]);

  async function cargar() {
    try {
      const { data } = await getReunion(id);
      setDatos(data);
      setMarcas(Object.fromEntries(data.socios.map((s) => [s.id_socio, { estado: s.estado, observacion: s.observacion || '' }])));
      setCambios(false);
    } catch {
      setError(true);
    }
  }

  const lista = useMemo(() => {
    if (!datos) return [];
    const n = normalizar(busqueda.trim());
    return datos.socios.filter((s) => !n || normalizar(s.nombres_completos).includes(n) || String(s.cedula).includes(n));
  }, [datos, busqueda]);

  if (error) {
    return <Layout><Result status="404" title="Reunión no encontrada" extra={<Button onClick={() => navigate('/reuniones')}>Volver</Button>} /></Layout>;
  }
  if (!datos) return <Layout><Card><Skeleton active paragraph={{ rows: 8 }} /></Card></Layout>;

  const { reunion } = datos;
  const abierta = reunion.estado === 'Programada';
  const futura = dayjs(reunion.fecha).isAfter(dayjs(), 'day');
  const conteo = { Presente: 0, Ausente: 0, Justificado: 0, sin: 0 };
  datos.socios.forEach((s) => { const e = marcas[s.id_socio]?.estado; if (e) conteo[e]++; else conteo.sin++; });

  function marcar(idSocio, estado) {
    setMarcas((m) => ({ ...m, [idSocio]: { ...m[idSocio], estado } }));
    setCambios(true);
  }

  function todosPresentes() {
    setMarcas((m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, { ...v, estado: v.estado || 'Presente' }])));
    setCambios(true);
    message.info('Se marcaron como presentes quienes no tenían registro. Ajusta los ausentes y guarda.');
  }

  async function guardar() {
    const asistencias = Object.entries(marcas)
      .filter(([, v]) => v.estado)
      .map(([idSocio, v]) => ({ id_socio: Number(idSocio), estado: v.estado, observacion: v.observacion || null }));
    if (!asistencias.length) return message.info('Marca la asistencia de al menos un socio');
    setGuardando(true);
    try {
      await guardarAsistencia(id, asistencias);
      message.success('Asistencia guardada');
      setCambios(false);
    } catch (err) {
      message.error(err.response?.data?.mensaje || 'No se pudo guardar la asistencia');
    } finally {
      setGuardando(false);
    }
  }

  async function confirmarCierre() {
    setGuardando(true);
    try {
      if (cambios) await guardar();
      const { data } = await cerrarReunion(id);
      message.success(data.mensaje);
      setCierre(false);
      cargar();
    } catch (err) {
      message.error(err.response?.data?.mensaje || 'No se pudo cerrar la reunión');
    } finally {
      setGuardando(false);
    }
  }

  async function cancelar() {
    try {
      const { data } = await cancelarReunion(id);
      message.success(data.mensaje);
      cargar();
    } catch (err) {
      message.error(err.response?.data?.mensaje || 'No se pudo cancelar');
    }
  }

  async function confirmarAnulacion() {
    if (motivo.trim().length < 5) return message.warning('Escribe el motivo (mínimo 5 caracteres)');
    try {
      await anularMulta(anulando.multa.id, motivo.trim());
      message.success('Multa anulada');
      setAnulando(null);
      setMotivo('');
      cargar();
    } catch (err) {
      message.error(err.response?.data?.mensaje || 'No se pudo anular la multa');
    }
  }

  const ausentesAlCerrar = conteo.Ausente + conteo.sin;
  // Multas que se generarían al cerrar: ausentes (o sin registro) cuya categoría tiene multa
  const multasPrevistas = {};
  datos.socios.forEach((s) => {
    const e = marcas[s.id_socio]?.estado;
    if ((!e || e === 'Ausente') && Number(s.multa_categoria) > 0) {
      const k = s.nombre_categoria;
      multasPrevistas[k] = multasPrevistas[k] || { cantidad: 0, monto: Number(s.multa_categoria) };
      multasPrevistas[k].cantidad++;
    }
  });
  const previstas = Object.entries(multasPrevistas);
  const cantidadMultas = previstas.reduce((a, [, v]) => a + v.cantidad, 0);
  const totalMultas = previstas.reduce((a, [, v]) => a + v.cantidad * v.monto, 0);
  const multasAplicadas = datos.socios.filter((s) => s.multa && s.multa.estado_cobro !== 'Anulado');
  const totalAplicado = multasAplicadas.reduce((a, s) => a + Number(s.multa.monto), 0);

  return (
    <Layout>
      <Button type="link" icon={<ArrowLeftOutlined />} onClick={() => navigate('/reuniones')} style={{ padding: 0, marginBottom: 12 }}>
        Reuniones
      </Button>

      <div className="ficha-hero">
        <div className="ficha-avatar" style={{ background: 'linear-gradient(135deg, #6D28D9, #1D4ED8)' }}><CalendarOutlined /></div>
        <div style={{ flex: 1, minWidth: 220 }}>
          <h1 className="ficha-nombre">{reunion.titulo}</h1>
          <div className="ficha-sub">
            {reunion.tipo} · {formatFecha(reunion.fecha)}{reunion.hora ? ` · ${reunion.hora}` : ''}
            {reunion.lugar && <> · <EnvironmentOutlined /> {reunion.lugar}</>}
          </div>
          <div style={{ display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
            <Pill tone={reunion.estado === 'Realizada' ? 'success' : reunion.estado === 'Cancelada' ? 'neutral' : 'primary'}>{reunion.estado}</Pill>
            {reunion.estado === 'Realizada' && (
              <Pill tone="neutral" dot={false}>
                <DollarOutlined /> {multasAplicadas.length ? `${multasAplicadas.length} multas · ${money(totalAplicado)}` : 'Sin multas'}
              </Pill>
            )}
          </div>
          {reunion.descripcion && <div style={{ marginTop: 10, color: '#475569', whiteSpace: 'pre-line' }}>{reunion.descripcion}</div>}
        </div>
        {abierta && (
          <div className="ficha-acciones">
            <Button size="large" icon={<SaveOutlined />} type={cambios ? 'primary' : 'default'} loading={guardando && !cierre} onClick={guardar}>
              Guardar asistencia
            </Button>
            <Tooltip title={futura ? 'Se podrá cerrar el día de la reunión' : 'Termina la reunión y aplica las multas a los ausentes'}>
              <Button size="large" danger icon={<LockOutlined />} disabled={futura}
                onClick={() => setCierre(true)}>
                Cerrar reunión
              </Button>
            </Tooltip>
            <Popconfirm title="¿Cancelar esta reunión?" description="Se avisará a los socios convocados." okText="Sí, cancelar" cancelText="No" onConfirm={cancelar}>
              <Button size="large" icon={<StopOutlined />}>Cancelar</Button>
            </Popconfirm>
          </div>
        )}
      </div>

      <StatGrid>
        <StatCard label="Presentes" value={conteo.Presente} tone="success" icon={<CheckSquareOutlined />} />
        <StatCard label="Ausentes" value={conteo.Ausente} tone="danger" icon={<StopOutlined />} />
        <StatCard label="Justificados" value={conteo.Justificado} tone="warning" icon={<ClockCircleOutlined />} />
        <StatCard label={abierta ? 'Sin registrar' : 'Socios en la lista'} value={abierta ? conteo.sin : datos.socios.length} tone="neutral" icon={<CalendarOutlined />}
          hint={abierta && conteo.sin ? 'Al cerrar, cuentan como ausentes' : undefined} />
      </StatGrid>

      {futura && abierta && (
        <Alert type="info" showIcon style={{ marginBottom: 16, borderRadius: 12 }}
          title="La reunión aún no se realiza"
          description="Puedes ir preparando la lista; la reunión se podrá cerrar (y aplicar multas) a partir del día de la reunión." />
      )}

      <Card
        title="Lista de asistencia"
        extra={abierta && <Button icon={<CheckSquareOutlined />} onClick={todosPresentes}>Marcar el resto como presentes</Button>}
      >
        <Input
          prefix={<SearchOutlined style={{ color: '#94A3B8' }} />}
          placeholder="Buscar socio por nombre o cédula…"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          allowClear
          style={{ marginBottom: 12 }}
        />
        {lista.length === 0 ? <Empty description="No hay socios que coincidan" /> : lista.map((s) => {
          const m = marcas[s.id_socio] || {};
          return (
            <div key={s.id_socio} className="asis-fila">
              <div style={{ flex: 1, minWidth: 220 }}>
                <Person name={s.nombres_completos} sub={`${s.cedula ? `C.I. ${s.cedula}` : 'Sin cédula'}`} seed={s.id_socio} />
              </div>
              {abierta ? (
                <>
                  {m.estado === 'Justificado' && (
                    <Input
                      size="small" placeholder="Motivo (opcional)" style={{ width: 200 }} maxLength={200}
                      value={m.observacion}
                      onChange={(e) => { setMarcas((x) => ({ ...x, [s.id_socio]: { ...x[s.id_socio], observacion: e.target.value } })); setCambios(true); }}
                    />
                  )}
                  <Segmented
                    value={m.estado || 'Sin marcar'}
                    onChange={(v) => marcar(s.id_socio, v === 'Sin marcar' ? null : v)}
                    options={[
                      { label: 'Presente', value: 'Presente' },
                      { label: 'Ausente', value: 'Ausente' },
                      { label: 'Justificado', value: 'Justificado' },
                    ]}
                  />
                </>
              ) : (
                <>
                  {s.observacion && <span style={{ fontSize: 12.5, color: '#94A3B8' }}>{s.observacion}</span>}
                  {s.estado ? <Pill tone={TONO[s.estado]}>{s.estado}</Pill> : <Pill tone="neutral">—</Pill>}
                  {s.multa && (
                    <>
                      <Pill tone={s.multa.estado_cobro === 'Cobrado' ? 'success' : s.multa.estado_cobro === 'Anulado' ? 'neutral' : 'danger'} dot={false}>
                        Multa {money(s.multa.monto)} · {s.multa.estado_cobro}
                      </Pill>
                      {s.multa.estado_cobro === 'Pendiente' && (
                        <>
                          <Button size="small" type="primary" icon={<DollarOutlined />}
                            onClick={() => setCobro({ id_socio: s.id_socio, nombres_completos: s.nombres_completos, cedula: s.cedula })}>
                            Cobrar
                          </Button>
                          {esDirectiva && <Button size="small" onClick={() => { setMotivo(''); setAnulando(s); }}>Anular</Button>}
                        </>
                      )}
                    </>
                  )}
                </>
              )}
            </div>
          );
        })}
      </Card>

      {/* Cerrar reunión */}
      <Modal
        title={<ModalTitle icon={<LockOutlined />} tone="danger" title="Cerrar reunión y aplicar multas" sub={reunion.titulo} />}
        open={cierre}
        onCancel={() => setCierre(false)}
        onOk={confirmarCierre}
        okText={cantidadMultas ? `Cerrar y aplicar ${cantidadMultas} multas` : 'Cerrar reunión'}
        okButtonProps={{ danger: true }}
        cancelText="Volver"
        confirmLoading={guardando}
      >
        <div style={{ margin: '16px 0', display: 'grid', gap: 8 }}>
          <div className="midia-dato"><span>Presentes</span><b>{conteo.Presente}</b></div>
          <div className="midia-dato"><span>Justificados (sin multa)</span><b>{conteo.Justificado}</b></div>
          <div className="midia-dato"><span>Ausentes{conteo.sin ? ` (incluye ${conteo.sin} sin registrar)` : ''}</span><b style={{ color: '#B91C1C' }}>{ausentesAlCerrar}</b></div>
        </div>
        <div style={{ fontWeight: 600, marginBottom: 6 }}>Multas según la categoría de cada ausente</div>
        {previstas.length > 0 && (
          <div style={{ display: 'grid', gap: 6, marginBottom: 4 }}>
            {previstas.map(([cat, v]) => (
              <div key={cat} className="midia-dato"><span>{cat}: {v.cantidad} × {money(v.monto)}</span><b>{money(v.cantidad * v.monto)}</b></div>
            ))}
          </div>
        )}
        <Alert
          type={cantidadMultas ? 'warning' : 'info'} showIcon style={{ marginTop: 12, borderRadius: 10 }}
          title={cantidadMultas
            ? `Se generarán ${cantidadMultas} multas (total ${money(totalMultas)})`
            : 'Ningún ausente pertenece a una categoría con multa: la reunión se cierra sin multas'}
          description="Cada socio multado recibirá un aviso en el celular. Después de cerrar, la asistencia ya no se puede modificar; una multa se puede anular si el socio justifica su falta."
        />
      </Modal>

      {/* Anular multa */}
      <Modal
        title={<ModalTitle icon={<StopOutlined />} tone="danger" title="Anular multa" sub={anulando?.nombres_completos} />}
        open={!!anulando}
        onCancel={() => setAnulando(null)}
        onOk={confirmarAnulacion}
        okText="Anular multa"
        okButtonProps={{ danger: true }}
        cancelText="Cancelar"
      >
        <div style={{ margin: '16px 0 8px' }}>Motivo (por ejemplo, presentó justificativo médico):</div>
        <Input.TextArea rows={3} maxLength={300} showCount value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      </Modal>

      <CobroModal open={!!cobro} socio={cobro} onClose={() => setCobro(null)} onPagado={cargar} />
    </Layout>
  );
}
