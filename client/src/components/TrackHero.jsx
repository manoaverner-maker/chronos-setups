import { useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import CarStage from './CarStage.jsx';
import TrackLayout from './TrackLayout.jsx';
import TrackMapDialog from './TrackMapDialog.jsx';
import { assetUrl } from '../lib/assetUrl.js';

const CHIPS = 12; // laengere Kurvenlisten (Nordschleife) gehoeren auf die Karte

// Feature 3: Streckenansicht mit Layout-SVG, Kurvennamen, Sektoren.
// Wenn ein Streckenfoto vorliegt, dient es als stimmungsvoller Hero-Hintergrund.
// Oben faehrt das gewaehlte Auto (3D), der Lichtpunkt im Layout zeigt, wo es gerade ist.
export default function TrackHero({ track, car, children }) {
  const pathRef = useRef(null);
  const dotRef = useRef(null);
  // Die Karte haengt an der Adresse (?karte), damit "Zurueck" am Handy sie schliesst.
  const location = useLocation();
  const navigate = useNavigate();
  const mapOpen = new URLSearchParams(location.search).has('karte');
  const openMap = () => navigate({ search: '?karte' }, { state: { map: true } });
  const closeMap = () => (location.state?.map ? navigate(-1) : navigate({ search: '' }, { replace: true }));
  if (!track) return null;
  const corners = (track.corners ?? []).filter((c) => c.name);
  const shadow = track.photo ? { textShadow: '0 1px 8px rgba(0,0,0,0.7)' } : undefined;

  return (
    <div className="glass rounded-2xl overflow-hidden relative">
      {track.photo && (
        <div className="absolute inset-0">
          <img src={assetUrl(track.photo)} alt="" loading="lazy" className="w-full h-full object-cover" />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(to top, var(--bg) 5%, rgba(7,8,11,0.5) 55%, rgba(7,8,11,0.35)), linear-gradient(to right, rgba(7,8,11,0.88), rgba(7,8,11,0.35) 90%)',
            }}
          />
        </div>
      )}

      {car && (
        <CarStage
          key={`${car.id}-${track.id}`}
          carId={car.id} color={car.accentColor} lengthKm={track.lengthKm}
          pathRef={pathRef} dotRef={dotRef}
          className="relative h-44 sm:h-64 lg:h-72"
        />
      )}

      <div className="relative p-5 sm:p-6 flex flex-col sm:flex-row gap-6">
        <button type="button" onClick={openMap} aria-label="Streckenkarte groß anzeigen"
          className="relative w-44 h-44 shrink-0 mx-auto sm:mx-0 rounded-2xl hover:bg-surface transition-colors cursor-zoom-in">
          <TrackLayout svg={track.layout?.svg} status={track.layout?.status} viewBox={track.layout?.viewBox} className="w-full h-full" animate pathRef={pathRef} dotRef={dotRef} />
          <svg viewBox="0 0 20 20" className="absolute right-1 bottom-1 w-5 h-5 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12 3h5v5M17 3l-6 6M8 17H3v-5M3 17l6-6" />
          </svg>
        </button>
        <div className="flex-1 min-w-0">
          <p className="text-xs uppercase tracking-[0.25em] text-car">
            {track.country}
          </p>
          <h1 className="display text-3xl sm:text-4xl font-bold mt-1" style={shadow}>{track.displayName}</h1>
          <p className="text-muted text-sm mt-1" style={shadow}>{track.fullName}</p>
          <div className="flex flex-wrap gap-x-5 gap-y-1 mt-3 text-sm" style={shadow}>
            <span className="tabular-nums"><b>{track.lengthKm?.toFixed(3)}</b> <span className="text-muted">km</span></span>
            <span><b>{track.sectors}</b> <span className="text-muted">Sektoren</span></span>
          </div>
          {corners.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-4">
              {corners.slice(0, CHIPS).map((c) => (
                <span key={c.at} className="text-[11px] px-2 py-1 rounded-full border border-line text-muted bg-black/20 backdrop-blur-sm">{c.name}</span>
              ))}
              <button type="button" onClick={openMap}
                className="text-[11px] px-2.5 py-1 rounded-full border border-car text-car font-semibold hover:bg-surface transition-colors">
                {corners.length > CHIPS ? `+${corners.length - CHIPS} auf der Karte` : 'Karte öffnen'}
              </button>
            </div>
          )}
        </div>
      </div>

      {mapOpen && <TrackMapDialog track={track} onClose={closeMap} />}

      {/* Fussleiste des Kopfbereichs: welches Setup wird gerade gezeigt. */}
      {children && (
        <div className="relative border-t border-line bg-black/25 px-5 sm:px-6 py-3">{children}</div>
      )}
    </div>
  );
}
