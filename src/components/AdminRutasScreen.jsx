import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { corredoresArmenia } from '../data/rutasData';
import '../styles/admin-rutas.css';

const API_RUTAS_URL = 'http://localhost:3000/rutas';

const RECORRIDO_BASE_ARMENIA = [
  [4.5338, -75.6811],
  [4.5365, -75.6885],
  [4.5392, -75.6950],
  [4.5425, -75.7020],
  [4.5460, -75.7095],
];

const COLORES_LINEA = {
  naranja: '#f97316',
  orange: '#f97316',
  rojo: '#ef4444',
  red: '#ef4444',
  azul: '#0284c7',
  blue: '#0284c7',
  verde: '#16a34a',
  green: '#16a34a',
  amarillo: '#eab308',
  morado: '#9333ea',
};

const resolverColorHex = (colorLinea) => {
  if (!colorLinea) return '#00a8cc';
  if (colorLinea.startsWith('#')) return colorLinea;
  return COLORES_LINEA[colorLinea.trim().toLowerCase()] || '#00a8cc';
};

const obtenerPuntosCorredor = (corredorKey, index = 0) => {
  const corredorObj = corredoresArmenia?.[corredorKey];
  if (Array.isArray(corredorObj?.puntos) && corredorObj.puntos.length >= 2) {
    return corredorObj.puntos;
  }

  const offsetLat = (index % 5) * 0.004 - 0.008;
  const offsetLng = ((index % 3) - 1) * 0.005;
  return RECORRIDO_BASE_ARMENIA.map(([lat, lng]) => [
    Number((lat + offsetLat).toFixed(6)),
    Number((lng + offsetLng).toFixed(6)),
  ]);
};

const extraerIdNumerico = (raw) => {
  const candidato =
    raw?.id_ruta ??
    raw?.id ??
    raw?.ruta?.id_ruta ??
    raw?.ruta?.id;
  const num = Number(candidato);
  return Number.isInteger(num) && num > 0 ? num : null;
};

const normalizarRutaBackend = (raw, index = 0) => {
  const fuente = raw?.ruta && typeof raw.ruta === 'object' ? raw.ruta : raw;
  const idNumerico = extraerIdNumerico(raw);
  const id = String(idNumerico ?? fuente.id_ruta ?? fuente.id ?? index + 1);
  const nombre = fuente.nombre_ruta ?? fuente.nombre ?? `Ruta ${id}`;
  const descripcion = fuente.descripcion_recorrido ?? fuente.descripcion ?? '';
  const corredor = fuente.corredor_vial ?? fuente.corredor ?? 'Armenia';
  const colorTexto = fuente.color_linea ?? 'Naranja';
  const color = resolverColorHex(colorTexto);
  const cantidadBuses = Math.max(0, Number(fuente.buses_activos ?? 0));
  const activa = fuente.estado !== false;

  let puntos = fuente.puntos ?? fuente.coordenadas ?? fuente.recorrido;
  if (typeof puntos === 'string') {
    try {
      puntos = JSON.parse(puntos);
    } catch {
      puntos = null;
    }
  }
  if (!Array.isArray(puntos) || puntos.length < 2) {
    puntos = obtenerPuntosCorredor('surNorte', index);
  }

  const prefijo = 300 + ((idNumerico || index + 1) * 17) % 600;
  const buses = Array.from({ length: cantidadBuses }, (_, i) => ({
    id: `BUS-${prefijo + i}`,
    puntoInicioIdx: i % puntos.length,
  }));

  return {
    id,
    idRutaNumerico: idNumerico,
    nombre,
    descripcion,
    corredor,
    colorTexto,
    color,
    cantidadBuses,
    activa,
    estadoTexto: activa
      ? `En servicio (${cantidadBuses} ${cantidadBuses === 1 ? 'bus activo' : 'buses activos'})`
      : 'Inactiva',
    puntos,
    buses,
  };
};

