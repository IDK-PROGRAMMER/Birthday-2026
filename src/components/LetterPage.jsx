import { MuteButton } from './MuteButton';
import { ColoredParagraph } from './ColoredParagraph';

export function LetterPage({ text, music }) {
  return (
    <main className="letter-screen">
      <MuteButton isMuted={music.isMuted} onToggle={music.toggleMuted} />
      <article className="letter-content">
        {text.split(/\n\s*\n/).filter(Boolean).map((paragraph, index) => (
          <ColoredParagraph key={index} text={paragraph} />
        ))}
      </article>
    </main>
  );
}
