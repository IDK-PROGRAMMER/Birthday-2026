import { parseColors } from '../lib/parseColors';

export function ColoredParagraph({ text }) {
  return (
    <p className="letter-paragraph">
      {parseColors(text).map((segment, index) => (
        <span key={index} className={`text-${segment.color}`}>
          {segment.text}
        </span>
      ))}
    </p>
  );
}