export default function AdminRutasScreen() {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const capasRef = useRef([]);
  const intervalsRef = useRef([]);

  const [rutas, setRutas] = useState([]);
  const [rutasMonitoreadas, setRutasMonitoreadas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [mensaje, setMensaje] = useState(null);

  const [modalAgregarAbierto, setModalAgregarAbierto] = useState(false);
  const [rutaAEliminar, setRutaAEliminar] = useState(null);

  const [nuevaRuta, setNuevaRuta] = useState({
    nombre_ruta: '',
    descripcion_recorrido: '',
    corredor_vial: '',
    color_linea: 'Naranja',
    buses_activos: 2,
  });

  const limpiarCapasMapa = () => {
    const map = mapInstanceRef.current;
    if (map) {
      capasRef.current.forEach((capa) => map.removeLayer(capa));
    }
    capasRef.current = [];
    intervalsRef.current.forEach((id) => clearInterval(id));
    intervalsRef.current = [];
  };

  const cargarRutasDesdeBackend = async (activarTodas = false) => {
    setCargando(true);
    try {
      const response = await fetch(API_RUTAS_URL, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      });

      const dataJson = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(dataJson?.message || 'Error al consultar las rutas.');
      }

      const lista = Array.isArray(dataJson?.data)
        ? dataJson.data
        : Array.isArray(dataJson)
          ? dataJson
          : [];

      const normalizadas = lista.map((item, idx) => normalizarRutaBackend(item, idx));
      setRutas(normalizadas);

      if (activarTodas) {
        setRutasMonitoreadas(normalizadas.map((r) => r.id));
      } else {
        setRutasMonitoreadas((prev) =>
          prev.filter((id) => normalizadas.some((r) => r.id === id))
        );
      }
    } catch (error) {
      setMensaje({
        tipo: 'error',
        texto: error.message || 'No se pudieron cargar las rutas del servidor.',
      });
      setRutas([]);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarRutasDesdeBackend(true);
  }, []);

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current).setView([4.536, -75.68], 13);

    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        attribution: 'Tiles © Esri',
      }
    ).addTo(map);

    mapInstanceRef.current = map;

    return () => {
      limpiarCapasMapa();
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    limpiarCapasMapa();

    const activas = rutas.filter((r) => rutasMonitoreadas.includes(r.id));
    const todosLosPuntos = [];

    activas.forEach((ruta) => {
      const polyline = L.polyline(ruta.puntos, {
        color: ruta.color || '#00a8cc',
        weight: 5,
        opacity: 0.85,
      }).addTo(map);

      capasRef.current.push(polyline);
      todosLosPuntos.push(...ruta.puntos);

      const busIcon = L.divIcon({
        className: 'custom-bus-icon',
        html: `<div style="background:${ruta.color || '#00a8cc'}; color:white; border-radius:50%; width:28px; height:28px; display:flex; align-items:center; justify-content:center; font-size:14px; border:2px solid white; box-shadow:0 2px 5px rgba(0,0,0,0.35);">🚌</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      ruta.buses.forEach((bus) => {
        let puntoIdx = bus.puntoInicioIdx % ruta.puntos.length;
        const marker = L.marker(ruta.puntos[puntoIdx], { icon: busIcon })
          .bindPopup(`<b>${bus.id}</b><br>${ruta.nombre}`)
          .addTo(map);

        capasRef.current.push(marker);

        let paso = 0;
        let direccion = 1;
        const pasoTotal = 120;

        const interval = setInterval(() => {
          const siguienteIdx = puntoIdx + direccion;
          if (siguienteIdx >= ruta.puntos.length || siguienteIdx < 0) {
            direccion *= -1;
            return;
          }

          const origen = ruta.puntos[puntoIdx];
          const destino = ruta.puntos[siguienteIdx];

          paso++;
          const lat = origen[0] + (destino[0] - origen[0]) * (paso / pasoTotal);
          const lng = origen[1] + (destino[1] - origen[1]) * (paso / pasoTotal);

          marker.setLatLng([lat, lng]);

          if (paso >= pasoTotal) {
            paso = 0;
            puntoIdx = siguienteIdx;
          }
        }, 120);

        intervalsRef.current.push(interval);
      });
    });

    if (todosLosPuntos.length > 0) {
      map.fitBounds(L.latLngBounds(todosLosPuntos), { padding: [25, 25] });
    }
  }, [rutas, rutasMonitoreadas]);

  const toggleMonitoreoRuta = (idRuta) => {
    setRutasMonitoreadas((prev) =>
      prev.includes(idRuta) ? prev.filter((id) => id !== idRuta) : [...prev, idRuta]
    );
  };

  const toggleMonitorearTodas = () => {
    if (rutasMonitoreadas.length === rutas.length) {
      setRutasMonitoreadas([]);
    } else {
      setRutasMonitoreadas(rutas.map((r) => r.id));
    }
  };

  const handleCrearRuta = async (e) => {
    e.preventDefault();

    const nombreTrim = nuevaRuta.nombre_ruta.trim();
    const descTrim = nuevaRuta.descripcion_recorrido.trim();
    const corredorTrim = nuevaRuta.corredor_vial.trim();
    const colorTrim = nuevaRuta.color_linea.trim();
    const busesNum = Number(nuevaRuta.buses_activos);

    if (!nombreTrim || !descTrim || !corredorTrim || !colorTrim) {
      setMensaje({
        tipo: 'error',
        texto: 'Todos los campos de la ruta son obligatorios.',
      });
      return;
    }

    if (!Number.isInteger(busesNum) || busesNum < 0) {
      setMensaje({
        tipo: 'error',
        texto: 'La cantidad de buses debe ser un número entero igual o mayor a cero.',
      });
      return;
    }

    setEnviando(true);
    setMensaje(null);

    try {
      const response = await fetch(API_RUTAS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          nombre_ruta: nombreTrim,
          descripcion_recorrido: descTrim,
          corredor_vial: corredorTrim,
          color_linea: colorTrim,
          buses_activos: busesNum,
        }),
      });

      const dataJson = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(dataJson?.message || 'No se pudo registrar la ruta.');
      }

      const creadaRaw = dataJson?.data || {
        nombre_ruta: nombreTrim,
        descripcion_recorrido: descTrim,
        corredor_vial: corredorTrim,
        color_linea: colorTrim,
        buses_activos: busesNum,
        estado: true,
      };

      const rutaCreada = normalizarRutaBackend(creadaRaw, rutas.length);

      setRutas((prev) => [...prev, rutaCreada]);
      setRutasMonitoreadas((prev) => [...prev, rutaCreada.id]);
      setNuevaRuta({
        nombre_ruta: '',
        descripcion_recorrido: '',
        corredor_vial: '',
        color_linea: 'Naranja',
        buses_activos: 2,
      });
      setModalAgregarAbierto(false);
      setMensaje({
        tipo: 'success',
        texto: dataJson?.message || 'Ruta registrada correctamente.',
      });
    } catch (error) {
      setMensaje({
        tipo: 'error',
        texto: error.message || 'Error al registrar la ruta.',
      });
    } finally {
      setEnviando(false);
    }
  };

  // Elimina la ruta seleccionada en el backend mediante DELETE /rutas/:id
  const confirmarEliminarRuta = async () => {
    if (!rutaAEliminar) return;

    const idNum = rutaAEliminar.idRutaNumerico ?? Number(rutaAEliminar.id);

    if (!Number.isInteger(idNum) || idNum <= 0) {
      setMensaje({
        tipo: 'error',
        texto: 'El identificador de la ruta no es válido para eliminar.',
      });
      setRutaAEliminar(null);
      return;
    }

    setEliminando(true);
    setMensaje(null);

    try {
      const response = await fetch(`${API_RUTAS_URL}/${idNum}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      });

      const dataJson = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(dataJson?.message || 'No se pudo eliminar la ruta.');
      }

      setRutas((prev) => prev.filter((r) => r.id !== rutaAEliminar.id));
      setRutasMonitoreadas((prev) => prev.filter((id) => id !== rutaAEliminar.id));
      setRutaAEliminar(null);
      setMensaje({
        tipo: 'success',
        texto: dataJson?.message || 'Ruta eliminada correctamente.',
      });
    } catch (error) {
      setRutaAEliminar(null);
      setMensaje({
        tipo: 'error',
        texto: error.message || 'Error al eliminar la ruta.',
      });
    } finally {
      setEliminando(false);
    }
  };

  const totalBusesFlota = rutas.reduce((acc, r) => acc + r.buses.length, 0);

  return (
    <div className="admin-rutas-screen">
      <div className="admin-header-info">
        <h2>⚙️ Gestión y Rastreo de Flota</h2>
        <p>Agrega, elimina y supervisa varias rutas simultáneamente en Armenia.</p>
      </div>

      {mensaje && (
        <div
          className={`alert-message ${
            mensaje.tipo === 'success' ? 'alert-success' : 'alert-error'
          }`}
          style={{ marginBottom: '12px' }}
        >
          {mensaje.texto}
        </div>
      )}

      <div className="admin-stats-bar">
        <div className="admin-stat-box">
          <div className="admin-stat-num">{rutas.length}</div>
          <div className="admin-stat-label">Rutas totales</div>
        </div>
        <div className="admin-stat-box">
          <div className="admin-stat-num" style={{ color: 'var(--accent-cyan)' }}>
            {rutasMonitoreadas.length}
          </div>
          <div className="admin-stat-label">En seguimiento</div>
        </div>
        <div className="admin-stat-box">
          <div className="admin-stat-num" style={{ color: 'var(--success-green)' }}>
            {totalBusesFlota}
          </div>
          <div className="admin-stat-label">Buses activos</div>
        </div>
      </div>

      <div className="admin-map-card">
        <div className="admin-map-top">
          <h3>🛰️ Seguimiento Multi-Ruta</h3>
          <span className="admin-live-badge">
            ● {rutasMonitoreadas.length}{' '}
            {rutasMonitoreadas.length === 1 ? 'ruta activa' : 'rutas activas'}
          </span>
        </div>

        <div ref={mapContainerRef} id="admin-mapa" />

        <div className="admin-map-controls">
          <button
            type="button"
            className="btn-seguir-todas"
            onClick={toggleMonitorearTodas}
          >
            {rutasMonitoreadas.length === rutas.length ? '👁️ Ocultar Todas' : '📡 Seguir Todas'}
          </button>

          <button
            type="button"
            className="btn-nueva-ruta"
            onClick={() => {
              setMensaje(null);
              setModalAgregarAbierto(true);
            }}
          >
            + Nueva Ruta
          </button>
        </div>
      </div>

      <div className="rutas-seccion">
        <h3>Rutas del Sistema ({rutas.length})</h3>
        <p className="descripcion">Activa o pausa el seguimiento de cada ruta en el mapa.</p>

        <div className="admin-rutas-lista">
          {cargando ? (
            <p style={{ textAlign: 'center', color: '#777', fontSize: '0.8rem', padding: '14px' }}>
              Cargando rutas desde el servidor...
            </p>
          ) : rutas.length === 0 ? (
            <p style={{ textAlign: 'center', color: '#777', fontSize: '0.8rem', padding: '14px' }}>
              No hay rutas registradas en la base de datos. Crea una con “+ Nueva Ruta”.
            </p>
          ) : (
            rutas.map((ruta) => {
              const enSeguimiento = rutasMonitoreadas.includes(ruta.id);

              return (
                <div
                  key={ruta.id}
                  className={`admin-ruta-item ${enSeguimiento ? 'monitoreada' : ''}`}
                >
                  <div className="admin-ruta-top">
                    <div className="admin-ruta-titulo">
                      <span
                        className="color-dot"
                        style={{ backgroundColor: ruta.color || '#00a8cc' }}
                      />
                      <span>{ruta.nombre}</span>
                    </div>
                  </div>

                  <p className="admin-ruta-desc">{ruta.descripcion}</p>
                  <p className="admin-ruta-desc" style={{ fontSize: '0.75rem', opacity: 0.85 }}>
                    Corredor: <b>{ruta.corredor}</b> · Color: <b>{ruta.colorTexto}</b>
                  </p>

                  <div className="admin-ruta-footer">
                    <span className="admin-ruta-buses">● {ruta.estadoTexto}</span>

                    <div className="admin-ruta-btns">
                      <button
                        type="button"
                        className={`btn-track-toggle ${enSeguimiento ? 'activo' : ''}`}
                        onClick={() => toggleMonitoreoRuta(ruta.id)}
                      >
                        {enSeguimiento ? '📡 Siguiendo' : 'Seguir'}
                      </button>

                      <button
                        type="button"
                        className="btn-eliminar-ruta"
                        onClick={() => {
                          setMensaje(null);
                          setRutaAEliminar(ruta);
                        }}
                      >
                        🗑️ Eliminar
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* MODAL AGREGAR RUTA */}
      <div className={`modal-overlay ${modalAgregarAbierto ? '' : 'hidden'}`}>
        <div className="modal-content">
          <div className="modal-header">
            <h3>➕ Agregar Nueva Ruta</h3>
            <button
              type="button"
              className="btn-cerrar"
              onClick={() => setModalAgregarAbierto(false)}
              disabled={enviando}
            >
              ×
            </button>
          </div>

          <form onSubmit={handleCrearRuta}>
            <div className="admin-form-group">
              <label>Nombre de la Ruta</label>
              <input
                type="text"
                placeholder="Ej: Ruta 3: La Patria - Centro - Norte"
                value={nuevaRuta.nombre_ruta}
                onChange={(e) =>
                  setNuevaRuta({ ...nuevaRuta, nombre_ruta: e.target.value })
                }
                disabled={enviando}
                required
              />
            </div>

            <div className="admin-form-group">
              <label>Descripción del recorrido</label>
              <input
                type="text"
                placeholder="Ej: Cobertura barrios del sur hacia el centro"
                value={nuevaRuta.descripcion_recorrido}
                onChange={(e) =>
                  setNuevaRuta({ ...nuevaRuta, descripcion_recorrido: e.target.value })
                }
                disabled={enviando}
                required
              />
            </div>

            <div className="admin-form-group">
              <label>Corredor vial en Armenia</label>
              <input
                type="text"
                list="corredores-sugeridos"
                placeholder="Ej: Centro - Occidente"
                value={nuevaRuta.corredor_vial}
                onChange={(e) =>
                  setNuevaRuta({ ...nuevaRuta, corredor_vial: e.target.value })
                }
                disabled={enviando}
                required
              />
              {corredoresArmenia && (
                <datalist id="corredores-sugeridos">
                  {Object.values(corredoresArmenia).map((item, i) => (
                    <option key={i} value={item.label} />
                  ))}
                </datalist>
              )}
            </div>

            <div className="admin-form-row">
              <div className="admin-form-group">
                <label>Color de línea</label>
                <select
                  value={nuevaRuta.color_linea}
                  onChange={(e) =>
                    setNuevaRuta({ ...nuevaRuta, color_linea: e.target.value })
                  }
                  disabled={enviando}
                >
                  <option value="Naranja">Naranja</option>
                  <option value="Azul">Azul</option>
                  <option value="Rojo">Rojo</option>
                  <option value="Verde">Verde</option>
                  <option value="Amarillo">Amarillo</option>
                  <option value="Morado">Morado</option>
                </select>
              </div>

              <div className="admin-form-group">
                <label>Buses activos</label>
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={nuevaRuta.buses_activos}
                  onChange={(e) =>
                    setNuevaRuta({ ...nuevaRuta, buses_activos: e.target.value })
                  }
                  disabled={enviando}
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              className="btn-primary"
              style={{ backgroundColor: '#28a745' }}
              disabled={enviando}
            >
              {enviando ? 'Guardando...' : 'Guardar y Activar en Mapa'}
            </button>
          </form>
        </div>
      </div>

      {/* MODAL CONFIRMAR ELIMINAR RUTA */}
      <div className={`modal-overlay ${rutaAEliminar ? '' : 'hidden'}`}>
        <div className="modal-content">
          <div className="modal-header">
            <h3>Eliminar Ruta</h3>
            <button
              type="button"
              className="btn-cerrar"
              onClick={() => setRutaAEliminar(null)}
              disabled={eliminando}
            >
              ×
            </button>
          </div>

          <p className="modal-subtitle">
            ¿Deseas eliminar permanentemente la ruta “{rutaAEliminar?.nombre}” del sistema SETI?
          </p>

          <div className="modal-actions">
            <button
              type="button"
              className="btn-primary"
              style={{ backgroundColor: '#718093' }}
              onClick={() => setRutaAEliminar(null)}
              disabled={eliminando}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="btn-primary"
              style={{ backgroundColor: '#d9534f' }}
              onClick={confirmarEliminarRuta}
              disabled={eliminando}
            >
              {eliminando ? 'Eliminando...' : 'Eliminar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}