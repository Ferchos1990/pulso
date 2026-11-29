import { routePath, type TrackPoint } from "@/lib/logic/activity";

/** Miniatura del recorrido sin mapa (routeSvg de v1). */
export function RouteThumb({
  points,
  size = 84,
}: {
  points: readonly TrackPoint[];
  size?: number;
}) {
  const p = routePath(points, size, size, 8);
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      width={size}
      height={size}
      aria-hidden
      className="shrink-0 rounded-[10px] bg-surface-2"
    >
      {p ? (
        <>
          <path
            d={p.d}
            fill="none"
            stroke="var(--move)"
            strokeWidth={size < 70 ? 2.5 : 3}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle
            cx={p.start[0]}
            cy={p.start[1]}
            r={3.5}
            fill="var(--surface)"
            stroke="var(--move)"
            strokeWidth={2}
          />
          <circle cx={p.end[0]} cy={p.end[1]} r={3.5} fill="var(--move)" />
        </>
      ) : (
        <text
          x={size / 2}
          y={size / 2 + 5}
          textAnchor="middle"
          fill="var(--muted-ink)"
          fontSize={16}
        >
          —
        </text>
      )}
    </svg>
  );
}
