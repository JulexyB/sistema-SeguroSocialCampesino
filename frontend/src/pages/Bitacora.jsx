import { useEffect, useState } from 'react';
import { Card, Table, Input, DatePicker, Select, Button, Empty, Tooltip, message } from 'antd';
import {
  HistoryOutlined, SearchOutlined, FileExcelOutlined, ReloadOutlined, GlobalOutlined,
} from '@ant-design/icons';
import { getBitacora } from '../services/servicios.js';
import Layout from '../components/Layout.jsx';
import { PageHeader, Pill } from '../components/ui.jsx';
import { formatFechaHora, iniciales } from '../theme.js';
import { exportarExcel } from '../utils.js';

const { RangePicker } = DatePicker;

const TONO_MODULO = {
  Cobros: 'success', Cuotas: 'primary', Socios: 'primary', Egresos: 'danger', Usuarios: 'violet',
  Avisos: 'warning', Accesos: 'neutral', 'Configuración': 'violet', Respaldos: 'primary',
};
const ACCIONES_ALERTA = ['Recibo anulado', 'Egreso eliminado', 'Intento fallido', 'Intento de usuario inactivo', 'Error al crear respaldo', 'Usuario desactivado'];

const NOMBRE_CAMPO = {
  cedula: 'Cédula', nombres_completos: 'Nombres', telefono: 'Celular', direccion: 'Dirección',
  correo_personal: 'Correo', fecha_nacimiento: 'Nacimiento', genero: 'Género', lugar_nacimiento: 'Lugar de nacimiento', estado_actividad: 'Estado',
  nombre_categoria: 'Nombre', descripcion: 'Descripción', cuota_mensual: 'Cuota', multa_inasistencia: 'Multa por inasistencia',estado_activo: 'Disponible',
  concepto: 'Concepto', monto: 'Monto', fecha: 'Fecha', responsable: 'Responsable',
  tiene_factura: 'Con factura', numero_factura: 'N° factura', documento_respaldo: 'Respaldo',
};
const legible = (v) => (v === true ? 'Sí' : v === false ? 'No' : v === null || v === '' || v === undefined ? '—' : String(v));

/** Detalle de un registro: cambios "antes → después" o los datos guardados */
function Detalle({ datos }) {
  if (!datos || typeof datos !== 'object') return null;
  const entradas = Object.entries(datos);
  const esCambio = entradas.every(([, v]) => v && typeof v === 'object' && 'antes' in v);
  return (
    <div className="bita-detalle">
      {entradas.map(([campo, v]) => (
        <div key={campo} className="bita-fila">
          <span className="k">{NOMBRE_CAMPO[campo] || campo.replace(/_/g, ' ')}</span>
          {esCambio
            ? <span><span className="antes">{legible(v.antes)}</span> <span style={{ color: '#94A3B8' }}>→</span> <b>{legible(v.despues)}</b></span>
            : <b>{legible(v)}</b>}
        </div>
      ))}
    </div>
  );
}

