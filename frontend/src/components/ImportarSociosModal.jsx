import { useState } from 'react';
import {
  Modal, Steps, Upload, Button, Select, DatePicker, Alert, Table, Segmented, Result, Form, Row, Col, message,
} from 'antd';
import {
  CloudUploadOutlined, DownloadOutlined, FileExcelOutlined, CheckCircleOutlined,
  ExclamationCircleOutlined, UserSwitchOutlined, TeamOutlined, ArrowLeftOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { importarSocios, descargarPlantillaSocios } from '../services/servicios.js';
import { ModalTitle, Pill, StatCard, StatGrid } from './ui.jsx';
import { colors, formatFecha } from '../theme.js';

const ESTADOS = {
  nuevo:     { texto: 'Se importará', tone: 'success' },
  existente: { texto: 'Ya registrado', tone: 'neutral' },
  error:     { texto: 'Con errores', tone: 'danger' },
};

const NOMBRE_CAMPO = {
  categoria: 'Categoría', telefono: 'Teléfono', direccion: 'Dirección', correo_personal: 'Correo',
  fecha_nacimiento: 'Fecha de nacimiento', fecha_ingreso: 'Fecha de ingreso',
};

/** Importación masiva de socios desde Excel: elegir archivo → revisar → importar */
export default function ImportarSociosModal({ open, onClose, onImportados, categorias = [] }) {
  const [paso, setPaso] = useState(0);
  const [archivo, setArchivo] = useState(null);
  const [categoriaDefecto, setCategoriaDefecto] = useState();
  const [fechaDefecto, setFechaDefecto] = useState(null);
  const [revision, setRevision] = useState(null);
  const [filtro, setFiltro] = useState('todos');
  const [cargando, setCargando] = useState(false);
  const [importados, setImportados] = useState(0);

  function reiniciar() {
    setPaso(0); setArchivo(null); setRevision(null); setFiltro('todos'); setImportados(0);
  }

  function cerrar() {
    if (importados) onImportados?.();
    reiniciar();
    onClose();
  }

  async function plantilla() {
    try {
      const { data } = await descargarPlantillaSocios();
      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'plantilla-socios.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      message.error('No se pudo descargar la plantilla');
    }
  }

  function datosFormulario(confirmar) {
    const fd = new FormData();
    fd.append('archivo', archivo);
    if (categoriaDefecto) fd.append('id_categoria_defecto', categoriaDefecto);
    if (fechaDefecto) fd.append('fecha_ingreso_defecto', fechaDefecto.format('YYYY-MM-DD'));
    if (confirmar) fd.append('confirmar', '1');
    return fd;
  }

  async function revisar() {
    setCargando(true);
    try {
      const { data } = await importarSocios(datosFormulario(false));
      setRevision(data);
      setFiltro(data.resumen.errores ? 'error' : 'todos');
      setPaso(1);
    } catch (err) {
      const e = err.response?.data;
      message.error(e?.errors ? Object.values(e.errors)[0][0] : (e?.mensaje || 'No se pudo leer el archivo'));
    } finally {
      setCargando(false);
    }
  }

  async function importar() {
    setCargando(true);
    try {
      const { data } = await importarSocios(datosFormulario(true));
      setImportados(data.importados);
      setPaso(2);
    } catch (err) {
      message.error(err.response?.data?.mensaje || 'No se pudo completar la importación');
    } finally {
      setCargando(false);
    }
  }

  const r = revision?.resumen;
  const filas = (revision?.filas || []).filter((f) =>
    filtro === 'todos' || f.estado === filtro || (filtro === 'avisos' && f.estado === 'nuevo' && f.avisos.length));

  const columnas = [
    { title: 'Fila', dataIndex: 'fila', width: 64, render: (v) => <span className="num" style={{ color: colors.textMuted }}>{v}</span> },
    { title: 'Cédula', render: (_, f) => <span className="num">{f.datos.cedula || '—'}</span>, width: 120 },
    { title: 'Nombres', render: (_, f) => f.datos.nombres_completos || '—' },
    { title: 'Categoría', render: (_, f) => f.datos.id_categoria ? f.datos.categoria : <span style={{ color: colors.textLight }}>{f.datos.categoria || '—'}</span>, responsive: ['md'] },
    { title: 'Ingreso', render: (_, f) => formatFecha(f.datos.fecha_ingreso), width: 110, responsive: ['lg'] },
    { title: 'Estado', width: 140, render: (_, f) => <Pill tone={ESTADOS[f.estado].tone}>{ESTADOS[f.estado].texto}</Pill> },
    {
      title: 'Observaciones',
      render: (_, f) => (
        <div style={{ display: 'grid', gap: 2, fontSize: 13 }}>
          {f.problemas.map((p) => <span key={p} style={{ color: colors.danger }}>{p}</span>)}
          {f.avisos.map((a) => <span key={a} style={{ color: f.estado === 'existente' ? colors.textMuted : colors.warning }}>{a}</span>)}
        </div>
      ),
    },
  ];

  const pie = paso === 0 ? [
    <Button key="c" onClick={cerrar}>Cancelar</Button>,
    <Button key="r" type="primary" disabled={!archivo} loading={cargando} onClick={revisar}>Revisar archivo</Button>,
  ] : paso === 1 ? [
    <Button key="v" icon={<ArrowLeftOutlined />} onClick={() => setPaso(0)}>Elegir otro archivo</Button>,
    <Button key="i" type="primary" disabled={!r?.nuevos} loading={cargando} onClick={importar}>
      {r?.nuevos ? `Importar ${r.nuevos} ${r.nuevos === 1 ? 'socio' : 'socios'}` : 'No hay socios nuevos'}
    </Button>,
  ] : [
    <Button key="ok" type="primary" onClick={cerrar}>Listo</Button>,
  ];

  return (
    <Modal
      open={open}
      onCancel={cerrar}
      width={paso === 1 ? 1100 : 640}
      title={<ModalTitle icon={<FileExcelOutlined />} title="Importar socios desde Excel" sub="Registra muchos socios de una vez" tone="success" />}
      footer={pie}
      destroyOnHidden
      maskClosable={false}
    >
      <Steps size="small" current={paso} style={{ margin: '8px 0 20px' }}
        items={[{ title: 'Archivo' }, { title: 'Revisión' }, { title: 'Listo' }]} />

      {paso === 0 && (
        <>
          <Alert type="info" showIcon style={{ marginBottom: 16 }}
            title="Usa la plantilla o tu propio Excel"
            description={<>
              Se necesitan al menos las columnas <b>Cédula</b> y <b>Nombres</b> (o Apellidos y Nombres por separado).
              También se reconocen Categoría, Teléfono/Celular, Dirección, Correo, Fecha de nacimiento y Fecha de ingreso,
              en cualquier orden. Antes de guardar podrás revisar fila por fila.
              <div style={{ marginTop: 8 }}>
                <Button size="small" icon={<DownloadOutlined />} onClick={plantilla}>Descargar plantilla</Button>
              </div>
            </>}
          />

          <Upload.Dragger
            accept=".xlsx,.csv"
            maxCount={1}
            beforeUpload={(f) => { setArchivo(f); return false; }}
            onRemove={() => setArchivo(null)}
            fileList={archivo ? [{ uid: '1', name: archivo.name, status: 'done' }] : []}
          >
            <p className="ant-upload-drag-icon"><CloudUploadOutlined /></p>
            <p className="ant-upload-text">Arrastra aquí el archivo o haz clic para elegirlo</p>
            <p className="ant-upload-hint">Excel (.xlsx) o CSV · máximo 3 000 socios</p>
          </Upload.Dragger>

          <Form layout="vertical" style={{ marginTop: 16 }}>
            <Row gutter={12}>
              <Col xs={24} sm={14}>
                <Form.Item label="Categoría si la fila no tiene" extra="Opcional. Sin esto, las filas sin categoría se marcan con error.">
                  <Select allowClear placeholder="Ninguna" value={categoriaDefecto} onChange={setCategoriaDefecto}
                    options={categorias.filter((c) => c.estado_activo !== false).map((c) => ({
                      value: c.id, label: `${c.nombre_categoria} · $${parseFloat(c.cuota_mensual).toFixed(2)}`,
                    }))} />
                </Form.Item>
              </Col>
              <Col xs={24} sm={10}>
                <Form.Item label="Fecha de ingreso si falta" extra="Opcional. Si se deja vacío: hoy.">
                  <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" value={fechaDefecto} onChange={setFechaDefecto}
                    disabledDate={(d) => d && d.isAfter(dayjs(), 'day')} placeholder="Hoy" />
                </Form.Item>
              </Col>
            </Row>
          </Form>
        </>
      )}

      {paso === 1 && r && (
        <>
          <StatGrid min={180}>
            <StatCard label="Se importarán" value={r.nuevos} icon={<CheckCircleOutlined />} tone="success"
              hint={r.con_avisos ? `${r.con_avisos} con algún dato corregido o en blanco` : 'Todo correcto'} />
            <StatCard label="Con errores" value={r.errores} icon={<ExclamationCircleOutlined />} tone={r.errores ? 'danger' : 'neutral'}
              hint={r.errores ? 'No se importan: corrígelas en el Excel' : 'Ninguna'} />
            <StatCard label="Ya registrados" value={r.existentes} icon={<UserSwitchOutlined />} tone="neutral" hint="Se omiten, no se duplican" />
            <StatCard label="Filas leídas" value={r.total} icon={<TeamOutlined />} tone="primary" />
          </StatGrid>

          {revision.columnas.faltantes.length > 0 && (
            <Alert type="warning" showIcon style={{ margin: '12px 0' }}
              title={`El archivo no tiene: ${revision.columnas.faltantes.join(', ')}`}
              description={revision.columnas.faltantes.includes('Categoría')
                ? (categoriaDefecto ? 'Se usará la categoría elegida para todos.' : 'Vuelve atrás y elige una categoría para asignar a todos, o agrega la columna en el Excel.')
                : 'Esos datos quedarán en blanco y se pueden completar después en la ficha de cada socio.'} />
          )}
          {r.errores > 0 && r.nuevos > 0 && (
            <Alert type="info" showIcon style={{ margin: '12px 0' }}
              title="Puedes importar ahora los correctos y luego los demás"
              description="Corrige las filas con errores en el Excel y vuelve a subir el mismo archivo: los socios ya importados se omiten automáticamente." />
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '12px 0', gap: 8, flexWrap: 'wrap' }}>
            <Segmented value={filtro} onChange={setFiltro} options={[
              { value: 'todos', label: `Todas (${r.total})` },
              { value: 'error', label: `Con errores (${r.errores})` },
              { value: 'avisos', label: `Con avisos (${r.con_avisos})` },
              { value: 'existente', label: `Ya registrados (${r.existentes})` },
            ]} />
            <span style={{ color: colors.textMuted, fontSize: 13 }}>
              Columnas reconocidas: {Object.keys(revision.columnas.detectadas).length}
              {' · '}
              {Object.entries(revision.columnas.detectadas)
                .filter(([k]) => NOMBRE_CAMPO[k]).map(([k, v]) => `${NOMBRE_CAMPO[k]} ← "${v}"`).join(', ') || 'solo cédula y nombres'}
            </span>
          </div>

          <Table size="small" rowKey="fila" columns={columnas} dataSource={filas}
            pagination={{ pageSize: 8, showSizeChanger: false, hideOnSinglePage: true }}
            scroll={{ x: 800 }} locale={{ emptyText: 'No hay filas en este grupo' }} />
        </>
      )}

      {paso === 2 && (
        <Result status="success"
          title={importados ? `Se importaron ${importados} ${importados === 1 ? 'socio' : 'socios'}` : 'No había socios nuevos'}
          subTitle={<>
            Quedaron como <b>activos</b>: desde el próximo ciclo se les generan cuotas automáticamente.
            {r?.errores ? ` Las ${r.errores} filas con errores no se importaron.` : ''}
          </>} />
      )}
    </Modal>
  );
}
