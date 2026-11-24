import { useEffect, useState } from 'react';
import { Card, Button, Empty, message, Segmented, Skeleton } from 'antd';
import { BellOutlined, CheckOutlined } from '@ant-design/icons';
import {
  getMisNotificaciones, marcarNotifLeida, marcarTodasLeidas
} from '../../services/servicios.js';
import Layout from '../../components/Layout.jsx';
import { tipoNotif } from '../../navegacion.jsx';
import { PageHeader, Pill } from '../../components/ui.jsx';
import { tones, formatFechaHora } from '../../theme.js';

export default function MisNotificaciones() {
  const [notifs, setNotifs]     = useState([]);
  const [noLeidas, setNoLeidas] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [filtro, setFiltro]     = useState('Todas');

  useEffect(() => { cargar(); }, []);

  async function cargar() {
    setCargando(true);
    try {
      const { data } = await getMisNotificaciones();
      setNotifs(data.notificaciones);
      setNoLeidas(data.total_no_leidas);
    } finally {
      setCargando(false);
    }
  }

  async function handleLeida(id) {
    await marcarNotifLeida(id);
    cargar();
  }

  async function handleTodasLeidas() {
    await marcarTodasLeidas();
    message.success('Todas marcadas como leídas');
    cargar();
  }

  const lista = notifs.filter((n) => filtro === 'Todas' || (filtro === 'No leídas' ? !n.leida : n.leida));

  return (
    <Layout>
      <PageHeader
        eyebrow={<><BellOutlined /> Mi cuenta</>}
        title="Notificaciones"
        subtitle={noLeidas > 0 ? `Tienes ${noLeidas} ${noLeidas === 1 ? 'aviso sin leer' : 'avisos sin leer'}.` : 'Avisos y recordatorios de la organización.'}
        actions={noLeidas > 0 && (
          <Button icon={<CheckOutlined />} onClick={handleTodasLeidas}>Marcar todas como leídas</Button>
        )}
      />

      <div className="toolbar">
        <Segmented value={filtro} onChange={setFiltro} options={['Todas', 'No leídas', 'Leídas']} />
      </div>

      <Card>
        {cargando ? <Skeleton active paragraph={{ rows: 4 }} /> : lista.length === 0
          ? <Empty description={filtro === 'Todas' ? 'No tienes notificaciones' : 'Nada por aquí'} />
          : lista.map((n) => {
            const cfg = tipoNotif[n.tipo] || tipoNotif.Recordatorio;
            const t = tones[cfg.tone];
            return (
              <div
                key={n.id_notificacion}
                className={`notif${n.leida ? '' : ' unread'}`}
                onClick={() => !n.leida && handleLeida(n.id_notificacion)}
                title={n.leida ? undefined : 'Clic para marcar como leída'}
              >
                <span className="ico" style={{ background: t.bg, color: t.fg }}>{cfg.icon}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 700, fontSize: 14.5 }}>{n.asunto}</span>
                      <Pill tone={cfg.tone} dot={false}>{n.tipo === 'Informacion' ? 'Información' : n.tipo}</Pill>
                      {!n.leida && <Pill tone="primary">Nueva</Pill>}
                    </div>
                    <span style={{ fontSize: 12, color: '#94A3B8' }}>{formatFechaHora(n.fecha_creacion)}</span>
                  </div>
                  <div style={{ fontSize: 13.5, color: '#475569', marginTop: 6, lineHeight: 1.55 }}>{n.mensaje}</div>
                </div>
              </div>
            );
          })}
      </Card>
    </Layout>
  );
}
