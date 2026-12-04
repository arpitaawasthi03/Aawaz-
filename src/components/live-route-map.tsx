"use client";

import { useState } from "react";
import type { Coordinates, Domain } from "@/types/agent";

interface LiveRouteMapProps {
  domain: Domain;
  startLabel: string;
  endLabel: string;
  startCoords?: Coordinates;
  endCoords?: Coordinates;
  currentCoords?: Coordinates;
  progress: number;
  etaMin: number;
  cancelled?: boolean;
}

const DEFAULT_START: Coordinates = { latitude: 26.852, longitude: 80.946 };
const DEFAULT_END: Coordinates = { latitude: 26.851, longitude: 81.008 };

export function LiveRouteMap({
  domain,
  startLabel,
  endLabel,
  startCoords = DEFAULT_START,
  endCoords = DEFAULT_END,
  currentCoords,
  progress,
  etaMin,
  cancelled = false,
}: LiveRouteMapProps) {
  const [zoom, setZoom] = useState(1);
  const clampedProgress = cancelled ? 0 : Math.min(100, Math.max(4, progress));
  const t = clampedProgress / 100;

  // Map lat/lon bounds into a clean SVG viewport (420x230).
  const minLat = Math.min(startCoords.latitude, endCoords.latitude);
  const maxLat = Math.max(startCoords.latitude, endCoords.latitude);
  const minLon = Math.min(startCoords.longitude, endCoords.longitude);
  const maxLon = Math.max(startCoords.longitude, endCoords.longitude);
  const latSpan = Math.max(0.025, maxLat - minLat);
  const lonSpan = Math.max(0.035, maxLon - minLon);

  const project = (pt: Coordinates) => {
    const nx = (pt.longitude - minLon) / lonSpan;
    const ny = 1 - (pt.latitude - minLat) / latSpan;
    return {
      x: 56 + nx * 308,
      y: 44 + ny * 138,
    };
  };

  const p1 = project(startCoords);
  const p2 = project(endCoords);
  const midX = (p1.x + p2.x) / 2;
  const midY = Math.min(p1.y, p2.y) - 34;

  const mover = currentCoords
    ? project(currentCoords)
    : {
        x: (1 - t) * (1 - t) * p1.x + 2 * (1 - t) * t * midX + t * t * p2.x,
        y: (1 - t) * (1 - t) * p1.y + 2 * (1 - t) * t * midY + t * t * p2.y,
      };

  const remainingEta = cancelled ? 0 : Math.max(1, Math.round(etaMin * (1 - t * 0.85)));
  const iconLabel =
    domain === "ride"
      ? "Partner"
      : domain === "courier"
        ? "Courier"
        : domain === "food"
          ? "Kitchen"
          : "Store";

  return (
    <div
      className="live-route-map"
      role="region"
      aria-label={`Live GPS route from ${startLabel} to ${endLabel}`}
    >
      <svg
        viewBox="0 0 420 230"
        style={{
          width: "100%",
          height: "100%",
          transform: `scale(${zoom})`,
          transformOrigin: "center",
          transition: "transform 220ms ease",
        }}
      >
        <defs>
          <linearGradient id="sgRouteGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FDA481" />
            <stop offset="100%" stopColor="#B4182D" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="420" height="230" fill="#181A2F" />
        {/* Midnight city grid blocks */}
        <g stroke="#242E49" strokeWidth="1.2">
          {[35, 70, 105, 140, 175, 210].map((y) => (
            <line key={`h-${y}`} x1="0" y1={y} x2="420" y2={y} />
          ))}
          {[42, 98, 154, 210, 266, 322, 378].map((x) => (
            <line key={`v-${x}`} x1={x} y1="0" x2={x} y2="230" />
          ))}
        </g>
        <g fill="#242E49" opacity="0.55">
          <rect x="48" y="42" width="46" height="24" rx="5" />
          <rect x="160" y="42" width="44" height="24" rx="5" />
          <rect x="272" y="76" width="44" height="24" rx="5" />
          <rect x="104" y="146" width="44" height="24" rx="5" />
          <rect x="272" y="146" width="44" height="24" rx="5" />
        </g>

        {/* Full planned route curve */}
        <path
          d={`M ${p1.x} ${p1.y} Q ${midX} ${midY} ${p2.x} ${p2.y}`}
          fill="none"
          stroke="#37415C"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray="6 6"
        />

        {/* Active progress overlay */}
        {!cancelled ? (
          <path
            d={`M ${p1.x} ${p1.y} Q ${midX} ${midY} ${mover.x} ${mover.y}`}
            fill="none"
            stroke="url(#sgRouteGrad)"
            strokeWidth="6"
            strokeLinecap="round"
          />
        ) : null}

        {/* Origin marker */}
        <circle
          cx={p1.x}
          cy={p1.y}
          r="8"
          fill="#242E49"
          stroke="#FDA481"
          strokeWidth="3"
        />
        <text
          x={p1.x}
          y={p1.y - 14}
          textAnchor="middle"
          fill="#FDA481"
          fontSize="10"
          fontWeight="700"
        >
          {startLabel.split(",")[0]}
        </text>

        {/* Destination marker */}
        <circle
          cx={p2.x}
          cy={p2.y}
          r="9"
          fill="#B4182D"
          stroke="#FFE4D6"
          strokeWidth="2.5"
        />
        <text
          x={p2.x}
          y={p2.y + 20}
          textAnchor="middle"
          fill="#FFE4D6"
          fontSize="10"
          fontWeight="700"
        >
          {endLabel.split(",")[0]}
        </text>

        {/* Moving live driver/rider beacon */}
        {!cancelled ? (
          <g>
            <circle cx={mover.x} cy={mover.y} r="15" fill="rgba(253, 164, 129, 0.25)" />
            <circle
              cx={mover.x}
              cy={mover.y}
              r="7"
              fill="#FDA481"
              stroke="#181A2F"
              strokeWidth="2.5"
            />
          </g>
        ) : null}
      </svg>

      <div className="live-map-hud">
        <span className="live-map-pill">
          {cancelled
            ? "Route cancelled"
            : `${iconLabel} · ${clampedProgress}% · ETA ${remainingEta} min`}
        </span>
        <div className="live-map-zoom">
          <button
            type="button"
            aria-label="Zoom in map"
            onClick={() => setZoom((z) => Math.min(1.45, Number((z + 0.15).toFixed(2))))}
          >
            +
          </button>
          <button
            type="button"
            aria-label="Zoom out map"
            onClick={() => setZoom((z) => Math.max(0.85, Number((z - 0.15).toFixed(2))))}
          >
            -
          </button>
          <button type="button" aria-label="Recenter map" onClick={() => setZoom(1)}>
            ↺
          </button>
        </div>
      </div>
    </div>
  );
}
