"use client";

import { useMemo } from "react";

interface RadarChartProps {
  data: { name: string; value: number }[];
}

export function RadarChart({ data }: RadarChartProps) {
  const size = 260;
  const center = size / 2;
  const radius = (size / 2) - 45; // Hely a címkéknek

  const maxValue = useMemo(() => Math.max(...data.map(d => d.value), 1), [data]);

  const points = data.map((d, i) => {
    const angle = (Math.PI * 2 * i) / data.length - Math.PI / 2;
    const r = (d.value / maxValue) * radius;
    const x = center + r * Math.cos(angle);
    const y = center + r * Math.sin(angle);
    return { x, y, value: d.value, name: d.name, angle };
  });

  const polygonPoints = points.map(p => `${p.x},${p.y}`).join(" ");

  if (data.length < 3) {
    return <p className="text-sm app-muted text-center py-8">Nincs elég adat a radar diagramhoz (min. 3 izomcsoport).</p>;
  }

  return (
    <div className="w-full flex justify-center py-2">
      <svg width={size} height={size} className="overflow-visible">
        {/* Háttér rács (koncentrikus sokszögek) */}
        {[0.25, 0.5, 0.75, 1].map((scale) => (
          <polygon
            key={scale}
            points={data.map((_, i) => {
              const angle = (Math.PI * 2 * i) / data.length - Math.PI / 2;
              const r = radius * scale;
              const x = center + r * Math.cos(angle);
              const y = center + r * Math.sin(angle);
              return `${x},${y}`;
            }).join(" ")}
            fill="none"
            stroke="var(--border)"
            strokeWidth="1"
            className="opacity-40"
          />
        ))}

        {/* Tengelyek */}
        {points.map((p, i) => (
          <line
            key={i}
            x1={center}
            y1={center}
            x2={center + radius * Math.cos(p.angle)}
            y2={center + radius * Math.sin(p.angle)}
            stroke="var(--border)"
            strokeWidth="1"
            className="opacity-40"
          />
        ))}

        {/* Adat alakzat */}
        <polygon
          points={polygonPoints}
          fill="color-mix(in oklab, var(--accent) 15%, transparent)"
          stroke="var(--accent)"
          strokeWidth="2"
          strokeLinejoin="round"
        />

        {/* Pontok a csúcsokon */}
        {points.map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r="3"
            fill="var(--bg-elev)"
            stroke="var(--accent)"
            strokeWidth="2"
          />
        ))}

        {/* Címkék */}
        {points.map((p, i) => {
            const labelRadius = radius + 18;
            const x = center + labelRadius * Math.cos(p.angle);
            const y = center + labelRadius * Math.sin(p.angle);
            
            // Pozicionálás az elhelyezkedés alapján
            const isTop = Math.abs(p.angle + Math.PI / 2) < 0.1;
            const isBottom = Math.abs(p.angle - Math.PI / 2) < 0.1;
            const isRight = p.x > center + 5;
            const isLeft = p.x < center - 5;

            let textAnchor: "middle" | "start" | "end" = "middle";
            if (isRight) textAnchor = "start";
            if (isLeft) textAnchor = "end";

            let dy = "0.35em";
            if (isTop) dy = "0";
            if (isBottom) dy = "0.8em";

            return (
                <text
                    key={i}
                    x={x}
                    y={y}
                    dy={dy}
                    textAnchor={textAnchor}
                    className="text-[10px] fill-[var(--foreground)] font-bold uppercase tracking-wide opacity-80"
                >
                    {p.name}
                </text>
            );
        })}
      </svg>
    </div>
  );
}
