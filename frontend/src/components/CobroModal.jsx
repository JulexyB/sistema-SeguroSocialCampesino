import { useEffect, useState } from 'react';
import { Modal, Checkbox, InputNumber, Segmented, Input, Button, Result, Empty, Spin, message } from 'antd';
import { DollarOutlined, FilePdfOutlined, CheckCircleFilled } from '@ant-design/icons';
import { getSocio, pagarCuota, pagarVariasCuotas, abrirRecibo } from '../services/servicios.js';
import { ModalTitle, Pill } from './ui.jsx';
import { MESES, money, formatFecha, colors } from '../theme.js';

// Normaliza cuotas que vienen de distintos endpoints
function normalizar(c) {
  return {
    id: c.id_cuota ?? c.id,
    mes: c.mes ?? c.periodo?.mes,
    anio: c.anio ?? c.periodo?.anio,
    saldo: parseFloat(c.saldo_pendiente || 0),
    estado: c.estado_cobro,
    vence: c.fecha_vencimiento,
  };
}

/**
 * Modal para cobrar una o varias cuotas de un socio y emitir el comprobante.
 * - socio: { id_socio, nombres_completos, cedula }
 * - cuotaInicial: (opcional) cuota a preseleccionar; si no se pasa se seleccionan todas
 */
