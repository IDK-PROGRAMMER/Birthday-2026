import { useEffect, useState } from 'react';
import { getCounterValues } from '../lib/counterValues';
import { sunflowerProgress } from '../lib/sunflowerProgress';

export function Counters() {
  const [counts, setCounts] = useState(() => getCounterValues(sunflowerProgress.current));

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCounts(getCounterValues(sunflowerProgress.current));
    }, 50);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <section className="home-counters" aria-label="Flower animation counts">
      <div><strong>{counts.sentences.toLocaleString('en-US')}</strong> sentences</div>
      <div><strong>{counts.languages}</strong> languages</div>
      <div className="home-credit">by your favourite HB</div>
    </section>
  );
}
