// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { useMusic } from '../src/lib/useMusic';

function MusicHarness() {
  const { isMuted, start, toggleMuted } = useMusic();

  return (
    <>
      <button onClick={start}>Start</button>
      <button onClick={toggleMuted}>{isMuted ? 'Unmute' : 'Mute'}</button>
    </>
  );
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('loops the music and fades volume to 25 percent', async () => {
  vi.useFakeTimers();
  const audio = { loop: false, muted: false, volume: 1, play: vi.fn(() => Promise.resolve()) };
  vi.stubGlobal('Audio', class MockAudio {
    constructor() {
      return audio;
    }
  });

  render(<MusicHarness />);
  fireEvent.click(screen.getByText('Start'));

  expect(audio.loop).toBe(true);
  expect(audio.volume).toBe(0);
  await vi.advanceTimersByTimeAsync(800);
  expect(audio.volume).toBeCloseTo(0.125);
  await vi.advanceTimersByTimeAsync(800);
  expect(audio.volume).toBeCloseTo(0.25);
});

test('mute toggles the audio muted property', () => {
  const audio = { loop: false, muted: false, volume: 1, play: vi.fn(() => Promise.resolve()) };
  vi.stubGlobal('Audio', class MockAudio {
    constructor() {
      return audio;
    }
  });

  render(<MusicHarness />);
  fireEvent.click(screen.getByText('Start'));
  fireEvent.click(screen.getByRole('button', { name: 'Mute' }));
  expect(audio.muted).toBe(true);

  fireEvent.click(screen.getByRole('button', { name: 'Unmute' }));
  expect(audio.muted).toBe(false);
});
