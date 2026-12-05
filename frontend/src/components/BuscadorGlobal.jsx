import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Input, Empty, Spin } from 'antd';
import { SearchOutlined, FileTextOutlined, EnterOutlined, RightOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { getSocios, getComprobantes, abrirRecibo } from '../services/servicios.js';
import { useAuth } from '../context/AuthContext.jsx';
import { RUTAS } from '../navegacion.jsx';
import { Person, Pill } from './ui.jsx';
import { money, formatFecha } from '../theme.js';

const normalizar = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Buscador global (Ctrl + K): socios, recibos y secciones del sistema */
export default function BuscadorGlobal({ open, onClose }) {
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const [q, setQ] = useState('');
  const [socios, setSocios] = useState(null);
  const [recibos, setRecibos] = useState([]);
  const [buscandoRecibos, setBuscandoRecibos] = useState(false);
  const [activo, setActivo] = useState(0);
  const inputRef = useRef(null);

  // Cargar socios al abrir por primera vez (son pocos; se filtran en el navegador)
  useEffect(() => {
    if (!open) return;
    setQ(''); setActivo(0); setRecibos([]);
    setTimeout(() => inputRef.current?.focus(), 50);
    if (!socios) getSocios({}).then(({ data }) => setSocios(data)).catch(() => setSocios([]));
  }, [open]);

  // Recibos: solo si parece un número de recibo
  useEffect(() => {
    const texto = q.trim();
    if (!open || texto.length < 3 || !/\d/.test(texto)) { setRecibos([]); return; }
    setBuscandoRecibos(true);
    const t = setTimeout(() => {
      getComprobantes({ q: texto })
        .then(({ data }) => setRecibos(data.slice(0, 5)))
        .catch(() => setRecibos([]))
        .finally(() => setBuscandoRecibos(false));
    }, 300);
    return () => clearTimeout(t);
  }, [q, open]);

  const resultados = useMemo(() => {
    const n = normalizar(q.trim());
    const secciones = Object.entries(RUTAS)
      .filter(([, r]) => r.roles.includes(usuario?.rol))
      .filter(([, r]) => !n || normalizar(r.label).includes(n))
      .map(([ruta, r]) => ({ tipo: 'seccion', clave: ruta, ruta, r }));
    const listaSocios = !n ? [] : (socios || [])
      .filter((s) => normalizar(s.nombres_completos).includes(n) || String(s.cedula).includes(n) || String(s.numero_socio ?? "") === n || String(s.numero_afiliacion ?? "").includes(n))
      .slice(0, 6)
      .map((s) => ({ tipo: 'socio', clave: `s${s.id}`, s }));
    const listaRecibos = recibos.map((c) => ({ tipo: 'recibo', clave: `c${c.id}`, c }));
    return [...listaSocios, ...listaRecibos, ...secciones.slice(0, n ? 5 : 8)];
  }, [q, socios, recibos, usuario]);

  useEffect(() => { setActivo(0); }, [q]);

  function elegir(item) {
    if (!item) return;
    onClose();
    if (item.tipo === 'socio') navigate(`/socios/${item.s.id}`);
    if (item.tipo === 'seccion') navigate(item.ruta);
    if (item.tipo === 'recibo') abrirRecibo(item.c.id);
  }

  function teclas(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActivo((a) => Math.min(a + 1, resultados.length - 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActivo((a) => Math.max(a - 1, 0)); }
    if (e.key === 'Enter') { e.preventDefault(); elegir(resultados[activo]); }
  }

  let grupoAnterior = null;
  const titulos = { socio: 'Socios', recibo: 'Recibos', seccion: 'Ir a' };

  return (
    <Modal open={open} onCancel={onClose} footer={null} closable={false} width={600} styles={{ body: { padding: 0 } }} style={{ top: 80 }}>
      <Input
        ref={inputRef}
        size="large"
        variant="borderless"
        prefix={<SearchOutlined style={{ color: '#94A3B8', fontSize: 18 }} />}
        placeholder="Buscar socio por nombre o cédula, recibo, o sección…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={teclas}
        style={{ padding: '6px 4px', fontSize: 16 }}
      />
      <div style={{ borderTop: '1px solid #EEF1F6', margin: '8px -24px 0', padding: '6px 16px', maxHeight: 420, overflowY: 'auto' }}>
        {socios === null ? (
          <div style={{ padding: 30, textAlign: 'center' }}><Spin /></div>
        ) : resultados.length === 0 && !buscandoRecibos ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={`Sin resultados para "${q}"`} />
        ) : resultados.map((item, i) => {
          const titulo = grupoAnterior !== item.tipo ? titulos[item.tipo] : null;
          grupoAnterior = item.tipo;
          return (
            <div key={item.clave}>
              {titulo && <div className="buscador-grupo">{titulo}</div>}
              <div
                className={`buscador-item${i === activo ? ' activo' : ''}`}
                onMouseEnter={() => setActivo(i)}
                onClick={() => elegir(item)}
              >
                {item.tipo === 'socio' && (
                  <>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <Person name={item.s.nombres_completos} sub={`${item.s.numero_socio ? `Nº ${item.s.numero_socio} · ` : ''}${item.s.cedula ? `C.I. ${item.s.cedula}` : 'Sin cédula'} · ${item.s.nombre_categoria || ''}`} seed={item.s.id} />
                    </div>
                    <Pill estado={item.s.estado_actividad} />
                  </>
                )}
                {item.tipo === 'recibo' && (
                  <>
                    <span style={{ width: 36, height: 36, borderRadius: 10, display: 'grid', placeItems: 'center', background: '#DCFCE7', color: '#15803D' }}><FileTextOutlined /></span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700 }}>{item.c.numero_comprobante}</div>
                      <div style={{ fontSize: 12, color: '#94A3B8' }}>{item.c.nombres_completos} · {formatFecha(item.c.fecha_pago)}</div>
                    </div>
                    <b className="num">{money(item.c.monto_total)}</b>
                  </>
                )}
                {item.tipo === 'seccion' && (
                  <>
                    <span style={{ width: 36, height: 36, borderRadius: 10, display: 'grid', placeItems: 'center', background: '#EEF2FF', color: '#1D4ED8' }}>{item.r.icon}</span>
                    <div style={{ flex: 1, fontWeight: 600 }}>{item.r.label}</div>
                    <RightOutlined style={{ color: '#CBD5E1', fontSize: 11 }} />
                  </>
                )}
                {i === activo && <EnterOutlined style={{ color: '#94A3B8' }} />}
              </div>
            </div>
          );
        })}
        {buscandoRecibos && <div style={{ padding: 10, textAlign: 'center' }}><Spin size="small" /></div>}
      </div>
      <div style={{ borderTop: '1px solid #EEF1F6', margin: '6px -24px -20px', padding: '8px 20px', fontSize: 12, color: '#94A3B8', display: 'flex', gap: 16 }}>
        <span><b>↑↓</b> moverse</span><span><b>Enter</b> abrir</span><span><b>Esc</b> cerrar</span>
      </div>
    </Modal>
  );
}
