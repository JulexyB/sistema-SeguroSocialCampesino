import { Button, Dropdown, Tooltip } from 'antd';
import { PrinterOutlined, DownOutlined } from '@ant-design/icons';
import { abrirRecibo } from '../services/servicios.js';
import { money, formatFecha } from '../theme.js';

/**
 * Botón para abrir/reimprimir los recibos de una cuota.
 * Si la cuota se pagó en varios abonos, muestra un menú con cada recibo.
 */
export default function ReciboBtn({ comprobantes = [], conTexto = true }) {
  if (!comprobantes.length) return null;

  if (comprobantes.length === 1) {
    const c = comprobantes[0];
    return (
      <Tooltip title={`Recibo ${c.numero_comprobante}`}>
        <Button icon={<PrinterOutlined />} shape={conTexto ? undefined : 'circle'} onClick={() => abrirRecibo(c.id)}>
          {conTexto && 'Recibo'}
        </Button>
      </Tooltip>
    );
  }

  return (
    <Dropdown
      trigger={['click']}
      menu={{
        items: comprobantes.map((c) => ({
          key: c.id,
          icon: <PrinterOutlined />,
          label: (
            <span>
              <b>{c.numero_comprobante}</b>
              <span style={{ color: '#64748B', marginLeft: 8 }}>{formatFecha(c.fecha_pago)} · {money(c.monto_total)}</span>
            </span>
          ),
        })),
        onClick: ({ key }) => abrirRecibo(key),
      }}
    >
      <Button icon={<PrinterOutlined />}>
        {conTexto && `Recibos (${comprobantes.length})`} <DownOutlined style={{ fontSize: 10 }} />
      </Button>
    </Dropdown>
  );
}
