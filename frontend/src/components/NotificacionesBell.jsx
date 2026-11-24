import { useEffect, useState } from 'react';
import { Badge, Popover, Button, Empty } from 'antd';
import { BellOutlined, CheckOutlined } from '@ant-design/icons';
import { tipoNotif } from '../navegacion.jsx';
import { useNavigate } from 'react-router-dom';
import { getMisNotificaciones, marcarNotifLeida, marcarTodasLeidas } from '../services/servicios.js';
import { useAuth } from '../context/AuthContext.jsx';
import { tones, formatFechaHora } from '../theme.js';

export default function NotificacionesBell() {
  const { usuario }             = useAuth();
  const navigate                = useNavigate();
  const [notifs, setNotifs]     = useState([]);
  const [noLeidas, setNoLeidas] = useState(0);
  const [abierto, setAbierto]   = useState(false);

  useEffect(() => {
    if (!usuario?.id_socio) return;
    cargar();
    const interval = setInterval(cargar, 60000);
    return () => clearInterval(interval);
  }, [usuario]);

  async function cargar() {
    try {
      const { data } = await getMisNotificaciones();
      setNotifs(data.notificaciones);
      setNoLeidas(data.total_no_leidas);
    } catch { /* silencioso */ }
  }

  async function handleLeida(id) {
    await marcarNotifLeida(id);
    cargar();
  }

  async function handleTodasLeidas() {
    await marcarTodasLeidas();
    cargar();
  }

  // No mostrar campana a directiva/secretaria sin socio vinculado
  if (!usuario?.id_socio) return null;

  const contenido = (
    <div style={{ width: 360, maxWidth: 'calc(100vw - 48px)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 4px 12px' }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 15 }}>Notificaciones</div>
          <div style={{ fontSize: 12, color: '#64748B' }}>
            {noLeidas > 0 ? `${noLeidas} sin leer` : 'Estás al día'}
          </div>
        </div>
        {noLeidas > 0 && (
          <Button size="small" type="text" icon={<CheckOutlined />} onClick={handleTodasLeidas} style={{ color: '#1D4ED8' }}>
            Marcar todas
          </Button>
        )}
      </div>

      <div style={{ maxHeight: 380, overflowY: 'auto', margin: '0 -4px', padding: '0 4px' }}>
        {notifs.length === 0
          ? <Empty description="Sin notificaciones" image={Empty.PRESENTED_IMAGE_SIMPLE} />
          : notifs.slice(0, 8).map((n) => {
            const cfg = tipoNotif[n.tipo] || tipoNotif.Recordatorio;
            const t = tones[cfg.tone];
            return (
              <div
                key={n.id_notificacion}
                className={`notif${n.leida ? '' : ' unread'}`}
                style={{ padding: 12, gap: 12 }}
                onClick={() => !n.leida && handleLeida(n.id_notificacion)}
              >
                <span className="ico" style={{ width: 34, height: 34, fontSize: 15, background: t.bg, color: t.fg }}>{cfg.icon}</span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>{n.asunto}</span>
                    {!n.leida && <span style={{ width: 8, height: 8, borderRadius: 4, background: '#1D4ED8', flexShrink: 0, marginTop: 5 }} />}
                  </div>
                  <div style={{ fontSize: 12.5, color: '#475569', marginTop: 2, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                    {n.mensaje}
                  </div>
                  <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 4 }}>{formatFechaHora(n.fecha_creacion)}</div>
                </div>
              </div>
            );
          })}
      </div>

      {usuario?.rol === 'Socio' && notifs.length > 0 && (
        <Button
          block type="text"
          style={{ marginTop: 10, color: '#1D4ED8', fontWeight: 600 }}
          onClick={() => { setAbierto(false); navigate('/mis-notificaciones'); }}
        >
          Ver todas
        </Button>
      )}
    </div>
  );

  return (
    <Popover
      content={contenido}
      trigger="click"
      open={abierto}
      onOpenChange={setAbierto}
      placement="bottomRight"
      arrow={false}
    >
      <Badge count={noLeidas} size="small" offset={[-6, 6]}>
        <Button
          type="text"
          shape="circle"
          size="large"
          icon={<BellOutlined style={{ fontSize: 19, color: '#334155' }} />}
          aria-label="Notificaciones"
        />
      </Badge>
    </Popover>
  );
}