export default function Bitacora() {
  const [datos, setDatos] = useState({ registros: [], total: 0, modulos: [], usuarios: [] });
  const [cargando, setCargando] = useState(true);
  const [filtros, setFiltros] = useState({ pagina: 1, q: '', modulo: undefined, usuario: undefined, rango: null });
  const [exportando, setExportando] = useState(false);

  const params = (f, extra = {}) => ({
    page: f.pagina,
    por_pagina: 50,
    q: f.q || undefined,
    modulo: f.modulo,
    usuario: f.usuario,
    desde: f.rango?.[0]?.format('YYYY-MM-DD'),
    hasta: f.rango?.[1]?.format('YYYY-MM-DD'),
    ...extra,
  });

  useEffect(() => {
    const t = setTimeout(async () => {
      setCargando(true);
      try {
        const { data } = await getBitacora(params(filtros));
        setDatos(data);
      } finally {
        setCargando(false);
      }
    }, filtros.q ? 300 : 0);
    return () => clearTimeout(t);
  }, [filtros]);

  const cambiar = (cambio) => setFiltros((f) => ({ ...f, ...cambio, pagina: cambio.pagina ?? 1 }));

  async function exportar() {
    setExportando(true);
    try {
      // Hasta 2.000 registros con los filtros actuales
      let todos = [];
      for (let p = 1; p <= 10; p++) {
        const { data } = await getBitacora(params(filtros, { page: p, por_pagina: 200 }));
        todos = todos.concat(data.registros);
        if (todos.length >= data.total) break;
      }
      exportarExcel('bitacora', [
        { titulo: 'Fecha y hora', valor: (r) => formatFechaHora(r.created_at) },
        { titulo: 'Usuario', valor: (r) => r.usuario_correo || 'Sistema' },
        { titulo: 'Módulo', valor: (r) => r.modulo },
        { titulo: 'Acción', valor: (r) => r.accion },
        { titulo: 'Descripción', valor: (r) => r.descripcion },
        { titulo: 'Detalle', valor: (r) => (r.datos ? JSON.stringify(r.datos) : '') },
        { titulo: 'IP', valor: (r) => r.ip },
      ], todos);
    } catch {
      message.error('No se pudo exportar la bitácora');
    } finally {
      setExportando(false);
    }
  }

  const columnas = [
    {
      title: 'Fecha y hora', dataIndex: 'created_at', key: 'f', width: 170,
      render: (v) => <span style={{ color: '#475569', whiteSpace: 'nowrap' }}>{formatFechaHora(v)}</span>,
    },
    {
      title: 'Usuario', dataIndex: 'usuario_correo', key: 'u', responsive: ['md'],
      render: (v) => (v
        ? <span className="bita-usuario"><span className="av">{iniciales(v)}</span>{v}</span>
        : <span style={{ color: '#94A3B8' }}>Sistema</span>),
    },
    { title: 'Módulo', dataIndex: 'modulo', key: 'm', render: (v) => <Pill tone={TONO_MODULO[v] || 'neutral'} dot={false}>{v}</Pill> },
    {
      title: 'Acción', key: 'a',
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 700, color: ACCIONES_ALERTA.includes(r.accion) ? '#B91C1C' : '#0F172A' }}>{r.accion}</div>
          <div style={{ color: '#475569', fontSize: 13 }}>{r.descripcion}</div>
        </div>
      ),
    },
    {
      title: '', dataIndex: 'ip', key: 'ip', responsive: ['xl'], width: 40,
      render: (v) => v && <Tooltip title={`Dirección IP: ${v}`}><GlobalOutlined style={{ color: '#CBD5E1' }} /></Tooltip>,
    },
  ];

  return (
    <Layout>
      <PageHeader
        eyebrow={<><HistoryOutlined /> Administración</>}
        title="Bitácora"
        subtitle="Registro de todo lo que se hace en el sistema: quién, qué y cuándo. No se puede modificar ni borrar."
        actions={<>
          <Button icon={<ReloadOutlined />} onClick={() => cambiar({ pagina: filtros.pagina })}>Actualizar</Button>
          <Button icon={<FileExcelOutlined />} loading={exportando} onClick={exportar}>Exportar</Button>
        </>}
      />

      <div className="toolbar">
        <Input
          className="grow"
          placeholder="Buscar en la descripción (nombre, recibo, concepto…)"
          prefix={<SearchOutlined style={{ color: '#94A3B8' }} />}
          value={filtros.q}
          onChange={(e) => cambiar({ q: e.target.value })}
          allowClear
        />
        <RangePicker value={filtros.rango} onChange={(r) => cambiar({ rango: r })} format="DD/MM/YYYY" placeholder={['Desde', 'Hasta']} />
        <Select allowClear placeholder="Módulo" style={{ width: 160 }} value={filtros.modulo} onChange={(v) => cambiar({ modulo: v })}
          options={datos.modulos.map((m) => ({ value: m, label: m }))} />
        <Select allowClear placeholder="Usuario" style={{ width: 230 }} value={filtros.usuario} onChange={(v) => cambiar({ usuario: v })}
          options={datos.usuarios.map((u) => ({ value: u, label: u }))} showSearch />
      </div>

      <Card className="table-card">
        <Table
          columns={columnas}
          dataSource={datos.registros}
          rowKey="id"
          loading={cargando}
          expandable={{
            rowExpandable: (r) => !!r.datos,
            expandedRowRender: (r) => <Detalle datos={r.datos} />,
          }}
          pagination={{
            current: filtros.pagina, pageSize: 50, total: datos.total, showSizeChanger: false,
            showTotal: (t) => `${t.toLocaleString('es-EC')} registros`,
            onChange: (p) => cambiar({ pagina: p }),
          }}
          locale={{ emptyText: <Empty description="No hay registros con esos filtros" /> }}
        />
      </Card>
    </Layout>
  );
}
