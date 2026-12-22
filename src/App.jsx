import { useEffect, useState } from 'react';
import { TapToBegin } from './components/TapToBegin';
import { MuteButton } from './components/MuteButton';
import { Counters } from './components/Counters';
import { DevAtlasPage } from './components/DevAtlasPage';
import { Sunflower } from './components/Sunflower';
import { PasswordBox } from './components/PasswordBox';
import { LetterPage } from './components/LetterPage';
import { useMusic } from './lib/useMusic';
import './App.css';

function App() {
  const [screen, setScreen] = useState('waiting');
  const [letterText, setLetterText] = useState('');
  const music = useMusic();

  useEffect(() => {
    if (!letterText && window.location.hash === '#/letter') {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }

    function handleHashChange() {
      if (window.location.hash === '#/letter' && !letterText) {
        setScreen('waiting');
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
      }
    }

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [letterText]);

  useEffect(() => {
    if (screen !== 'fading-to-letter') return undefined;
    const timeout = window.setTimeout(() => setScreen('letter'), 500);
    return () => window.clearTimeout(timeout);
  }, [screen]);

  if (import.meta.env.DEV && window.location.hash === '#/dev-atlas') {
    return <DevAtlasPage />;
  }

  if (screen === 'waiting') {
    return <TapToBegin onTap={music.start} onBegin={() => setScreen('home')} />;
  }

  if (screen === 'letter') {
    return <LetterPage text={letterText} music={music} onBack={() => setScreen('home')} />;
  }

  return (
    <main className={`home-screen ${screen === 'fading-to-letter' ? 'home-screen-fading' : ''}`} aria-label="Home">
      <section className="flower-page-section" aria-label="Sunflower">
        <Sunflower />
      </section>
      <section id="greeting" className="greeting-section">
        <h1>happy birthday hasiniiii!!!!</h1>
        <PasswordBox onSuccess={(text) => {
          setLetterText(text);
          setScreen('fading-to-letter');
        }} />
      </section>
      <MuteButton isMuted={music.isMuted} onToggle={music.toggleMuted} />
      <Counters />
    </main>
  );
}

export default App;
