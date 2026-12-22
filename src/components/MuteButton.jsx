export function MuteButton({ isMuted, onToggle }) {
  return (
    <button
      className="mute-button"
      type="button"
      aria-label={isMuted ? 'Unmute music' : 'Mute music'}
      aria-pressed={isMuted}
      onClick={onToggle}
    >
      {isMuted ? 'Unmute' : 'Mute'}
    </button>
  );
}
