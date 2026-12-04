import { describe, expect, it } from 'vitest';
import {
  clampFrameDelta,
  computeSmoothLerpAlpha,
  createFpsTelemetryMeter,
  getReducedMotionScale,
  resolveStudioShortcut,
  shouldRunAnimationLoop,
} from '../wave9Studio';

describe('Wave 9 VIP Pro Smoothness & Studio Lifecycle Engine', () => {
  it('clamps frame delta cleanly for 60Hz, 120Hz, resume spikes, and invalid timestamps', () => {
    expect(clampFrameDelta(1016.67, 1000)).toBeCloseTo(0.01667, 4);
    expect(clampFrameDelta(1008.33, 1000)).toBeCloseTo(0.00833, 4);
    expect(clampFrameDelta(46000, 1000)).toBe(0.05);
    expect(clampFrameDelta(1000, 1000)).toBe(0.001);
    expect(clampFrameDelta(900, 1000)).toBe(0.001);
  });

  it('computes frame-rate-independent exponential smoothing identical across 60Hz and 120Hz', () => {
    const dt60 = 1 / 60;
    const dt120 = 1 / 120;
    const k = 7.5;

    const v60 = computeSmoothLerpAlpha(k, dt60);
    const a120 = computeSmoothLerpAlpha(k, dt120);
    const v120 = a120 + (1 - a120) * a120;

    expect(v120).toBeCloseTo(v60, 6);
    expect(computeSmoothLerpAlpha(k, 0)).toBe(0);
  });

  it('gates rAF lifecycle cleanly across visibilitychange, IntersectionObserver, and user pause', () => {
    expect(shouldRunAnimationLoop({ tabVisible: true, inViewport: true, userPaused: false })).toBe(true);
    expect(shouldRunAnimationLoop({ tabVisible: false, inViewport: true, userPaused: false })).toBe(false);
    expect(shouldRunAnimationLoop({ tabVisible: true, inViewport: false, userPaused: false })).toBe(false);
    expect(shouldRunAnimationLoop({ tabVisible: true, inViewport: true, userPaused: true })).toBe(false);
  });

  it('attenuates ambient motion cleanly when prefers-reduced-motion is active', () => {
    expect(getReducedMotionScale(false)).toBe(1);
    expect(getReducedMotionScale(true)).toBeLessThan(0.2);
    expect(getReducedMotionScale(true)).toBeGreaterThan(0);
  });

  it('throttles Live FPS telemetry updates to 500ms windows with clean EN/VI paused labels', () => {
    const meter = createFpsTelemetryMeter(500);
    meter.reset(1000);

    for (let i = 1; i <= 29; i += 1) {
      expect(meter.sample(1000 + i * 16.6)).toBeNull();
    }
    const sample = meter.sample(1500);
    expect(sample).not.toBeNull();
    expect(sample?.fps).toBe(60);
    expect(sample?.frameTimeMs).toBeCloseTo(16.7, 1);
    expect(sample?.label).toBe('60 FPS · 16.7ms');

    expect(meter.formatPaused('en')).toBe('PAUSED · 0ms');
    expect(meter.formatPaused('vi')).toBe('TẠM DỪNG · 0ms');
  });

  it('resolves studio keyboard shortcuts while ignoring form inputs, modifiers, and focused buttons', () => {
    expect(resolveStudioShortcut({ key: '1', targetTagName: 'BODY' }, 4, false)).toEqual({
      type: 'section',
      index: 1,
    });
    expect(resolveStudioShortcut({ key: '4', targetTagName: 'DIV' }, 4, false)).toEqual({
      type: 'section',
      index: 4,
    });
    expect(resolveStudioShortcut({ key: ' ', code: 'Space', targetTagName: 'BODY' }, 4, false)).toEqual({
      type: 'toggle-pause',
    });
    expect(resolveStudioShortcut({ key: 'r', targetTagName: 'BODY' }, 4, false)).toEqual({
      type: 'reset-camera',
    });
    expect(resolveStudioShortcut({ key: 'l', targetTagName: 'BODY' }, 4, false)).toEqual({
      type: 'toggle-lang',
    });
    expect(resolveStudioShortcut({ key: '?', shiftKey: true, targetTagName: 'BODY' }, 4, false)).toEqual({
      type: 'toggle-help',
    });
    expect(resolveStudioShortcut({ key: 'Escape', targetTagName: 'BODY' }, 4, true)).toEqual({
      type: 'close-help',
    });
    expect(resolveStudioShortcut({ key: 'r', targetTagName: 'INPUT' }, 4, false)).toBeNull();
    expect(resolveStudioShortcut({ key: ' ', code: 'Space', targetTagName: 'BUTTON' }, 4, false)).toBeNull();
  });
});
