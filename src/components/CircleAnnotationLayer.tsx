import L from "leaflet";
import { useEffect, useRef, useState } from "react";

/** A circle annotation drawn by the player */
export type CircleAnnotation = {
  id: number;
  lat: number;
  lon: number;
  /** [m] */
  radius: number;
};

const COLOR = "#9c27b0";
const STYLE: L.CircleMarkerOptions = {
  color: COLOR,
  weight: 2,
  fillColor: COLOR,
  fillOpacity: 0.08,
};
const HOVER_STYLE = { weight: 4, fillOpacity: 0.2 };
const LABEL_OPTS: L.TooltipOptions = {
  permanent: true,
  direction: "center",
  className: "circle-annotation-label",
};

function formatRadius(meters: number): string {
  return meters < 10_000
    ? `${(meters / 1000).toFixed(1)} km`
    : `${(meters / 1000).toFixed(0)} km`;
}

/** Whether a key press is meant for a text field instead of the map */
function isTyping(event: KeyboardEvent): boolean {
  const target = event.target;
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

/**
 * Circle annotations of the player.
 *
 * Press C to enter or leave the circle mode (Esc leaves it). In the circle
 * mode, a click sets the centre and a second click the radius; a right-click
 * on a circle deletes it. Outside the circle mode, the circles are only drawn
 * and don't catch clicks.
 *
 * @param canEnter whether C may enter the circle mode (e. g. not while an
 *   action's target is being picked)
 */
export default function CircleAnnotationLayer({
  map,
  circles,
  onCirclesChange,
  active,
  onActiveChange,
  canEnter,
}: {
  map: L.Map | null;
  circles: CircleAnnotation[];
  onCirclesChange: (circles: CircleAnnotation[]) => void;
  active: boolean;
  onActiveChange: (active: boolean) => void;
  canEnter: boolean;
}) {
  const circlesRef = useRef(circles);
  const onCirclesChangeRef = useRef(onCirclesChange);
  useEffect(() => {
    circlesRef.current = circles;
    onCirclesChangeRef.current = onCirclesChange;
  });

  // Centre of the circle being drawn and the current mouse position
  const [centre, setCentre] = useState<L.LatLng | null>(null);
  const [cursor, setCursor] = useState<L.LatLng | null>(null);
  const [wasActive, setWasActive] = useState(active);
  if (active !== wasActive) {
    setWasActive(active);
    setCentre(null);
  }

  // C toggles the circle mode, Esc leaves it.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (isTyping(event) || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      if (event.key === "c" || event.key === "C") {
        if (active) onActiveChange(false);
        else if (canEnter) onActiveChange(true);
      } else if (event.key === "Escape" && active) {
        onActiveChange(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [active, canEnter, onActiveChange]);

  // Map clicks: first the centre, then the radius.
  useEffect(() => {
    if (!map || !active) return;
    const container = map.getContainer();
    container.classList.add("action-mode");
    map.doubleClickZoom.disable();

    function handleClick(e: L.LeafletMouseEvent) {
      if (centre === null) {
        setCentre(e.latlng);
        setCursor(e.latlng);
        return;
      }
      const radius = map!.distance(centre, e.latlng);
      if (radius > 0) {
        const id = Math.max(0, ...circlesRef.current.map((c) => c.id)) + 1;
        onCirclesChangeRef.current([
          ...circlesRef.current,
          { id, lat: centre.lat, lon: centre.lng, radius },
        ]);
      }
      setCentre(null);
    }
    const handleMouseMove = (e: L.LeafletMouseEvent) => setCursor(e.latlng);
    // A right-click on the map (not on a circle) drops the pending centre.
    const handleContextMenu = () => setCentre(null);

    map.on("click", handleClick);
    map.on("mousemove", handleMouseMove);
    map.on("contextmenu", handleContextMenu);
    return () => {
      container.classList.remove("action-mode");
      map.doubleClickZoom.enable();
      map.off("click", handleClick);
      map.off("mousemove", handleMouseMove);
      map.off("contextmenu", handleContextMenu);
    };
  }, [map, active, centre]);

  // The circles; interactive (deletable) only in the circle mode.
  useEffect(() => {
    if (!map || circles.length === 0) return;
    const group = L.layerGroup().addTo(map);
    for (const circle of circles) {
      const layer = L.circle([circle.lat, circle.lon], {
        ...STYLE,
        radius: circle.radius,
        // A click inside a circle reaches the map: it sets a centre or radius.
        interactive: active,
      }).addTo(group);
      if (active) {
        layer.on("mouseover", () => layer.setStyle(HOVER_STYLE));
        layer.on("mouseout", () => layer.setStyle(STYLE));
        layer.on("contextmenu", (e: L.LeafletMouseEvent) => {
          // Don't let the map's right-click handlers see it.
          L.DomEvent.stopPropagation(e);
          L.DomEvent.preventDefault(e.originalEvent);
          onCirclesChangeRef.current(
            circlesRef.current.filter((c) => c.id !== circle.id),
          );
        });
      }
      L.marker([circle.lat, circle.lon], {
        icon: L.divIcon({ className: "", iconSize: [0, 0] }),
        interactive: false,
        keyboard: false,
      })
        .bindTooltip(formatRadius(circle.radius), LABEL_OPTS)
        .addTo(group);
    }
    return () => {
      group.remove();
    };
  }, [map, circles, active]);

  // Preview of the circle being drawn
  useEffect(() => {
    if (!map || centre === null || cursor === null) return;
    const radius = map.distance(centre, cursor);
    const group = L.layerGroup().addTo(map);
    L.circle(centre, {
      ...STYLE,
      radius,
      dashArray: "6, 4",
      interactive: false,
    }).addTo(group);
    L.polyline([centre, cursor], {
      color: COLOR,
      weight: 1,
      dashArray: "4, 4",
      interactive: false,
    })
      .bindTooltip(formatRadius(radius), LABEL_OPTS)
      .addTo(group);
    return () => {
      group.remove();
    };
  }, [map, centre, cursor]);

  if (!active) return null;
  return (
    <div className="action-banner">
      <span>
        <strong>Circle</strong>:{" "}
        {centre === null ? "click the centre" : "click the radius"}. Right-click
        a circle to delete it. C or Esc to leave.
      </span>
      <button className="action-button" onClick={() => onActiveChange(false)}>
        Done
      </button>
    </div>
  );
}
