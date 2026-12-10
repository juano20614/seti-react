import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  corredoresArmenia,
  guardarRutasSistema,
  obtenerRutasSistema,
} from '../data/rutasData';
import '../styles/admin-rutas.css';

export default function AdminRutasScreen() {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const capasRef = useRef([]);
  const intervalsRef = useRef([]);

  const [rutas, setRutas] = useState(() => obtenerRutasSistema());
  const [rutasMonitoreadas, setRutasMonitoreadas] = useState(() =>
    obtenerRutasSistema().map((r) => r.id)
  );
  const [modalAgregarAbierto, setModalAgregarAbierto] = useState(false);
  const [rutaAEliminar, setRutaAEliminar] = useState(null);

  const [nuevaRuta, setNuevaRuta] = useState({
    nombre: '',
    descripcion: '',
    corredor: 'surNorte',
    color: '#00a8cc',
    cantidadBuses: 2,
  });

  useEffect(() => {
    guardarRutasSistema(rutas);
  }, [rutas]);

  const limpiarCapasMapa = () => {
    const map = mapInstanceRef.current;
    if (map) {
      capasRef.current.forEach((capa) => map.removeLayer(capa));
    }
    capasRef.current = [];
    intervalsRef.current.forEach((id) => clearInterval(id));
    intervalsRef.current = [];
  };

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current).setView([4.536, -75.68], 13);

    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        attribution: 'Tiles &copy; Esri',
      }
    ).addTo(map);

    mapInstanceRef.current = map;

    return () => {
      limpiarCapasMapa();
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Renderiza todas las rutas activas en seguimiento simultáneo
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

  const handleCrearRuta = (e) => {
    e.preventDefault();
    if (!nuevaRuta.nombre.trim()) return;

    const corredorSeleccionado =
      corredoresArmenia[nuevaRuta.corredor] || corredoresArmenia.surNorte;

    const totalBuses = Math.max(1, Math.min(5, Number(nuevaRuta.cantidadBuses) || 2));
    const prefijo = Math.floor(300 + Math.random() * 600);

    const busesGenerados = Array.from({ length: totalBuses }, (_, idx) => ({
      id: `BUS-${prefijo + idx}`,
      puntoInicioIdx: idx % corredorSeleccionado.puntos.length,
      velocidad: 0.6,
    }));

    const nueva = {
      id: `ruta-${Date.now()}`,
      nombre: nuevaRuta.nombre.trim(),
      descripcion:
        nuevaRuta.descripcion.trim() || `Recorrido operativo en ${corredorSeleccionado.label}.`,
      estado: `En servicio (${totalBuses} ${totalBuses === 1 ? 'bus activo' : 'buses activos'})`,
      color: nuevaRuta.color,
      puntos: corredorSeleccionado.puntos,
      buses: busesGenerados,
    };

    setRutas((prev) => [...prev, nueva]);
    setRutasMonitoreadas((prev) => [...prev, nueva.id]);
    setNuevaRuta({
      nombre: '',
      descripcion: '',
      corredor: 'surNorte',
      color: '#00a8cc',
      cantidadBuses: 2,
    });
    setModalAgregarAbierto(false);
  };

  const confirmarEliminarRuta = () => {
    if (!rutaAEliminar) return;
    setRutas((prev) => prev.filter((r) => r.id !== rutaAEliminar.id));
    setRutasMonitoreadas((prev) => prev.filter((id) => id !== rutaAEliminar.id));
    setRutaAEliminar(null);
  };

  const totalBusesFlota = rutas.reduce((acc, r) => acc + r.buses.length, 0);

  return (
    <div className="admin-rutas-screen">
      <div className="admin-header-info">
        <h2>⚙️ Gestión y Rastreo de Flota</h2>
        <p>Agrega, elimina y supervisa varias rutas simultáneamente en Armenia.</p>
      </div>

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
            ● {rutasMonitoreadas.length} {rutasMonitoreadas.length === 1 ? 'ruta activa' : 'rutas activas'}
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
            onClick={() => setModalAgregarAbierto(true)}
          >
            + Nueva Ruta
          </button>
        </div>
      </div>

      <div className="rutas-seccion">
        <h3>Rutas del Sistema ({rutas.length})</h3>
        <p className="descripcion">Activa o pausa el seguimiento de cada ruta en el mapa.</p>

        <div className="admin-rutas-lista">
          {rutas.length === 0 ? (
            <p style={{ textAlign: 'center', color: '#777', fontSize: '0.8rem', padding: '14px' }}>
              No hay rutas registradas. Crea una con &ldquo;+ Nueva Ruta&rdquo;.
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

                  <div className="admin-ruta-footer">
                    <span className="admin-ruta-buses">● {ruta.estado}</span>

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
                        onClick={() => setRutaAEliminar(ruta)}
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
            >
              &times;
            </button>
          </div>

          <form onSubmit={handleCrearRuta}>
            <div className="admin-form-group">
              <label>Nombre de la Ruta</label>
              <input
                type="text"
                placeholder="Ej: Ruta 3: La Patria - Centro - Norte"
                value={nuevaRuta.nombre}
                onChange={(e) => setNuevaRuta({ ...nuevaRuta, nombre: e.target.value })}
                required
              />
            </div>

            <div className="admin-form-group">
              <label>Descripción del recorrido</label>
              <input
                type="text"
                placeholder="Ej: Cobertura barrios del sur hacia el centro"
                value={nuevaRuta.descripcion}
                onChange={(e) => setNuevaRuta({ ...nuevaRuta, descripcion: e.target.value })}
              />
            </div>

            <div className="admin-form-group">
              <label>Corredor vial en Armenia</label>
              <select
                value={nuevaRuta.corredor}
                onChange={(e) => setNuevaRuta({ ...nuevaRuta, corredor: e.target.value })}
              >
                {Object.entries(corredoresArmenia).map(([key, item]) => (
                  <option key={key} value={key}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="admin-form-row">
              <div className="admin-form-group">
                <label>Color de línea</label>
                <select
                  value={nuevaRuta.color}
                  onChange={(e) => setNuevaRuta({ ...nuevaRuta, color: e.target.value })}
                >
                  <option value="#00a8cc">Azul Cian</option>
                  <option value="#e63946">Rojo</option>
                  <option value="#27ae60">Verde</option>
                  <option value="#8e44ad">Morado</option>
                  <option value="#f39c12">Naranja</option>
                </select>
              </div>

              <div className="admin-form-group">
                <label>Buses activos</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={nuevaRuta.cantidadBuses}
                  onChange={(e) =>
                    setNuevaRuta({ ...nuevaRuta, cantidadBuses: e.target.value })
                  }
                />
              </div>
            </div>

            <button type="submit" className="btn-primary" style={{ backgroundColor: '#28a745' }}>
              Guardar y Activar en Mapa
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
            >
              &times;
            </button>
          </div>

          <p className="modal-subtitle">
            ¿Deseas eliminar permanentemente la ruta &ldquo;{rutaAEliminar?.nombre}&rdquo; del sistema SETI?
          </p>

          <div className="modal-actions">
            <button
              type="button"
              className="btn-primary"
              style={{ backgroundColor: '#718093' }}
              onClick={() => setRutaAEliminar(null)} 
            >
              Cancelar juano
            </button>
            <button
              type="button"
              className="btn-primary"
              style={{ backgroundColor: '#d9534f' }}
              onClick={confirmarEliminarRuta}
            >
              Eliminar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}