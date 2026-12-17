import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatDate } from "@/lib/dates";
import { formatNumber } from "@/lib/numbers";

const dayOf = (time: number) => new Date(time).toISOString().slice(0, 10);

/** Andamento di un solo valore nel tempo, con l'elenco completo sotto. */
export function HistoryChart({ points, label, format, axis = (v) => formatNumber(v, 0), decimals = true, empty, list = true }: {
  points: { day: string; value: number }[];
  label: string;
  format: (value: number) => string;
  /** Testo breve per l'asse. */
  axis?: (value: number) => string;
  /** Spento se i valori sono posizioni in un elenco: sull'asse solo numeri interi. */
  decimals?: boolean;
  empty: string;
  list?: boolean;
}) {
  return (
    <>
      {points.length > 1 ? (
        <div className="h-[260px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points.map((p) => ({ at: Date.parse(p.day), value: p.value }))} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="hsl(var(--border))" vertical={false} />
              <XAxis
                dataKey="at"
                type="number"
                scale="time"
                domain={["dataMin", "dataMax"]}
                tickFormatter={(t) => formatDate(dayOf(t), "d MMM")}
                stroke="hsl(var(--muted-foreground))"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                minTickGap={40}
              />
              <YAxis
                domain={["auto", "auto"]}
                tickFormatter={axis}
                allowDecimals={decimals}
                width={52}
                stroke="hsl(var(--muted-foreground))"
                fontSize={11}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                labelFormatter={(t) => formatDate(dayOf(Number(t)))}
                formatter={(v: number) => [format(v), label]}
                contentStyle={{
                  backgroundColor: "hsl(var(--popover))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: 12,
                  fontSize: 12,
                }}
                itemStyle={{ color: "hsl(var(--popover-foreground))" }}
              />
              <Line
                dataKey="value"
                name={label}
                stroke="hsl(var(--chart-1))"
                strokeWidth={2}
                dot={{ r: 4, strokeWidth: 0, fill: "hsl(var(--chart-1))" }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{empty}</p>
      )}
      {list && (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-muted-foreground">Tutte le sessioni ({points.length})</summary>
          <ul className="mt-3 max-h-60 overflow-auto divide-y divide-border/60">
            {[...points].reverse().map((p) => (
              <li key={p.day} className="flex justify-between gap-4 py-1.5 pr-2 tabular-nums">
                <span>{formatDate(p.day)}</span>
                <span>{format(p.value)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
