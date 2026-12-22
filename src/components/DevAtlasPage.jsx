import { useEffect, useState } from 'react';
import { createPhraseAtlas } from '../lib/phraseAtlas';

export function DevAtlasPage() {
  const [atlas, setAtlas] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    createPhraseAtlas().then((result) => {
      if (active) setAtlas(result);
    }).catch((reason) => {
      if (active) setError(reason.message);
    });
    return () => { active = false; };
  }, []);

  if (error) return <main>{error}</main>;
  if (!atlas) return <main>Loading phrase atlas…</main>;

  return (
    <main style={{ padding: 24, color: 'var(--color-white)' }}>
      <h1>Phrase atlas ({atlas.phrases.length} phrases)</h1>
      <img
        src={atlas.canvas.toDataURL()}
        alt="All 118 birthday phrases arranged in the phrase atlas"
        style={{ display: 'block', width: '100%', height: 'auto' }}
      />
    </main>
  );
}
