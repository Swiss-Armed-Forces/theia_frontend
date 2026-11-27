import type L from "leaflet";
import type { CampSiteState, TransportTime } from "../hooks/useGameData";
import type { Point } from "../hooks/useRadarData";
import {
  availableActions,
  formatAmmoType,
  formatStatus,
  type ActionKind,
} from "../util/campSites";
import MapPopup from "./MapPopup";

const ACTION_LABELS: Record<ActionKind, string> = {
  attack: "Attack",
  transport: "Transport",
};

/** One camp site: name, details and the actions the player can start. */
function SiteActions({
  site,
  transportTimes,
  onStartAction,
}: {
  site: CampSiteState;
  transportTimes: TransportTime[];
  onStartAction: (kind: ActionKind) => void;
}) {
  const actions = availableActions(site, transportTimes);
  return (
    <div className="action-popup-site">
      <div className="action-popup-title">{site.name}</div>
      <div className="action-popup-details">
        {site.can_launch ? "Launch site" : "Depot"} ·{" "}
        {formatAmmoType(site.ammo_type)} · Stock: {site.n_ammo} ·{" "}
        {formatStatus(site)}
      </div>
      {actions.length === 0 ? (
        <div className="action-popup-details">No actions available.</div>
      ) : (
        <div className="action-popup-buttons">
          {actions.map(({ kind, disabledReason }) => (
            <button
              key={kind}
              className="action-button"
              disabled={disabledReason !== null}
              title={disabledReason ?? undefined}
              onClick={() => onStartAction(kind)}
            >
              {ACTION_LABELS[kind]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Popup of own camp sites with the actions the player can start.
 *
 * Lists several sites when their markers overlap on the map, so that the
 * player can pick one without zooming in.
 *
 * @param position where the popup points to (the clicked site)
 */
export default function ActionPopup({
  map,
  position,
  sites,
  transportTimes,
  onStartAction,
  onClose,
}: {
  map: L.Map | null;
  position: Point;
  sites: CampSiteState[];
  transportTimes: TransportTime[];
  onStartAction: (site: CampSiteState, kind: ActionKind) => void;
  onClose: () => void;
}) {
  return (
    <MapPopup
      map={map}
      position={position}
      onClose={onClose}
      className="action-popup"
    >
      {sites.map((site) => (
        <SiteActions
          key={site.id}
          site={site}
          transportTimes={transportTimes}
          onStartAction={(kind) => onStartAction(site, kind)}
        />
      ))}
    </MapPopup>
  );
}
