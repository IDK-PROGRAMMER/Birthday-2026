import { useState } from 'react';

export function TapToBegin({ onBegin, onTap }) {
  const [isFading, setIsFading] = useState(false);

  function handleClick() {
    if (isFading) return;
    onTap?.();
    setIsFading(true);
  }

  function handleTransitionEnd(event) {
    if (event.propertyName === 'opacity' && isFading) {
      onBegin();
    }
  }

  return (
    <main
      className={`tap-screen${isFading ? ' tap-screen-fading' : ''}`}
      onClick={handleClick}
      onTransitionEnd={handleTransitionEnd}
      aria-label="Tap to begin"
    >
      <span className="tap-prompt">Tap to begin... 😇</span>
    </main>
  );
}
