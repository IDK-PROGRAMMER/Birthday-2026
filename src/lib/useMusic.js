import { useCallback, useEffect, useRef, useState } from 'react';

const TARGET_VOLUME = 0.25;
const FADE_DURATION_MS = 1600;
const FADE_INTERVAL_MS = 50;

export function useMusic() {
  const audioRef = useRef(null);
  const fadeIntervalRef = useRef(null);
  const [isMuted, setIsMuted] = useState(false);

  const start = useCallback(() => {
    if (audioRef.current) return;

    try {
      const audio = new Audio(`${import.meta.env.BASE_URL}music.mp3`);
      audio.loop = true;
      audio.volume = 0;
      audio.muted = isMuted;
      audioRef.current = audio;
      audio.play()?.catch(() => {});

      const startedAt = Date.now();
      fadeIntervalRef.current = window.setInterval(() => {
        const progress = Math.min((Date.now() - startedAt) / FADE_DURATION_MS, 1);
        audio.volume = TARGET_VOLUME * progress;
        if (progress === 1) {
          window.clearInterval(fadeIntervalRef.current);
          fadeIntervalRef.current = null;
        }
      }, FADE_INTERVAL_MS);
    } catch {
      // Audio support and playback are optional; the site should remain usable.
    }
  }, [isMuted]);

  const toggleMuted = useCallback(() => {
    setIsMuted((muted) => !muted);
  }, []);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = isMuted;
    }
  }, [isMuted]);

  useEffect(
    () => () => {
      if (fadeIntervalRef.current !== null) {
        window.clearInterval(fadeIntervalRef.current);
      }
    },
    [],
  );

  return { isMuted, start, toggleMuted };
}
