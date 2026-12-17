import React, { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { money } from "./api";

function Building({ variant }) {
  const color = ["#658b76", "#c18c64", "#758e9a", "#9e8875"][variant % 4];
  return (
    <svg viewBox="0 0 120 100" className="building" aria-hidden="true">
      <rect width="120" height="100" fill="#e6ecdf" />
      <circle cx="88" cy="24" r="15" fill="#fff3d3" />
      <path fill="#c6d9c1" d="M0 63 Q28 35 64 62 T120 52V100H0Z" />
      <path fill="#afc9ab" d="M0 81 Q75 64 120 80V100H0Z" />
      <path fill="#ede0ca" d="M56 78L32 100H87L68 78Z" />
      <path fill="#bcbfae" d="M83 17L102 26V81H83Z" />
      <rect x="25" y="17" width="61" height="65" fill="#fffaf0" />
      <path stroke={color} strokeWidth="5" d="M21 17H89L104 25" />
      {[0, 1, 2].map((row) => (
        <g key={row}>
          {[0, 1, 2, 3].map((col) => (
            <rect
              key={col}
              x={31 + col * 14}
              y={24 + row * 15}
              width="8"
              height="10"
              fill={color}
            />
          ))}
          <path
            d={"M24 " + (35 + row * 15) + "h63"}
            stroke="#d7d1bc"
            strokeWidth="3"
          />
        </g>
      ))}
      <rect x="49" y="68" width="14" height="14" fill="#426556" />
      {[16, 102].map((x, i) => (
        <g key={x}>
          <path d={"M" + x + " 86v-25"} stroke="#886a50" strokeWidth="3" />
          <ellipse
            cx={x}
            cy={60 + i * 9}
            rx={11 - i * 3}
            ry={16 - i * 4}
            fill={i ? "#82a581" : "#60916d"}
          />
        </g>
      ))}
    </svg>
  );
}

export function Photo({ property: p, index = 0 }) {
  return p.images?.length ? (
    <img src={p.images[index] || p.images[0]} alt={p.title} />
  ) : (
    <Building variant={p.title.length} />
  );
}

export function Card({ property: p, open }) {
  return (
    <button
      className="card flex items-center text-left"
      onClick={() => open(p)}
    >
      <span className="thumb">
        <Photo property={p} />
      </span>
      <span className="min-w-0">
        <strong className="block truncate">{p.title}</strong>
        {p.example && <small className="block">Example listing</small>}
        <small className="block truncate">
          {[p.location.locality, p.location.city].filter(Boolean).join(", ")}
        </small>
        <b className="price">
          {money(p.price)}
          {p.listingType === "rent" && " / mo"}
        </b>
        <small className="block">
          {[
            p.bedrooms != null ? p.bedrooms + " BHK" : p.propertyType,
            p.areaSqFt && p.areaSqFt + " sq ft",
          ]
            .filter(Boolean)
            .join(" · ")}
        </small>
      </span>
    </button>
  );
}

const positions = {
  Hebbal: [20, 23],
  Whitefield: [77, 32],
  Koramangala: [29, 75],
  "HSR Layout": [61, 76],
};
const slots = [
  [25, 18],
  [70, 18],
  [25, 49],
  [70, 49],
  [25, 80],
  [70, 80],
];

export function AreaMap({ areas, city, onPick, mode }) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState([0, 0]);
  const [drag, setDrag] = useState(null);
  const cap = (n) => Math.min(80 * (zoom - 1), Math.max(-80 * (zoom - 1), n));
  function change(delta) {
    setZoom((z) => Math.min(1.8, Math.max(1, z + delta)));
    setPan([0, 0]);
  }
  const known = areas.every((a) => positions[a.locality]);
  return (
    <article className="map-panel panel">
      <div className="flex items-center justify-between px-5 py-4">
        <h3>Neighbourhood prices</h3>
        <span className="pill">{city}</span>
      </div>
      <div className="map">
        <div
          className="map-art"
          style={{
            transform:
              "translate(" +
              pan[0] +
              "px," +
              pan[1] +
              "px) scale(" +
              zoom +
              ")",
            touchAction: zoom > 1 ? "none" : "pan-y",
          }}
          onPointerDown={(e) => {
            if (zoom > 1 && !e.target.closest("button")) {
              e.currentTarget.setPointerCapture(e.pointerId);
              setDrag([e.clientX - pan[0], e.clientY - pan[1]]);
            }
          }}
          onPointerMove={(e) =>
            drag && setPan([cap(e.clientX - drag[0]), cap(e.clientY - drag[1])])
          }
          onPointerUp={() => setDrag(null)}
          onPointerCancel={() => setDrag(null)}
        >
          <svg
            viewBox="0 0 800 380"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <pattern
                id="streets"
                width="63"
                height="46"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(-9)"
              >
                <path
                  d="M0 0H63V46H0Z M30 0V24H63"
                  stroke="#fff"
                  fill="none"
                  strokeWidth="2"
                  opacity=".36"
                />
              </pattern>
            </defs>
            <rect width="800" height="380" fill="#f6e6c9" />
            <path d="M0 0H296L278 170L0 204Z" fill="#dbe8d7" />
            <path d="M0 204L294 181L417 380H0Z" fill="#f1dcd1" />
            <path
              d="M0 104L110 98L110 161L43 177L0 148ZM441 242L523 245L546 286L482 317L425 281ZM677 0H800V63L708 55Z"
              fill="#bad6b0"
              opacity=".72"
            />
            <rect width="800" height="380" fill="url(#streets)" />
            <g stroke="white" fill="none">
              <path
                strokeWidth="6"
                d="M-5 74H810M110 0V380M505 0V380M700 0V380M-5 289L810 279M0 346L300 318L473 380"
              />
              <path
                strokeWidth="12"
                d="M295 -10L273 166L413 390M-5 205L805 182"
              />
            </g>
            <path
              d="M644 -10Q584 68 635 122T622 229T667 398"
              fill="none"
              stroke="#aed4d8"
              strokeWidth="17"
            />
          </svg>
          {areas.slice(0, 6).map((a, i) => {
            const [x, y] = known ? positions[a.locality] : slots[i];
            return (
              <button
                key={a.locality}
                className={
                  "pin " + (a.locality === "HSR Layout" ? "active" : "")
                }
                style={{
                  left: x + "%",
                  top: y + "%",
                  transform: "translate(-50%,-50%) scale(" + 1 / zoom + ")",
                }}
                onClick={() => onPick(a.locality)}
              >
                <span>{a.locality}</span>
                <strong>{money(a.averagePrice)}</strong>
              </button>
            );
          })}
          {!areas.length && (
            <div className="absolute inset-0 grid place-items-center">
              <span className="panel p-3">No area prices yet</span>
            </div>
          )}
        </div>
        <div className="zoom">
          <button
            aria-label="Zoom in"
            onClick={() => change(0.4)}
            disabled={zoom >= 1.8}
          >
            <Plus size={17} />
          </button>
          <button
            aria-label="Zoom out"
            onClick={() => change(-0.4)}
            disabled={zoom <= 1}
          >
            <Minus size={17} />
          </button>
        </div>
      </div>
      <div className="px-5 py-4">
        <h4>Average asking prices {mode === "rent" ? "per month" : ""}</h4>
        <div className="legend">
          <span>Lower</span>
          <span>Mid-range</span>
          <span>Higher</span>
        </div>
        <small>Illustrative map. Select a neighbourhood to see homes.</small>
      </div>
    </article>
  );
}
