import { useState, useEffect } from 'react';
import '../styles/dashboard.css';

const API_RUTAS_URL = 'http://localhost:3000/rutas';

export default function DashboardScreen({
  user,
  onLogout,
  onOpenRutas,
  onOpenAdminRutas,
}) {
  const [balance, setBalance] = useState(15500);
  const [statusMsg, setStatusMsg] = useState('');
  const [rutasBackend, setRutasBackend] = useState([]);
  const [cargandoRutas, setCargandoRutas] = useState(true);
  const [errorRutas, setErrorRutas] = useState('');

  // Bloquea volver atrás con el navegador y fuerza recarga si se restaura desde caché
  useEffect(() => {
    window.history.pushState(null, '', window.location.href);

    const handlePopState = () => {
      window.history.pushState(null, '', window.location.href);
    };

    const handlePageShow = (event) => {
      if (event.persisted) {
        window.location.reload();
      }
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('pageshow', handlePageShow);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, []);

  // Carga las rutas desde el backend GET /rutas
  useEffect(() => {
    let cancelado = false;

    const cargarRutas = async () => {
      setCargandoRutas(true);
      setErrorRutas('');

      try {
        const response = await fetch(API_RUTAS_URL, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
          },
          credentials: 'include',
        });

        const dataJson = await response.json().catch(() => null);

        if (!response.ok) {
          throw new Error(dataJson?.message || 'No se pudieron cargar las rutas.');
        }

        const lista = Array.isArray(dataJson?.data)
          ? dataJson.data
          : Array.isArray(dataJson)
            ? dataJson
            : [];

        if (!cancelado) {
          setRutasBackend(lista);
        }
      } catch (error) {
        if (!cancelado) {
          setErrorRutas(error.message || 'Error al obtener /rutas.');
          setRutasBackend([]);
        }
      } finally {
        if (!cancelado) {
          setCargandoRutas(false);
        }
      }
    };

    cargarRutas();

    return () => {
      cancelado = true;
    };
  }, []);

  // Total de buses en movimiento calculado desde las rutas activas de GET /rutas
  const flotaEnMovimiento = rutasBackend
    .filter((ruta) => ruta.estado !== false)
    .reduce((total, ruta) => total + (Number(ruta.buses_activos) || 0), 0);

  // Normalizamos el rol que llega del backend ('PASAJERO' o 'ADMIN')
  const normalizedRole = (user?.role || user?.rol || 'PASAJERO').toUpperCase();
  const isAdmin = normalizedRole === 'ADMIN';
  const roleClass = isAdmin ? 'admin' : 'pasajero';

  const handleRecharge = () => {
    setBalance((prev) => prev + 5000);
    setStatusMsg('Pasarela PSE activada correctamente (+$5.000 COP).');
  };

  const handleSeleccionarRuta = (ruta) => {
    const idRuta = String(ruta?.id_ruta ?? ruta?.id ?? '');
    if (idRuta) {
      sessionStorage.setItem('seti_ruta_seleccionada', idRuta);
    }
    if (onOpenRutas) {
      onOpenRutas(ruta);
    }
  };

  const handleLogout = () => {
    localStorage.clear();
    sessionStorage.clear();

    if (onLogout) {
      onLogout();
    }

    window.location.replace('/');
  };

  return (
    <div className="screen-content dashboard-screen">
      <h2 className="dashboard-greeting">
        Hola, {user?.email || 'pasajero_movil@armenia.gov.co'}
      </h2>

      <div className="dashboard-profile-row">
        <span>Perfil:</span>
        <span className={`role-badge role-${roleClass}`}>
          {normalizedRole}
        </span>
      </div>

      {statusMsg && (
        <div className="alert-message alert-success">
          {statusMsg}
        </div>
      )}

      {!isAdmin && (
        <div>
          <div className="virtual-card">
            <div className="card-chip">💳 SETI VIRTUAL</div>
            <div className="card-number">4588 •••• •••• 9012</div>
            <div className="card-label">SALDO DISPONIBLE</div>
            <div className="card-balance">
              ${balance.toLocaleString('es-CO')} COP
            </div>
          </div>

          <button
            type="button"
            className="btn-consultar-rutas"
            onClick={() => {
              sessionStorage.removeItem('seti_ruta_seleccionada');
              onOpenRutas && onOpenRutas(null);
            }}
          >
            <span>🚌</span> Consultar rutas activas
          </button>

          <div className="rutas-proximas-lista">
            {cargandoRutas ? (
              <p style={{ textAlign: 'center', color: '#666', fontSize: '0.8rem', padding: '10px' }}>
                Cargando rutas...
              </p>
            ) : errorRutas ? (
              <p style={{ textAlign: 'center', color: '#d9534f', fontSize: '0.8rem', padding: '10px' }}>
                {errorRutas}
              </p>
            ) : rutasBackend.length === 0 ? (
              <p style={{ textAlign: 'center', color: '#666', fontSize: '0.8rem', padding: '10px' }}>
                No hay rutas registradas en la base de datos.
              </p>
            ) : (
              rutasBackend.map((ruta, idx) => (
                <div
                  key={ruta.id_ruta ?? idx}
                  className="ruta-eta-card"
                  onClick={() => handleSeleccionarRuta(ruta)}
                >
                  <div className="ruta-eta-nombre">
                    {ruta.nombre_ruta || `Ruta ${ruta.id_ruta ?? idx + 1}`}
                  </div>
                  <div className="ruta-eta-tiempo">
                    ⏱️ {ruta.corredor_vial ? `${ruta.corredor_vial} · ` : ''}
                    {ruta.buses_activos ? `${ruta.buses_activos} buses activos` : 'Ver recorrido'}
                  </div>
                </div>
              ))
            )}
          </div>

          <button
            type="button"
            className="btn-recargar-pasaje"
            onClick={handleRecharge}
          >
            Recargar Pasaje Virtual
          </button>
        </div>
      )}

      {isAdmin && (
        <div className="dashboard-role-card">
          <h3 style={{ fontSize: '1rem', color: 'var(--primary-blue)' }}>
            ⚙️ Consola de Control Móvil
          </h3>
          <p style={{ fontSize: '0.85rem', marginTop: '8px' }}>
            Flota en movimiento:{' '}
            <b>
              {cargandoRutas
                ? 'Cargando...'
                : `${flotaEnMovimiento} ${flotaEnMovimiento === 1 ? 'Bus' : 'Buses'}`}
            </b>
          </p>

          <button
            type="button"
            className="btn-consultar-rutas"
            style={{ marginTop: '14px', marginBottom: 0 }}
            onClick={onOpenAdminRutas}
          >
            <span>🛰️</span> Gestionar y Seguir Rutas
          </button>
        </div>
      )}

      <button
        type="button"
        className="btn-primary"
        style={{ marginTop: '16px', backgroundColor: '#555555' }}
        onClick={handleLogout}
      >
        Cerrar Sesión
      </button>
    </div>
  );
}