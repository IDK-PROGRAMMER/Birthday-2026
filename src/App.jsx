import { useEffect, useState } from 'react';
import { TapToBegin } from './components/TapToBegin';
import { MuteButton } from './components/MuteButton';
import { DevAtlasPage } from './components/DevAtlasPage';
import { Sunflower } from './components/Sunflower';
import { useMusic } from './lib/useMusic';
import './App.css';

function getInitialScreen() {
  return window.location.hash === '#/letter' ? 'letter' : 'waiting';
}

function App() {
  const [screen, setScreen] = useState(getInitialScreen);
  const music = useMusic();

  useEffect(() => {
    if (screen === 'letter') {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
  }, [screen]);

  useEffect(() => {
    function handleHashChange() {
      if (window.location.hash === '#/letter') {
        setScreen('letter');
      }
    }

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  if (import.meta.env.DEV && window.location.hash === '#/dev-atlas') {
    return <DevAtlasPage />;
  }

  if (screen === 'waiting' || screen === 'letter') {
    return <TapToBegin onTap={music.start} onBegin={() => setScreen('home')} />;
  }

  if (screen === 'letter') {
    return null;
  }

  return (
    <main className="home-screen" aria-label="Home">
      <Sunflower />
      <MuteButton isMuted={music.isMuted} onToggle={music.toggleMuted} />
    </main>
  );
}

export default App;
