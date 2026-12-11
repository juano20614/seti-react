import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import '../styles/rutas.css';

const API_RUTAS_URL = 'http://localhost:3000/rutas';

// Waypoints (esquinas/ejes viales reales) en Armenia para que OSRM trace por las calles
const WAYPOINTS_POR_DIRECCION = [
  // Occidente (Centro -> Av. Ancizar López / occidente de Armenia)
  [
    [4.5338, -75.6811],
    [4.5352, -75.6882],
    [4.5378, -75.6960],
    [4.5415, -75.7045],
  ],
  // Norte (Centro -> Av. Bolívar / Norte)
  [
    [4.5355, -75.6805],
    [4.5425, -75.6775],
    [4.5515, -75.6738],
    [4.5610, -75.6695],
  ],
  // Sur (Centro -> Cra. 19 / Sur)
  [
    [4.5332, -75.6818],
    [4.5268, -75.6848],
    [4.5198, -75.6882],
    [4.5115, -75.6918],
  ],
  // Oriente (Centro -> Salida hacia Calarcá / Av. Centenario)
  [
    [4.5342, -75.6798],
    [4.5365, -75.6715],
    [4.5388, -75.6625],
    [4.5410, -75.6520],
  ],
  // Noroccidente
  [
    [4.5368, -75.6822],
    [4.5435, -75.6888],
    [4.5505, -75.6952],
    [4.5585, -75.7025],
  ],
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

const elegirWaypoints = (texto, index) => {
  const t = (texto || '').toLowerCase();
  if (t.includes('occidente') || t.includes('oeste')) return WAYPOINTS_POR_DIRECCION[0];
  if (t.includes('norte')) return WAYPOINTS_POR_DIRECCION[1];
  if (t.includes('sur')) return WAYPOINTS_POR_DIRECCION[2];
  if (t.includes('oriente') || t.includes('este') || t.includes('calarc')) {
    return WAYPOINTS_POR_DIRECCION[3];
  }
  return WAYPOINTS_POR_DIRECCION[index % WAYPOINTS_POR_DIRECCION.length];
};

// Consulta OSRM para obtener la geometría real por calles entre los waypoints
async function obtenerRecorridoPorCalles(waypoints) {
  if (!Array.isArray(waypoints) || waypoints.length < 2) {
    return waypoints || [];
  }

  // OSRM usa formato lon,lat;lon,lat
  const coordsParam = waypoints
    .map(([lat, lng]) => `${lng},${lat}`)
    .join(';');

  const url = `https://router.project-osrm.org/route/v1/driving/${coordsParam}?overview=full&geometries=geojson`;

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('OSRM no disponible');
    const data = await res.json();
    const coordsGeoJson = data?.routes?.[0]?.geometry?.coordinates;

    if (Array.isArray(coordsGeoJson) && coordsGeoJson.length >= 2) {
      // Convierte [lng, lat] de GeoJSON a [lat, lng] de Leaflet
      return coordsGeoJson.map(([lng, lat]) => [lat, lng]);
    }
  } catch {
    // Si falla la red o OSRM, devolvemos los waypoints como respaldo
  }

  return waypoints;
}

const construirBusesParaPuntos = (puntos, cantidadBuses) => {
  const totalBuses = Math.max(Number(cantidadBuses) || 1, 1);
  if (!Array.isArray(puntos) || puntos.length === 0) return [];

  return Array.from({ length: totalBuses }, (_, i) => ({
    id: `Bus ${i + 1}`,
    puntoInicioIdx: Math.floor((i * puntos.length) / totalBuses) % puntos.length,
  }));
};

const normalizarRutaBackend = (raw, index) => {
  const id = String(raw.id_ruta ?? index + 1);
  const nombre = raw.nombre_ruta ?? `Ruta ${id}`;
  const descripcion = raw.descripcion_recorrido ?? '';
  const corredor = raw.corredor_vial ?? '';
  const color = resolverColorHex(raw.color_linea);
  const cantidadBuses = Math.max(Number(raw.buses_activos) || 1, 1);
  const estado = raw.estado === false ? 'Inactiva' : 'Activa';

  let puntos = raw.puntos ?? raw.coordenadas ?? raw.recorrido;
  if (typeof puntos === 'string') {
    try {
      puntos = JSON.parse(puntos);
    } catch {
      puntos = null;
    }
  }

  const waypoints =
    Array.isArray(puntos) && puntos.length >= 2
      ? puntos
      : elegirWaypoints(`${corredor} ${nombre}`, index);

  return {
    id,
    nombre,
    descripcion,
    corredor,
    colorLinea: raw.color_linea || 'Naranja',
    color,
    busesActivos: cantidadBuses,
    estado,
    waypoints,
    puntos: waypoints,
    buses: construirBusesParaPuntos(waypoints, cantidadBuses),
  };
};

