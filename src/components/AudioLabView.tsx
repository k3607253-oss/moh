import { RotateCcw, Save, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { audioEngine } from '../services/audioEngine';
import {
  downsample32To10,
  EQ_LABELS_10,
  EQ_LABELS_32,
  interpolate10To32,
} from '../services/dspPresets';
import type { DspSettings, EqBandCount, EqPreset } from '../types/music';
import { EqCurveCanvas } from './EqCurveCanvas';

interface AudioLabViewProps {
  dsp: DspSettings;
  presets: EqPreset[];
  isPlaying: boolean;
  isDark: boolean;
  accentRgb: [number, number, number];
  onUpdateDsp: (next: DspSettings) => void;
  onSavePreset: (name: string) => void;
  onDeletePreset: (id: string) => void;
}

export function AudioLabView({
  dsp,
  presets,
  isPlaying,
  isDark,
  accentRgb,
  onUpdateDsp,
  onSavePreset,
  onDeletePreset,
}: AudioLabViewProps) {
  const [newPresetName, setNewPresetName] = useState('');
  const [meterLevel, setMeterLevel] = useState(0);

  useEffect(() => {
    if (!isPlaying) {
      setMeterLevel(0);
      return;
    }
    let rafId = 0;
    const sample = () => {
      setMeterLevel(audioEngine.getOutputLevel());
      rafId = requestAnimationFrame(sample);
    };
    rafId = requestAnimationFrame(sample);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  const activeBands = dsp.eqMode === 32 ? dsp.bands32 : dsp.bands10;
  const activeLabels = dsp.eqMode === 32 ? EQ_LABELS_32 : EQ_LABELS_10;

  const setBandValue = (index: number, db: number) => {
    if (dsp.eqMode === 32) {
      const next32 = [...dsp.bands32];
      next32[index] = db;
      onUpdateDsp({
        ...dsp,
        activePresetId: 'custom',
        bands32: next32,
        bands10: downsample32To10(next32),
      });
    } else {
      const next10 = [...dsp.bands10];
      next10[index] = db;
      onUpdateDsp({
        ...dsp,
        activePresetId: 'custom',
        bands10: next10,
        bands32: interpolate10To32(next10),
      });
    }
  };

  const switchMode = (mode: EqBandCount) => {
    if (mode === dsp.eqMode) return;
    onUpdateDsp({
      ...dsp,
      eqMode: mode,
      bands32: mode === 32 ? interpolate10To32(dsp.bands10) : dsp.bands32,
    });
  };

  const applyPreset = (preset: EqPreset) => {
    onUpdateDsp({
      ...dsp,
      eqEnabled: true,
      activePresetId: preset.id,
      bands10: [...preset.bands10],
      bands32: preset.bands32 ? [...preset.bands32] : interpolate10To32(preset.bands10),
      bassBoostDb: preset.bassBoost,
      virtualSurround: preset.virtualSurround,
    });
  };

  const resetFlat = () => {
    onUpdateDsp({
      ...dsp,
      activePresetId: 'flat',
      bands10: new Array(10).fill(0),
      bands32: new Array(32).fill(0),
      preampDb: 0,
      bassBoostDb: 0,
      virtualSurround: 0,
      stereoBalance: 0,
    });
  };

  const activePreset = presets.find((p) => p.id === dsp.activePresetId);

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Audio Lab</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Real-time Web Audio DSP · {dsp.eqMode}-band ISO peaking filters, spatial matrix, and soft limiter
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={resetFlat}
            className="flex items-center gap-1.5 rounded-full liquid-glass px-3.5 py-2 text-xs font-medium hover:bg-[var(--surface-subtle)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Flat
          </button>

          <button
            type="button"
            onClick={() => onUpdateDsp({ ...dsp, eqEnabled: !dsp.eqEnabled })}
            className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
              dsp.eqEnabled
                ? 'text-white'
                : 'liquid-glass text-[var(--text-secondary)]'
            }`}
            style={dsp.eqEnabled ? { backgroundColor: 'var(--accent-color)' } : undefined}
          >
            {dsp.eqEnabled ? 'EQ Active' : 'EQ Bypassed'}
          </button>
        </div>
      </div>

      {/* Live Response Curve & Output Meter */}
      <section className="rounded-3xl liquid-glass p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="flex rounded-full bg-[var(--surface-subtle)] p-1">
              {([10, 32] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => switchMode(m)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    dsp.eqMode === m
                      ? 'bg-[var(--surface-glass-strong)] text-[var(--text-primary)] shadow-sm'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {m}-Band
                </button>
              ))}
            </div>
            <span className="hidden sm:inline text-xs text-[var(--text-tertiary)] font-mono-num">
              {activePreset?.name ?? 'Custom Curve'}
            </span>
          </div>

          {/* Real Output Meter */}
          <div className="flex items-center gap-2.5">
            <span className="text-[11px] text-[var(--text-secondary)]">Output</span>
            <div className="h-2 w-28 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
              <div
                className="h-full rounded-full transition-transform duration-75 origin-left"
                style={{
                  transform: `scaleX(${Math.max(0.02, meterLevel)})`,
                  background:
                    meterLevel > 0.88
                      ? 'linear-gradient(90deg, var(--accent-color), #f43f5e)'
                      : 'var(--accent-color)',
                }}
              />
            </div>
          </div>
        </div>

        <EqCurveCanvas dsp={dsp} isPlaying={isPlaying} accentRgb={accentRgb} isDark={isDark} />

        {/* Interactive Graphic EQ Faders */}
        <div className="overflow-x-auto pb-2 scrollbar-subtle">
          <div
            className={`grid items-end gap-1.5 pt-2 ${
              dsp.eqMode === 32 ? 'min-w-[880px] grid-cols-[repeat(32,minmax(0,1fr))]' : 'min-w-[460px] grid-cols-10'
            }`}
          >
            {activeBands.map((val, idx) => (
              <div key={activeLabels[idx]} className="flex flex-col items-center gap-2">
                <span className="font-mono-num text-[10px] text-[var(--text-secondary)]">
                  {val > 0 ? `+${val.toFixed(0)}` : val.toFixed(0)}
                </span>
                <div className="relative flex h-36 w-full items-center justify-center">
                  <div className="pointer-events-none h-full w-[2px] rounded-full bg-[var(--border-hairline)]" />
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={0.5}
                    value={val}
                    onChange={(e) => setBandValue(idx, parseFloat(e.target.value))}
                    aria-label={`${activeLabels[idx]} Hz gain`}
                    className="aurelia-slider absolute w-32 -rotate-90"
                  />
                </div>
                <span className="font-mono-num text-[10px] text-[var(--text-tertiary)]">
                  {activeLabels[idx]}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Presets Row */}
      <section className="rounded-3xl liquid-glass p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold">Equalizer Presets</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newPresetName.trim()) return;
              onSavePreset(newPresetName.trim());
              setNewPresetName('');
            }}
            className="flex items-center gap-2"
          >
            <input
              value={newPresetName}
              onChange={(e) => setNewPresetName(e.target.value)}
              placeholder="Save custom preset…"
              className="rounded-full bg-[var(--surface-subtle)] px-3.5 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[var(--accent-color)]"
            />
            <button
              type="submit"
              className="flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] hover:bg-[var(--border-hairline)] px-3.5 py-1.5 text-xs font-medium transition-colors"
            >
              <Save className="h-3.5 w-3.5" />
              Save
            </button>
          </form>
        </div>

        <div className="flex flex-wrap gap-2">
          {presets.map((preset) => {
            const active = dsp.activePresetId === preset.id;
            return (
              <div
                key={preset.id}
                className={`flex items-center gap-1 rounded-full transition-colors ${
                  active ? 'text-white' : 'bg-[var(--surface-subtle)] hover:bg-[var(--border-hairline)]'
                }`}
                style={active ? { backgroundColor: 'var(--accent-color)' } : undefined}
              >
                <button
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className="px-4 py-2 text-xs font-medium whitespace-nowrap"
                >
                  {preset.name}
                </button>
                {!preset.isBuiltIn && (
                  <button
                    type="button"
                    onClick={() => onDeletePreset(preset.id)}
                    aria-label={`Delete ${preset.name}`}
                    className="pr-2.5 opacity-70 hover:opacity-100"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Spatial, Dynamics & Playback Processing Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Acoustic Shaping */}
        <section className="rounded-3xl liquid-glass p-5 sm:p-6 space-y-5">
          <h2 className="font-display text-lg font-semibold">Spatial & Tone</h2>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">Bass Enhancement (78 Hz shelf)</span>
              <span className="font-mono-num text-[var(--text-secondary)]">+{dsp.bassBoostDb.toFixed(1)} dB</span>
            </div>
            <input
              type="range"
              min={0}
              max={12}
              step={0.5}
              value={dsp.bassBoostDb}
              onChange={(e) => onUpdateDsp({ ...dsp, bassBoostDb: parseFloat(e.target.value) })}
              className="aurelia-slider w-full"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">Virtual Surround (Haas cross-feed)</span>
              <span className="font-mono-num text-[var(--text-secondary)]">{dsp.virtualSurround}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={dsp.virtualSurround}
              onChange={(e) => onUpdateDsp({ ...dsp, virtualSurround: parseInt(e.target.value, 10) })}
              className="aurelia-slider w-full"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">Stereo Balance</span>
              <span className="font-mono-num text-[var(--text-secondary)]">
                {dsp.stereoBalance === 0
                  ? 'Center'
                  : dsp.stereoBalance < 0
                    ? `L ${Math.round(Math.abs(dsp.stereoBalance) * 100)}%`
                    : `R ${Math.round(dsp.stereoBalance * 100)}%`}
              </span>
            </div>
            <input
              type="range"
              min={-1}
              max={1}
              step={0.05}
              value={dsp.stereoBalance}
              onChange={(e) => onUpdateDsp({ ...dsp, stereoBalance: parseFloat(e.target.value) })}
              className="aurelia-slider w-full"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">Preamp Gain</span>
              <span className="font-mono-num text-[var(--text-secondary)]">
                {dsp.preampDb > 0 ? `+${dsp.preampDb.toFixed(1)}` : dsp.preampDb.toFixed(1)} dB
              </span>
            </div>
            <input
              type="range"
              min={-12}
              max={12}
              step={0.5}
              value={dsp.preampDb}
              onChange={(e) => onUpdateDsp({ ...dsp, preampDb: parseFloat(e.target.value) })}
              className="aurelia-slider w-full"
            />
          </div>
        </section>

        {/* Playback Engine & Dynamics */}
        <section className="rounded-3xl liquid-glass p-5 sm:p-6 space-y-5">
          <h2 className="font-display text-lg font-semibold">Dynamics & Transitions</h2>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">Crossfade Duration</span>
              <span className="font-mono-num text-[var(--text-secondary)]">
                {dsp.crossfadeSeconds === 0 ? 'Off' : `${dsp.crossfadeSeconds.toFixed(1)} s`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={12}
              step={0.5}
              value={dsp.crossfadeSeconds}
              onChange={(e) => onUpdateDsp({ ...dsp, crossfadeSeconds: parseFloat(e.target.value) })}
              className="aurelia-slider w-full"
            />
          </div>

          {[
            {
              label: 'ReplayGain Normalization',
              desc: 'Applies computed per-track RMS offset to keep volume balanced',
              value: dsp.replayGainEnabled,
              toggle: () => onUpdateDsp({ ...dsp, replayGainEnabled: !dsp.replayGainEnabled }),
            },
            {
              label: 'Soft Brickwall Limiter',
              desc: 'Prevents digital clipping when boosting EQ or bass enhancement',
              value: dsp.limiterEnabled,
              toggle: () => onUpdateDsp({ ...dsp, limiterEnabled: !dsp.limiterEnabled }),
            },
            {
              label: 'Gapless Playback',
              desc: 'Pre-loads dual audio decks for continuous transitions between tracks',
              value: dsp.gaplessEnabled,
              toggle: () => onUpdateDsp({ ...dsp, gaplessEnabled: !dsp.gaplessEnabled }),
            },
          ].map((item) => (
            <div key={item.label} className="flex items-center justify-between gap-4 pt-1">
              <div>
                <p className="text-sm font-medium">{item.label}</p>
                <p className="text-xs text-[var(--text-secondary)]">{item.desc}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={item.value}
                onClick={item.toggle}
                className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                  item.value ? '' : 'bg-[var(--border-hairline)]'
                }`}
                style={item.value ? { backgroundColor: 'var(--accent-color)' } : undefined}
              >
                <span
                  className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    item.value ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
