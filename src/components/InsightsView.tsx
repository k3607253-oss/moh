import type { ListeningInsights } from '../services/smartPlaylists';
import { formatDurationLong } from '../utils/lrcParser';

interface InsightsViewProps {
  insights: ListeningInsights;
  trackCount: number;
}

export function InsightsView({ insights, trackCount }: InsightsViewProps) {
  const maxDayMin = Math.max(1, ...insights.dailyBars.map((d) => d.minutes));
  const maxHour = Math.max(1, ...insights.hourlyCounts);
  const maxGenreSec = Math.max(1, ...insights.topGenres.map((g) => g.seconds));

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Insights</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Local listening statistics computed privately on this device
        </p>
      </div>

      {/* Top KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Today', value: formatDurationLong(insights.todaySeconds) },
          { label: 'Past 7 days', value: formatDurationLong(insights.weekSeconds) },
          { label: 'Total plays', value: String(insights.totalPlays) },
          { label: 'Active streak', value: `${insights.streakDays} days` },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-2xl liquid-glass p-5">
            <p className="text-xs text-[var(--text-secondary)]">{kpi.label}</p>
            <p className="mt-1.5 font-display text-3xl font-semibold tabular-nums tracking-tight">
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* 7-Day Listening Bar Chart + Format Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 rounded-3xl liquid-glass p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-semibold">Daily listening time</h2>
            <p className="text-xs text-[var(--text-secondary)]">Minutes played over the last 7 days</p>
          </div>

          <div className="flex h-48 items-end justify-between gap-3 pt-4">
            {insights.dailyBars.map((bar) => {
              const pct = Math.max(6, (bar.minutes / maxDayMin) * 100);
              return (
                <div key={bar.label} className="flex flex-1 flex-col items-center gap-2 h-full justify-end">
                  <span className="font-mono-num text-[11px] text-[var(--text-tertiary)]">
                    {bar.minutes > 0 ? `${bar.minutes.toFixed(1)}` : '—'}
                  </span>
                  <div className="flex w-full max-w-[44px] flex-1 items-end">
                    <div
                      className="w-full rounded-t-xl transition-all duration-300"
                      style={{
                        height: `${pct}%`,
                        backgroundColor: bar.isToday ? 'var(--accent-color)' : 'var(--border-hairline)',
                        opacity: bar.minutes > 0 ? 1 : 0.45,
                      }}
                    />
                  </div>
                  <span className="text-xs font-medium text-[var(--text-secondary)]">{bar.label}</span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-4 rounded-3xl liquid-glass p-6 space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold">Audio formats</h2>
            <p className="text-xs text-[var(--text-secondary)]">{trackCount} files in library</p>
          </div>

          <div className="space-y-3 pt-1">
            {insights.formatBreakdown.length === 0 ? (
              <p className="text-xs text-[var(--text-tertiary)]">Import tracks to view format stats.</p>
            ) : (
              insights.formatBreakdown.map((item) => {
                const pct = Math.round((item.count / Math.max(1, trackCount)) * 100);
                return (
                  <div key={item.format} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">
                        {item.format} · {item.isLossless ? 'Lossless' : 'Compressed'}
                      </span>
                      <span className="font-mono-num text-[var(--text-secondary)]">
                        {item.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: item.isLossless ? 'var(--accent-color)' : 'var(--text-tertiary)',
                        }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Top Genres + Artists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-3xl liquid-glass p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold">Top genres</h2>
          <div className="space-y-3">
            {insights.topGenres.map((g) => (
              <div key={g.genre} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">{g.genre}</span>
                  <span className="font-mono-num text-[var(--text-secondary)]">
                    {formatDurationLong(g.seconds)}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(8, (g.seconds / maxGenreSec) * 100)}%`,
                      backgroundColor: 'var(--accent-color)',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-3xl liquid-glass p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold">Listening clock</h2>
          <p className="text-xs text-[var(--text-secondary)]">Activity by hour of day (00–23)</p>
          <div className="grid grid-cols-12 gap-1.5 pt-2">
            {insights.hourlyCounts.map((count, hour) => {
              const intensity = count / maxHour;
              return (
                <div key={hour} className="flex flex-col items-center gap-1">
                  <div
                    title={`${hour.toString().padStart(2, '0')}:00 — ${count} events`}
                    className="aspect-square w-full rounded-md"
                    style={{
                      backgroundColor:
                        count > 0
                          ? `rgba(var(--accent-rgb), ${0.22 + intensity * 0.78})`
                          : 'var(--surface-subtle)',
                    }}
                  />
                  {hour % 4 === 0 && (
                    <span className="font-mono-num text-[9px] text-[var(--text-tertiary)]">
                      {hour.toString().padStart(2, '0')}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
