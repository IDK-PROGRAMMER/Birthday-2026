# AGENTS.md

Birthday website for Hasini: a waiting screen, a sunflower built from "Happy Birthday" in 118 languages, and a password-protected letter.

`PRD.md` is the source of truth. Read it before every task. If `PRD.md` and this file disagree, stop and ask.

## Commonly used commands

Requires Node 22.12 or newer.

| Command | What it does |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run dev` | Start the local dev server |
| `npm run dev -- --host` | Test on a phone on the same Wi-Fi (see Environment) |
| `npm test` | Run all tests once |
| `npm run lint` | Check code style |
| `npm run build` | Build the site into `dist/` |
| `npm run preview` | Preview the built site |
| `npm run encrypt` | Turn `private/letter.md` into `public/letter.enc.json` |

First-time setup, only if `package.json` does not exist. Do not overwrite `AGENTS.md`, `PRD.md` or `.gitignore`. If Vite says the folder is not empty, choose "Ignore files and continue". Never choose the option that removes files.

```bash
npm create vite@latest . -- --template react
npm install
npm install three @react-three/fiber
npm install -D vitest jsdom @testing-library/react eslint prettier
```

Then make sure `package.json` has these scripts, and that ESLint has a config file:

```json
{
  "dev": "vite",
  "build": "vite build",
  "preview": "vite preview",
  "test": "vitest run",
  "lint": "eslint .",
  "encrypt": "node --env-file=.env.local scripts/encrypt-letter.js"
}
```

## Environment (Cline in WSL)

- The agent is GLM-5.3 through OpenRouter, running in Cline inside WSL.
- Run all commands in the WSL (Linux) terminal, with Linux Node, not Windows Node.
- Keep the project in the Linux home folder (`~/projects/`), not under `/mnt/c/`, where file watching and installs are unreliable or slow.
- Start the dev server only when needed, and open `http://localhost:5173` in the Windows browser.
- Testing on a phone needs WSL mirrored networking (Windows 11 22H2 or newer). Ask the owner before changing Windows, WSL or firewall settings.

## Project structure

```text
.
├── AGENTS.md
├── PRD.md                    # private, not committed
├── .env.local                # private: LETTER_PASSWORD=...
├── private/
│   └── letter.md             # private, not committed
├── public/
│   ├── music.mp3
│   └── letter.enc.json       # encrypted letter, committed
├── scripts/
│   └── encrypt-letter.js
├── src/
│   ├── main.jsx
│   ├── App.jsx               # switches between screens
│   ├── components/           # TapToBegin, Sunflower, Counters, PasswordBox, MuteButton
│   ├── pages/                # HomePage, LetterPage
│   ├── data/
│   │   └── languageData.json
│   ├── lib/                  # decryptLetter.js, parseColors.js, sunflowerShape.js
│   ├── shaders/
│   └── styles/
│       └── theme.css         # all colours live here
├── tests/
└── vite.config.js
```

`.gitignore` must include these before the first commit:

```text
node_modules/
dist/
private/
PRD.md
.env*
```

## Tech stack

| Purpose | Choice |
| --- | --- |
| Build tool | Vite |
| UI | React, JavaScript (`.jsx`) |
| 3D | Three.js with React Three Fiber |
| Styling | Plain CSS with variables |
| Encryption | Web Crypto API (PBKDF2 and AES-GCM) |
| Tests | Vitest and React Testing Library |
| Code quality | ESLint and Prettier |
| Hosting (later) | GitHub repository and GitHub Pages |

### Deployment notes

**Do not deploy until the owner asks.** Keep the code ready for GitHub Pages:

- Static files only, with no server.
- Use hash-based navigation (`#/letter`), so refreshing never gives a 404.
- Load public files through `import.meta.env.BASE_URL`, not paths starting with `/`.
- At deployment, set `base: '/<repo-name>/'` in `vite.config.js`.
- Run `npm run encrypt` locally before committing. The deploy build never needs `letter.md` or the password.

## Coding style

- Use one component per file.
- Name components `PascalCase`, functions and variables `camelCase`, constants `UPPER_SNAKE_CASE`.
- Use names that say what things are: `phraseCount`, not `n`.
- Keep functions short. Keep logic in `lib/` and display in components.
- Comment why something is done, not what each line does.
- Take colours from `theme.css`. Do not write hex codes in components.

Example logic, `src/lib/parseColors.js`:

```js
const MARKERS = [
  { mark: '**', color: 'yellow' },
  { mark: '==', color: 'brown' },
  { mark: '*', color: 'green' },
];

// "**" must come before "*", or yellow text would be read as green.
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
```

Example component, `src/components/ColoredParagraph.jsx`:

```jsx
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
```

Example test, `tests/parseColors.test.js`:

```js
import { expect, test } from 'vitest';
import { parseColors } from '../src/lib/parseColors';

test('shows double asterisks as yellow', () => {
  expect(parseColors('**sunshine**')).toEqual([
    { text: 'sunshine', color: 'yellow' },
  ]);
});
```

## Boundaries

### Always

- Stick to the PRD.
- Work on one step of the PRD build order at a time.
- Run `npm test`, `npm run lint` and `npm run build` before saying a step is done.
- Report honestly: what changed, what failed and what you did not test.

### Ask first

- Adding a dependency not listed above.
- Changing the design, text, colours or folder structure.
- Committing, pushing or deploying.
- Deleting any file.

### Never

- Never commit or push secretly. Show the changed files and wait for approval.
- Never commit secrets: the password, `.env*`, `private/` or `PRD.md`.
- Never write the real password in code, tests, comments or commit messages. A password is correct only if it decrypts the letter. Tests use a dummy password and letter.
- Never delete, skip or weaken a failing test. Fix the code, or explain why the test is wrong and ask.
- Never invent translations. Mark unsure ones for the owner to check.
- Never download or generate the music file. The owner supplies `public/music.mp3`.
- Never add features that are not in the PRD.
