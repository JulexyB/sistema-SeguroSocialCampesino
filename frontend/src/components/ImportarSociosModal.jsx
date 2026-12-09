import { useState } from 'react';
import {
  Modal, Steps, Upload, Button, Select, DatePicker, Alert, Table, Segmented, Result, Form, Row, Col, Checkbox, message,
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
  fecha_nacimiento: 'Fecha de nacimiento', genero: 'Género', lugar_nacimiento: 'Lugar de nacimiento',
  fecha_ingreso: 'Fecha de ingreso',
};

/** Revisión del padrón físico (Cuadro de control de aportes): activos + jubilados, sin cédula */
function RevisionPadron({ revision, filtro, setFiltro, cargando }) {
  const r = revision.resumen;
  const filas = revision.filas.filter((f) =>
    filtro === 'todos' || f.estado === filtro || (filtro === 'avisos' && f.avisos.length)
    || (filtro === 'jubilados' && f.datos.numero_jubilado != null));
  const tonoEstado = { Activo: 'success', Fallecido: 'neutral', Retirado: 'danger', Inactivo: 'warning' };

  const columnas = [
    { title: 'Nº', width: 70, render: (_, f) => <b className="num">{f.datos.numero_socio ?? '—'}</b> },
    { title: 'Nº jub.', width: 76, responsive: ['md'], render: (_, f) => <span className="num">{f.datos.numero_jubilado ?? ''}</span> },
    {
      title: 'Apellidos y nombres',
      render: (_, f) => (
        <div>
          <div>{f.datos.nombres_completos}</div>
          {f.registrado_como && <div style={{ fontSize: 12, color: colors.textMuted }}>En el sistema: {f.registrado_como}</div>}
        </div>
      ),
    },
    { title: 'Encuesta', width: 100, responsive: ['lg'], render: (_, f) => <span className="num">{f.datos.numero_afiliacion ?? ''}</span> },
    {
      title: 'Categoría', width: 170, responsive: ['md'],
      render: (_, f) => (f.estado === 'existente' ? <span style={{ color: colors.textMuted }}>La que ya tiene</span>
        : f.datos.categoria_por_confirmar ? <Pill tone="warning" dot={false}>Por confirmar</Pill> : f.datos.categoria),
    },
    { title: 'Estado', width: 100, render: (_, f) => <Pill tone={tonoEstado[f.estado_actividad]}>{f.estado_actividad}</Pill> },
    { title: 'Observación', width: 150, responsive: ['lg'], render: (_, f) => <span style={{ fontSize: 12.5 }}>{f.datos.observacion}</span> },
    {
      title: '', width: 260,
      render: (_, f) => (
        <div style={{ display: 'grid', gap: 2, fontSize: 12.5 }}>
          <Pill tone={ESTADOS[f.estado].tone}>{f.estado === 'existente' && f.completar.length ? 'Se completan sus números' : ESTADOS[f.estado].texto}</Pill>
          {f.avisos.map((a) => <span key={a} style={{ color: f.estado === 'error' ? colors.danger : colors.warning }}>{a}</span>)}
        </div>
      ),
    },
  ];

  return (
    <>
      <Alert type="info" showIcon style={{ marginBottom: 14 }}
        title="Se reconoció el padrón de la organización (Cuadro de control de aportes)"
        description={<>
          Se importa <b>tal cual</b>: el N° de cada hoja es el número del socio, y quien aparece en las dos hojas queda como
          una sola persona con los dos números. La hoja de <b>activos</b> es de quienes pagan <b>$5,75</b> (Comuneros y Seguridad Social);
          los de la <b>otra hoja</b> pagan $2 o $1,75: si la columna <b>Valor que paga</b> lo indica, van a esa categoría; si está vacía,
          quedan con la <b>categoría por confirmar</b> (sin cuotas) hasta que la Secretaría la confirme en su ficha.
          Letras de la observación: <b>F</b> fallecido, <b>E</b> egresado y <b>R</b> retirado (se registran como retirados), <b>J.P.</b> jubilado.
          La observación y la nota se guardan tal cual.
        </>} />
      {r.por_categoria && Object.keys(r.por_categoria).length > 0 && (
        <div style={{ color: colors.textMuted, fontSize: 13, marginBottom: 10 }}>
          Socios nuevos por categoría: {Object.entries(r.por_categoria).map(([c, n]) => `${c}: ${n}`).join(' · ')}
        </div>
      )}
      <StatGrid min={170}>
        <StatCard label="Socios nuevos" value={r.nuevos} icon={<CheckCircleOutlined />} tone="success"
          hint={`${r.cuota_575 ?? 0} activos de $5,75 · ${r.por_confirmar} por confirmar`} />
        <StatCard label="Ya registrados" value={r.existentes} icon={<UserSwitchOutlined />} tone="neutral"
          hint={r.por_completar ? `Se completan los números de ${r.por_completar}` : 'Sin cambios'} />
        <StatCard label="En las dos hojas" value={r.unidos} icon={<TeamOutlined />} tone="primary" hint="Una sola persona con los dos números" />
        <StatCard label="Fallecidos / retirados" value={`${r.fallecidos} / ${r.retirados}`} icon={<ExclamationCircleOutlined />} tone="neutral"
          hint="Retirados incluye a los egresados (E)" />
      </StatGrid>
      <div style={{ color: colors.textMuted, fontSize: 13, margin: '10px 0' }}>
        Hojas: {revision.hojas.map((h) => `${h.nombre} (${h.socios} ${h.tipo === 'jubilados' ? 'jubilados' : 'socios'})`).join(' · ')}
      </div>
      <Segmented value={filtro} onChange={setFiltro} style={{ marginBottom: 12 }} options={[
        { value: 'todos', label: `Todos (${r.personas})` },
        { value: 'avisos', label: `Para revisar (${r.con_avisos})` },
        { value: 'existente', label: `Ya registrados (${r.existentes})` },
        { value: 'jubilados', label: 'Jubilados' },
        ...(r.errores ? [{ value: 'error', label: `No se importan (${r.errores})` }] : []),
      ]} />
      <Table size="small" rowKey={(f) => f.ubicacion} columns={columnas} dataSource={filas} loading={cargando}
        pagination={{ pageSize: 10, showSizeChanger: false, hideOnSinglePage: true }}
        scroll={{ x: 900 }} locale={{ emptyText: 'No hay socios en este grupo' }} />
    </>
  );
}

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
  const [completados, setCompletados] = useState(0);
  const [completar, setCompletar] = useState(true);   // llenar datos vacíos de socios ya registrados
  const [categoriasHojas, setCategoriasHojas] = useState({});   // { 'NOMBRE DE HOJA': id_categoria }

  function reiniciar() {
    setPaso(0); setArchivo(null); setRevision(null); setFiltro('todos'); setImportados(0); setCompletados(0); setCompletar(true); setCategoriasHojas({});
  }

  function cerrar() {
    if (importados || completados) onImportados?.();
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

  function datosFormulario(confirmar, porHoja = categoriasHojas) {
    const fd = new FormData();
    fd.append('archivo', archivo);
    if (categoriaDefecto) fd.append('id_categoria_defecto', categoriaDefecto);
    if (fechaDefecto) fd.append('fecha_ingreso_defecto', fechaDefecto.format('YYYY-MM-DD'));
    if (Object.keys(porHoja).length) fd.append('categorias_hojas', JSON.stringify(porHoja));
    if (confirmar) fd.append('confirmar', '1');
    if (confirmar && completar) fd.append('completar', '1');
    return fd;
  }

  async function revisar(porHoja = categoriasHojas) {
    setCargando(true);
    try {
      const { data } = await importarSocios(datosFormulario(false, porHoja));
      setRevision(data);
      if (paso === 0) setFiltro(data.formato === 'padron' ? (data.resumen.con_avisos ? 'avisos' : 'todos') : (data.resumen.errores ? 'error' : 'todos'));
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
      setCompletados(data.completados || 0);
      setPaso(2);
    } catch (err) {
      message.error(err.response?.data?.mensaje || 'No se pudo completar la importación');
    } finally {
      setCargando(false);
    }
  }

  function elegirCategoriaHoja(hoja, id) {
    const nuevo = { ...categoriasHojas };
    if (id) nuevo[hoja] = id; else delete nuevo[hoja];
    setCategoriasHojas(nuevo);
    revisar(nuevo);
  }

  const r = revision?.resumen;
  const esPadron = revision?.formato === 'padron';
  const aCompletar = (completar || esPadron) ? (r?.por_completar || 0) : 0;
  const hojas = revision?.hojas || [];
  const variasHojas = hojas.length > 1 || (hojas.length === 1 && hojas[0].nombre && hojas[0].origen !== 'defecto');
  const opcionesCategoria = categorias.filter((c) => c.estado_activo !== false).map((c) => ({
    value: c.id, label: `${c.nombre_categoria} · $${parseFloat(c.cuota_mensual).toFixed(2)}`,
  }));
  const filas = (revision?.filas || []).filter((f) =>
    filtro === 'todos' || f.estado === filtro || (filtro === 'avisos' && f.estado === 'nuevo' && f.avisos.length));

  const columnas = [
    ...(variasHojas ? [{ title: 'Hoja', dataIndex: 'hoja', width: 150, ellipsis: true, responsive: ['md'] }] : []),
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
    <Button key="r" type="primary" disabled={!archivo} loading={cargando} onClick={() => revisar()}>Revisar archivo</Button>,
  ] : paso === 1 ? [
    <Button key="v" icon={<ArrowLeftOutlined />} onClick={() => setPaso(0)}>Elegir otro archivo</Button>,
    <Button key="i" type="primary" disabled={!r?.nuevos && !aCompletar} loading={cargando} onClick={importar}>
      {r?.nuevos
        ? `Importar ${r.nuevos} ${r.nuevos === 1 ? 'socio' : 'socios'}${aCompletar ? ` y completar ${aCompletar}` : ''}`
        : aCompletar ? `Completar datos de ${aCompletar} ${aCompletar === 1 ? 'socio' : 'socios'}` : 'No hay socios nuevos'}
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
              Se leen <b>todas las hojas</b>: si tienes una hoja por categoría (por ejemplo «SOLO COMUNEROS», «JUBILADOS SSC»),
              cada socio toma la categoría de su hoja. Se necesitan al menos las columnas <b>Cédula</b> y <b>Nombres</b>;
              también se reconocen Teléfono, Correo, Dirección y las fechas de nacimiento e ingreso, en cualquier orden.
              Antes de guardar podrás revisar fila por fila. También se reconoce el <b>padrón de la organización</b>
              («Cuadro de control de aportes»: N°, apellidos y nombres, N° de encuesta o de carpeta).
              <div style={{ marginTop: 8 }}>
                <Button size="small" icon={<DownloadOutlined />} onClick={plantilla}>Descargar plantilla</Button>
              </div>
            </>}
          />

          <Upload.Dragger
            accept=".xlsx,.csv"
            maxCount={1}
            beforeUpload={(f) => { setArchivo(f); setCategoriasHojas({}); return false; }}
            onRemove={() => { setArchivo(null); setCategoriasHojas({}); }}
            fileList={archivo ? [{ uid: '1', name: archivo.name, status: 'done' }] : []}
          >
            <p className="ant-upload-drag-icon"><CloudUploadOutlined /></p>
            <p className="ant-upload-text">Arrastra aquí el archivo o haz clic para elegirlo</p>
            <p className="ant-upload-hint">Excel (.xlsx) o CSV · máximo 3 000 socios</p>
          </Upload.Dragger>

          <Form layout="vertical" style={{ marginTop: 16 }}>
            <Row gutter={12}>
              <Col xs={24} sm={14}>
                <Form.Item label="Categoría si no se reconoce" extra="Opcional. Si tu Excel tiene una hoja por categoría, se reconoce sola por el nombre de la hoja.">
                  <Select allowClear placeholder="Ninguna" value={categoriaDefecto} onChange={setCategoriaDefecto}
                    options={opcionesCategoria} />
                </Form.Item>
              </Col>
              <Col xs={24} sm={10}>
                <Form.Item label="Fecha de ingreso si falta" extra="Opcional. Si se deja vacío, queda en blanco para completarla después.">
                  <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" value={fechaDefecto} onChange={setFechaDefecto}
                    disabledDate={(d) => d && d.isAfter(dayjs(), 'day')} placeholder="En blanco" />
                </Form.Item>
              </Col>
            </Row>
          </Form>
        </>
      )}

      {paso === 1 && r && esPadron && (
        <RevisionPadron revision={revision} filtro={filtro} setFiltro={setFiltro} cargando={cargando} />
      )}

      {paso === 1 && r && !esPadron && (
        <>
          <StatGrid min={180}>
            <StatCard label="Se importarán" value={r.nuevos} icon={<CheckCircleOutlined />} tone="success"
              hint={r.con_avisos ? `${r.con_avisos} con algún dato corregido o en blanco` : 'Todo correcto'} />
            <StatCard label="Con errores" value={r.errores} icon={<ExclamationCircleOutlined />} tone={r.errores ? 'danger' : 'neutral'}
              hint={r.errores ? 'No se importan: corrígelas en el Excel' : 'Ninguna'} />
            <StatCard label="Ya registrados" value={r.existentes} icon={<UserSwitchOutlined />} tone="neutral" hint="Se omiten, no se duplican" />
            <StatCard label="Filas leídas" value={r.total} icon={<TeamOutlined />} tone="primary"
              hint={hojas.length > 1 ? `En ${hojas.length} hojas` : undefined} />
          </StatGrid>

          {variasHojas && (
            <div className="import-hojas">
              <div className="import-hojas-titulo">
                <b>Hojas del archivo</b>
                <span>Cada socio toma la categoría de su hoja. Revisa que sea la correcta; si no, cámbiala.</span>
              </div>
              {hojas.map((h) => (
                <div key={h.nombre} className={`import-hoja${h.id_categoria ? '' : ' falta'}`}>
                  <div className="import-hoja-nombre">
                    <FileExcelOutlined style={{ color: colors.success }} />
                    <div>
                      <div className="n">{h.nombre}</div>
                      <div className="s">{h.socios} {h.socios === 1 ? 'socio' : 'socios'}{h.tiene_columna_categoria ? ' · las filas con categoría propia la conservan' : ''}</div>
                    </div>
                  </div>
                  <Select
                    style={{ width: '100%', maxWidth: 340 }}
                    placeholder="Elige la categoría"
                    status={h.id_categoria ? undefined : 'error'}
                    value={h.id_categoria ?? undefined}
                    onChange={(id) => elegirCategoriaHoja(h.nombre, id)}
                    options={opcionesCategoria}
                    disabled={cargando}
                  />
                  <span className="import-hoja-origen">
                    {h.id_categoria
                      ? <Pill tone={h.origen === 'elegida' ? 'primary' : h.origen === 'defecto' ? 'warning' : 'success'}>
                          {{ hoja: 'Por el nombre de la hoja', titulo: 'Por el título de la hoja', elegida: 'Elegida por ti', defecto: 'Categoría por defecto' }[h.origen]}
                        </Pill>
                      : <Pill tone="danger">Elige la categoría</Pill>}
                  </span>
                </div>
              ))}
              {revision.hojas_sin_datos?.length > 0 && (
                <div className="import-hojas-vacias">
                  Hojas sin socios (se ignoran): {revision.hojas_sin_datos.join(', ')}
                </div>
              )}
            </div>
          )}

          {revision.columnas.faltantes.length > 0 && (
            <Alert type={revision.columnas.faltantes.includes('Categoría') ? 'warning' : 'info'} showIcon style={{ margin: '12px 0' }}
              title={`El archivo no tiene: ${revision.columnas.faltantes.join(', ')}`}
              description={<>
                {revision.columnas.faltantes.includes('Categoría') && (variasHojas
                  ? 'Elige arriba la categoría de las hojas marcadas en rojo. '
                  : 'Vuelve atrás y elige una categoría para asignar a todos, o agrega la columna en el Excel. ')}
                {revision.columnas.faltantes.some((c) => c !== 'Categoría') && 'Los demás datos quedan en blanco y se completan después en la ficha de cada socio'}
                {revision.columnas.faltantes.includes('Fecha de ingreso') && (fechaDefecto ? ` (como fecha de ingreso se usa ${fechaDefecto.format('DD/MM/YYYY')})` : ' (la fecha de ingreso queda en blanco)')}
                {revision.columnas.faltantes.some((c) => c !== 'Categoría') && '.'}
              </>} />
          )}
          {r.por_completar > 0 && (
            <div className="import-completar">
              <Checkbox checked={completar} onChange={(e) => setCompletar(e.target.checked)}>
                <b>Completar los datos que faltan en {r.por_completar} {r.por_completar === 1 ? 'socio ya registrado' : 'socios ya registrados'}</b>
              </Checkbox>
              <div className="s">
                Por ejemplo género, lugar de nacimiento o teléfono que el sistema no tiene y que sí están en el archivo.
                Solo se llenan los datos vacíos: nunca se reemplaza lo que ya está registrado.
              </div>
            </div>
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

          <Table size="small" rowKey={(f) => `${f.hoja}|${f.fila}`} columns={columnas} dataSource={filas} loading={cargando}
            pagination={{ pageSize: 8, showSizeChanger: false, hideOnSinglePage: true }}
            scroll={{ x: 800 }} locale={{ emptyText: 'No hay filas en este grupo' }} />
        </>
      )}

      {paso === 2 && (
        <Result status="success"
          title={[
            importados ? `Se importaron ${importados} ${importados === 1 ? 'socio' : 'socios'}` : null,
            completados ? `${importados ? 'se completaron' : 'Se completaron'} los datos de ${completados} ${completados === 1 ? 'socio' : 'socios'}` : null,
          ].filter(Boolean).join(' y ') || 'No había cambios que guardar'}
          subTitle={<>
            {importados > 0 && esPadron && <>
              Los socios con <b>categoría por confirmar</b> aparecen marcados en la lista de Socios: confirma su categoría en su ficha
              (por ejemplo cuando vengan a pagar) y desde ahí se les generan sus cuotas. </>}
            {importados > 0 && !esPadron && <>Los nuevos quedaron como <b>activos</b>: desde el próximo ciclo se les generan cuotas automáticamente. </>}
            {completados > 0 && 'Los datos que ya tenían no se modificaron. '}
            {r?.errores ? `Las ${r.errores} filas con errores no se importaron.` : ''}
          </>} />
      )}
    </Modal>
  );
}