export default function CobroModal({ open, socio, cuotaInicial, onClose, onPagado }) {
  const [cuotas, setCuotas]       = useState([]);
  const [seleccion, setSeleccion] = useState([]);
  const [multas, setMultas]       = useState([]);
  const [selMultas, setSelMultas] = useState([]);
  const [monto, setMonto]         = useState(null);
  const [forma, setForma]         = useState('Efectivo');
  const [obs, setObs]             = useState('');
  const [cargando, setCargando]   = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [resultado, setResultado] = useState(null);

  useEffect(() => {
    if (!open || !socio) return;
    setResultado(null); setForma('Efectivo'); setObs(''); setMonto(null);
    setCargando(true);
    getSocio(socio.id_socio)
      .then(({ data }) => {
        const lista = (data.cuotas_pendientes || []).map(normalizar)
          .sort((a, b) => (a.anio - b.anio) || (a.mes - b.mes));
        setCuotas(lista);
        const inicial = cuotaInicial ? [cuotaInicial.id_cuota ?? cuotaInicial.id] : lista.map((c) => c.id);
        setSeleccion(inicial.filter((id) => lista.some((c) => c.id === id)));
        // Multas por inasistencia pendientes (se seleccionan todas salvo que se cobre una cuota puntual)
        const ms = (data.multas_pendientes || []).map((m) => ({
          id: m.id_multa ?? m.id, motivo: m.motivo, monto: parseFloat(m.monto || 0), fecha: m.fecha_emision,
        }));
        setMultas(ms);
        setSelMultas(cuotaInicial ? [] : ms.map((m) => m.id));
      })
      .catch(() => {
        // Si no se pudo cargar el detalle, al menos permitir cobrar la cuota indicada
        setMultas([]); setSelMultas([]);
        if (cuotaInicial) {
          const c = normalizar(cuotaInicial);
          setCuotas([c]); setSeleccion([c.id]);
        } else {
          setCuotas([]); setSeleccion([]);
        }
      })
      .finally(() => setCargando(false));
  }, [open, socio, cuotaInicial]);

  const elegidas = cuotas.filter((c) => seleccion.includes(c.id));
  const multasElegidas = multas.filter((m) => selMultas.includes(m.id));
  const totalSaldo = elegidas.reduce((a, c) => a + c.saldo, 0) + multasElegidas.reduce((a, m) => a + m.monto, 0);
  // Abono parcial: solo cuando se cobra una única cuota (las multas se cobran completas)
  const unaSola = elegidas.length === 1 && multasElegidas.length === 0;
  const aPagar = unaSola ? (monto ?? elegidas[0].saldo) : totalSaldo;
  const cambiarSeleccion = (nueva) => { setSeleccion(nueva); setMonto(null); };
  const cantidadRubros = elegidas.length + multasElegidas.length;

  async function confirmar() {
    if (cantidadRubros === 0) return message.warning('Selecciona al menos una cuota o multa');
    setGuardando(true);
    try {
      const { data } = unaSola
        ? await pagarCuota(elegidas[0].id, { monto_pagado: aPagar, forma_pago: forma, observaciones: obs || null })
        : await pagarVariasCuotas({
          ids: elegidas.map((c) => c.id), multas: multasElegidas.map((m) => m.id),
          forma_pago: forma, observaciones: obs || null,
        });
      setResultado({ ...data, total: aPagar, parcial: unaSola && aPagar < elegidas[0].saldo });
      onPagado?.(data);
    } catch (err) {
      message.error(err.response?.data?.mensaje || 'Error al registrar el pago');
    } finally {
      setGuardando(false);
    }
  }

  const todas = cuotas.length > 0 && seleccion.length === cuotas.length;

  return (
    <Modal
      open={open}
      onCancel={onClose}
      width={560}
      destroyOnHidden
      title={resultado ? null : <ModalTitle icon={<DollarOutlined />} tone="success" title="Registrar pago" sub={socio && `${socio.nombres_completos} · C.I. ${socio.cedula}`} />}
      footer={resultado ? null : [
        <Button key="c" onClick={onClose}>Cancelar</Button>,
        <Button key="ok" type="primary" icon={<CheckCircleFilled />} loading={guardando} disabled={!cantidadRubros || !aPagar} onClick={confirmar}>
          Confirmar pago de {money(aPagar)}
        </Button>,
      ]}
    >
      {resultado ? (
        <Result
          status="success"
          title="¡Pago registrado!"
          subTitle={
            <span>
              Comprobante <b>{resultado.numero_comprobante}</b> por <b>{money(resultado.total)}</b>.
              {resultado.parcial ? ' Se registró como abono parcial.' : ' La deuda quedó marcada como pagada.'}
              <br />El socio ya puede ver el pago y descargar su recibo desde su cuenta.
              <br />Puedes reimprimirlo cuando quieras desde <b>Cuotas</b> o <b>Comprobantes</b>.
            </span>
          }
          extra={[
            <Button key="pdf" type="primary" icon={<FilePdfOutlined />} onClick={() => abrirRecibo(resultado.id_comprobante)}>
              Ver recibo PDF
            </Button>,
            <Button key="x" onClick={onClose}>Cerrar</Button>,
          ]}
        />
      ) : cargando ? (
        <div style={{ padding: 40, textAlign: 'center' }}><Spin /></div>
      ) : cuotas.length === 0 && multas.length === 0 ? (
        <Empty description="Este socio no tiene cuotas ni multas pendientes" />
      ) : (
        <div style={{ marginTop: 16 }}>
          {cuotas.length > 0 && <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={styles.k}>Cuotas pendientes</span>
            {cuotas.length > 1 && (
              <Checkbox
                checked={todas}
                indeterminate={!todas && seleccion.length > 0}
                onChange={(e) => cambiarSeleccion(e.target.checked ? cuotas.map((c) => c.id) : [])}
              >
                Seleccionar todas
              </Checkbox>
            )}
          </div>}

          <div style={{ display: 'grid', gap: 8, maxHeight: 240, overflowY: 'auto' }}>
            {cuotas.map((c) => {
              const sel = seleccion.includes(c.id);
              return (
                <label key={c.id} style={{ ...styles.fila, borderColor: sel ? '#93C5FD' : '#E6EAF1', background: sel ? '#F5F8FF' : '#fff' }}>
                  <Checkbox
                    checked={sel}
                    onChange={(e) => cambiarSeleccion(e.target.checked ? [...seleccion, c.id] : seleccion.filter((x) => x !== c.id))}
                  />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600 }}>{MESES[c.mes - 1]} {c.anio}</div>
                    <div style={{ fontSize: 12, color: '#94A3B8' }}>Vence {formatFecha(c.vence)}</div>
                  </div>
                  <Pill estado={c.estado} />
                  <span className="num" style={{ fontWeight: 700, minWidth: 70, textAlign: 'right' }}>{money(c.saldo)}</span>
                </label>
              );
            })}
          </div>

          {multas.length > 0 && (
            <>
              <div style={{ ...styles.k, margin: '16px 0 8px' }}>Multas pendientes</div>
              <div style={{ display: 'grid', gap: 8 }}>
                {multas.map((m) => {
                  const sel = selMultas.includes(m.id);
                  return (
                    <label key={m.id} style={{ ...styles.fila, borderColor: sel ? '#FCA5A5' : '#E6EAF1', background: sel ? '#FEF2F2' : '#fff' }}>
                      <Checkbox
                        checked={sel}
                        onChange={(e) => { setSelMultas(e.target.checked ? [...selMultas, m.id] : selMultas.filter((x) => x !== m.id)); setMonto(null); }}
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 600 }}>{m.motivo}</div>
                        <div style={{ fontSize: 12, color: '#94A3B8' }}>Emitida {formatFecha(m.fecha)}</div>
                      </div>
                      <Pill tone="danger" dot={false}>Multa</Pill>
                      <span className="num" style={{ fontWeight: 700, minWidth: 70, textAlign: 'right' }}>{money(m.monto)}</span>
                    </label>
                  );
                })}
              </div>
            </>
          )}

          {unaSola && (
            <div style={{ marginTop: 16 }}>
              <div style={{ ...styles.k, marginBottom: 6 }}>Monto a pagar</div>
              <InputNumber
                style={{ width: '100%' }}
                size="large"
                min={0.01}
                max={elegidas[0].saldo}
                step={0.01}
                precision={2}
                prefix="$"
                value={aPagar}
                onChange={setMonto}
              />
              <div style={{ fontSize: 12, color: '#94A3B8', marginTop: 4 }}>
                Puedes registrar un abono menor al saldo; la cuota quedará como "Parcial".
              </div>
            </div>
          )}

          <div style={{ marginTop: 16 }}>
            <div style={{ ...styles.k, marginBottom: 6 }}>Forma de pago</div>
            <Segmented
              block
              value={forma}
              onChange={setForma}
              options={[
                { label: 'Efectivo', value: 'Efectivo' },
                { label: 'Transferencia', value: 'Transferencia' },
                { label: 'Depósito', value: 'Deposito' },
              ]}
            />
          </div>

          <div style={{ marginTop: 16 }}>
            <div style={{ ...styles.k, marginBottom: 6 }}>Observaciones (opcional)</div>
            <Input value={obs} onChange={(e) => setObs(e.target.value)} maxLength={300} placeholder="Ej: N° de transferencia 123456" />
          </div>

          <div style={styles.total}>
            <span>
              Total a cobrar
              <span style={{ display: 'block', fontSize: 12, color: '#64748B', fontWeight: 500 }}>
                {[
                  elegidas.length && `${elegidas.length} ${elegidas.length === 1 ? 'cuota' : 'cuotas'}`,
                  multasElegidas.length && `${multasElegidas.length} ${multasElegidas.length === 1 ? 'multa' : 'multas'}`,
                ].filter(Boolean).join(' + ') || 'Nada seleccionado'} · se emitirá 1 comprobante
              </span>
            </span>
            <span className="num" style={{ fontSize: 22, fontWeight: 800, color: colors.success }}>{money(aPagar)}</span>
          </div>
        </div>
      )}
    </Modal>
  );
}

const styles = {
  k: { fontSize: 11.5, color: '#64748B', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.04em' },
  fila: {
    display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px',
    border: '1px solid', borderRadius: 12, cursor: 'pointer', transition: 'all .15s',
  },
  total: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    marginTop: 18, padding: '14px 16px', borderRadius: 12, background: '#F0FDF4', border: '1px solid #BBF7D0', fontWeight: 700,
  },
};