export default function RutasScreen() {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const polylinesRef = useRef([]);
  const markersRef = useRef([]);
  const intervalsRef = useRef([]);
  const cacheCallesRef = useRef({});

  const [rutas, setRutas] = useState([]);
  const [cargandoRutas, setCargandoRutas] = useState(true);
  const [errorRutas, setErrorRutas] = useState('');

  const [favoritos, setFavoritos] = useState(() => {
    const saved = localStorage.getItem('seti_favoritos');
    return saved ? JSON.parse(saved) : [];
  });
  const [mostrandoFavoritos, setMostrandoFavoritos] = useState(false);
  const [rutaSeleccionadaId, setRutaSeleccionadaId] = useState(null);
  const [rutaPendienteEliminar, setRutaPendienteEliminar] = useState(null);

  useEffect(() => {
    localStorage.setItem('seti_favoritos', JSON.stringify(favoritos));
  }, [favoritos]);

  const limpiarMapaRuta = () => {
    const map = mapInstanceRef.current;
    if (map) {
      polylinesRef.current.forEach((line) => map.removeLayer(line));
      markersRef.current.forEach((marker) => map.removeLayer(marker));
    }
    polylinesRef.current = [];
    markersRef.current = [];
    intervalsRef.current.forEach((interval) => clearInterval(interval));
    intervalsRef.current = [];
  };

  // Resuelve los puntos por vía real (con caché por id de ruta) y dibuja en el mapa
  const dibujarRutasEnMapa = async (listaRutas) => {
    const map = mapInstanceRef.current;
    if (!map) return;

    limpiarMapaRuta();

    if (!Array.isArray(listaRutas) || listaRutas.length === 0) return;

    const rutasConCalles = await Promise.all(
      listaRutas.map(async (ruta) => {
        if (cacheCallesRef.current[ruta.id]) {
          const puntosCache = cacheCallesRef.current[ruta.id];
          return {
            ...ruta,
            puntos: puntosCache,
            buses: construirBusesParaPuntos(puntosCache, ruta.busesActivos),
          };
        }

        const puntosCalle = await obtenerRecorridoPorCalles(ruta.waypoints);
        cacheCallesRef.current[ruta.id] = puntosCalle;

        return {
          ...ruta,
          puntos: puntosCalle,
          buses: construirBusesParaPuntos(puntosCalle, ruta.busesActivos),
        };
      })
    );

    // Si el usuario cambió de vista mientras llegaba la respuesta de OSRM, evitamos pintar encima
    if (!mapInstanceRef.current) return;

    const todosLosPuntos = [];

    rutasConCalles.forEach((ruta) => {
      if (!Array.isArray(ruta.puntos) || ruta.puntos.length < 2) return;

      const polyline = L.polyline(ruta.puntos, {
        color: ruta.color,
        weight: 5,
        opacity: 0.88,
      }).addTo(map);

      polylinesRef.current.push(polyline);
      todosLosPuntos.push(...ruta.puntos);

      const busIcon = L.divIcon({
        className: 'custom-bus-icon',
        html: `<div style="background:${ruta.color}; color:white; border-radius:50%; width:30px; height:30px; display:flex; align-items:center; justify-content:center; font-size:15px; border:2px solid white; box-shadow:0 2px 5px rgba(0,0,0,0.3);">🚌</div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
      });

      // Avance más fluido en geometrías detalladas de calles
      const pasoTotal = ruta.puntos.length > 40 ? 25 : 100;

      ruta.buses.forEach((bus) => {
        let puntoIdx = bus.puntoInicioIdx || 0;
        const coordsInicio = ruta.puntos[puntoIdx];

        const marker = L.marker(coordsInicio, { icon: busIcon })
          .bindPopup(`<b>${bus.id}</b><br>${ruta.nombre}`)
          .addTo(map);

        markersRef.current.push(marker);

        let paso = 0;
        let direccion = 1;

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
        }, 80);

        intervalsRef.current.push(interval);
      });
    });

    if (todosLosPuntos.length > 0) {
      map.fitBounds(L.latLngBounds(todosLosPuntos), { padding: [30, 30] });
    }
  };

  // Consulta únicamente las rutas desde GET /rutas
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

        const listaData = Array.isArray(dataJson?.data)
          ? dataJson.data
          : Array.isArray(dataJson)
            ? dataJson
            : [];

        const rutasFormateadas = listaData.map((item, idx) =>
          normalizarRutaBackend(item, idx)
        );

        if (!cancelado) {
          setRutas(rutasFormateadas);
        }
      } catch (error) {
        if (!cancelado) {
          setErrorRutas(error.message || 'Error al consultar /rutas.');
          setRutas([]);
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

  // Inicializa el mapa de Leaflet en Armenia
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const armeniaCoords = [4.5338, -75.6811];
    const map = L.map(mapContainerRef.current).setView(armeniaCoords, 13);

    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: 'Tiles © Esri',
    }).addTo(map);

    const userIcon = L.divIcon({
      className: 'user-location-icon',
      html: `<div style="background:#e63946; color:white; border-radius:50%; width:30px; height:30px; display:flex; align-items:center; justify-content:center; font-size:15px; border:2px solid white; box-shadow:0 2px 5px rgba(0,0,0,0.3);">🏠</div>`,
      iconSize: [30, 30],
      iconAnchor: [15, 15],
    });

    L.marker([4.542, -75.675], { icon: userIcon })
      .bindPopup('<b>Mi Ubicación Simulada (Casa)</b>')
      .addTo(map);

    mapInstanceRef.current = map;

    return () => {
      limpiarMapaRuta();
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  const seleccionarRuta = (ruta) => {
    if (rutaSeleccionadaId === ruta.id) {
      limpiarMapaRuta();
      setRutaSeleccionadaId(null);
      return;
    }

    setRutaSeleccionadaId(ruta.id);
    dibujarRutasEnMapa([ruta]);
  };

  // Alterna entre Favoritas y Ver Todas dibujando el conjunto correspondiente sobre las vías
  const handleToggleFavoritos = () => {
    if (mostrandoFavoritos) {
      setMostrandoFavoritos(false);
      setRutaSeleccionadaId(null);
      dibujarRutasEnMapa(rutas);
    } else {
      const rutasFav = rutas.filter((r) => favoritos.includes(r.id));
      setMostrandoFavoritos(true);
      setRutaSeleccionadaId(null);
      dibujarRutasEnMapa(rutasFav);
    }
  };

  // Si el usuario eligió una ruta desde DashboardScreen, la activa automáticamente al cargar
  useEffect(() => {
    if (!mapInstanceRef.current || rutas.length === 0) return;

    const idGuardado = sessionStorage.getItem('seti_ruta_seleccionada');
    if (!idGuardado) return;

    const rutaEncontrada = rutas.find((r) => String(r.id) === String(idGuardado));
    if (rutaEncontrada && rutaSeleccionadaId !== rutaEncontrada.id) {
      seleccionarRuta(rutaEncontrada);
      sessionStorage.removeItem('seti_ruta_seleccionada');
    }
  }, [rutas, rutaSeleccionadaId]);

  const toggleFavorito = (idRuta, e) => {
    e.stopPropagation();
    setFavoritos((prev) =>
      prev.includes(idRuta) ? prev.filter((id) => id !== idRuta) : [...prev, idRuta]
    );
  };

  const confirmarEliminarFavorito = () => {
    if (!rutaPendienteEliminar) return;

    const idAEliminar = rutaPendienteEliminar.id;
    const nuevosFavoritos = favoritos.filter((id) => id !== idAEliminar);
    setFavoritos(nuevosFavoritos);

    if (mostrandoFavoritos) {
      const restantes = rutas.filter((r) => nuevosFavoritos.includes(r.id));
      dibujarRutasEnMapa(restantes);
    } else if (rutaSeleccionadaId === idAEliminar) {
      limpiarMapaRuta();
      setRutaSeleccionadaId(null);
    }

    setRutaPendienteEliminar(null);
  };

  const rutasVisibles = mostrandoFavoritos
    ? rutas.filter((r) => favoritos.includes(r.id))
    : rutas;

  return (
    <div className="screen-content">
      <div className="titulo-rutas">
        <h2>🚌 Rutas Activas</h2>
        <p>Consulta los recorridos y ubicación de los buses de Armenia.</p>
      </div>

      <div className="mapa-contenedor">
        <div className="mapa-header">
          <h3>📍 Mapa de Armenia</h3>
          <span className="estado-mapa">● Mapa disponible</span>
        </div>

        <div ref={mapContainerRef} id="mapa" />

        <div className="mapa-acciones">
          <button
            type="button"
            className={`btn-favoritas-pill ${mostrandoFavoritos ? 'active' : ''}`}
            onClick={handleToggleFavoritos}
          >
            {mostrandoFavoritos ? '📋 Ver Todas' : '⭐ Favoritas'}
          </button>
        </div>
      </div>

      <div className="rutas-seccion">
        <h3>Rutas disponibles</h3>
        <p className="descripcion">Selecciona una ruta para visualizar su recorrido.</p>

        <div id="lista-rutas">
          {cargandoRutas ? (
            <p style={{ textAlign: 'center', color: '#777', fontSize: '0.78rem', padding: '14px' }}>
              Cargando rutas desde el servidor...
            </p>
          ) : errorRutas ? (
            <p style={{ textAlign: 'center', color: '#d9534f', fontSize: '0.78rem', padding: '14px' }}>
              {errorRutas}
            </p>
          ) : rutasVisibles.length === 0 ? (
            <p style={{ textAlign: 'center', color: '#777', fontSize: '0.78rem', padding: '14px' }}>
              {mostrandoFavoritos
                ? 'No hay rutas guardadas en favoritos.'
                : 'No hay rutas registradas en el backend.'}
            </p>
          ) : (
            rutasVisibles.map((ruta) => {
              const esFav = favoritos.includes(ruta.id);
              const seleccionada = rutaSeleccionadaId === ruta.id;

              return (
                <div
                  key={ruta.id}
                  className={`ruta-card ${seleccionada ? 'seleccionada' : ''}`}
                  onClick={() => seleccionarRuta(ruta)}
                >
                  <div className="ruta-card-top">
                    <h4>{ruta.nombre}</h4>

                    {mostrandoFavoritos ? (
                      <button
                        type="button"
                        className="btn-quitar-fav"
                        title="Quitar de favoritas"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRutaPendienteEliminar(ruta);
                        }}
                      >
                        ✕
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn-fav-star"
                        title="Marcar favorita"
                        onClick={(e) => toggleFavorito(ruta.id, e)}
                      >
                        {esFav ? '⭐' : '☆'}
                      </button>
                    )}
                  </div>

                  <p>{ruta.descripcion}</p>
                  {ruta.corredor && (
                    <p style={{ fontSize: '0.74rem', color: '#555' }}>
                      Corredor: <b>{ruta.corredor}</b> · Buses: <b>{ruta.busesActivos}</b>
                    </p>
                  )}
                  <span className="ruta-estado">● {ruta.estado}</span>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className={`modal-overlay ${rutaPendienteEliminar ? '' : 'hidden'}`}>
        <div className="modal-content">
          <div className="modal-header">
            <h3>Confirmar Eliminación</h3>
            <button
              type="button"
              className="btn-cerrar"
              onClick={() => setRutaPendienteEliminar(null)}
            >
              ×
            </button>
          </div>

          <p className="modal-subtitle">
            ¿Estás seguro que quieres quitar la ruta “{rutaPendienteEliminar?.nombre}” de favoritas?
          </p>

          <div className="modal-actions">
            <button
              type="button"
              className="btn-primary"
              style={{ backgroundColor: '#718093' }}
              onClick={() => setRutaPendienteEliminar(null)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="btn-primary"
              style={{ backgroundColor: '#d9534f' }}
              onClick={confirmarEliminarFavorito}
            >
              Quitar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}