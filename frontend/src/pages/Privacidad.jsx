import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Skeleton, Result } from 'antd';
import { ArrowLeftOutlined, PrinterOutlined } from '@ant-design/icons';
import { getPrivacidad } from '../services/servicios.js';
import { formatFecha } from '../theme.js';
import logoHorizontal from '../assets/logo-horizontal.png';

/** Aviso de privacidad (página pública: se puede abrir sin iniciar sesión) */
export default function Privacidad() {
  const [aviso, setAviso] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    document.title = 'Aviso de privacidad · SSC Estancia Vieja';
    getPrivacidad().then(({ data }) => setAviso(data)).catch(() => setError(true));
  }, []);

  return (
    <div className="privacidad">
      <div className="privacidad-barra no-imprimir">
        <Link to={localStorage.getItem('token') ? '/' : '/login'}>
          <Button type="text" icon={<ArrowLeftOutlined />}>Volver</Button>
        </Link>
        <Button icon={<PrinterOutlined />} onClick={() => window.print()} disabled={!aviso}>Imprimir</Button>
      </div>

      <article className="privacidad-hoja">
        <img src={logoHorizontal} alt="IESS · Seguro Social Campesino" className="privacidad-logo" />
        {error ? (
          <Result status="warning" title="No se pudo cargar el aviso" subTitle="Revisa tu conexión e inténtalo de nuevo." />
        ) : !aviso ? (
          <Skeleton active paragraph={{ rows: 14 }} />
        ) : (
          <>
            <h1>{aviso.titulo}</h1>
            <p className="privacidad-org">{aviso.organizacion} · Actualizado el {formatFecha(aviso.version)}</p>
            <p>{aviso.introduccion}</p>
            {aviso.secciones.map((s) => (
              <section key={s.titulo}>
                <h2>{s.titulo}</h2>
                {(s.texto || []).map((t) => <p key={t}>{t}</p>)}
                {s.lista?.length > 0 && <ul>{s.lista.map((l) => <li key={l}>{l}</li>)}</ul>}
                {(s.texto_final || []).map((t) => <p key={t}>{t}</p>)}
              </section>
            ))}
          </>
        )}
      </article>
    </div>
  );
}
