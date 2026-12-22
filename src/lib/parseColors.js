const MARKERS = [
  { mark: '**', color: 'yellow' },
  { mark: '==', color: 'brown' },
  { mark: '*', color: 'green' },
];

// Put double asterisks first so they are not mistaken for single asterisks.
const MARKED_TEXT = /(\*\*[^*]+\*\*|==[^=]+==|\*[^*]+\*)/;

export function parseColors(text) {
  return text.split(MARKED_TEXT).filter(Boolean).map(toSegment);
}

function toSegment(part) {
  const marker = MARKERS.find(
    ({ mark }) => part.startsWith(mark) && part.endsWith(mark),
  );

  if (!marker) {
    return { text: part, color: 'white' };
  }

  const { length } = marker.mark;
  return { text: part.slice(length, -length), color: marker.color };
}
