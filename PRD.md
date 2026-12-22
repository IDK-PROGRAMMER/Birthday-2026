# PRD: Birthday website for Hasini

Dec 21, 2026 · @Rohit

## Overview

This is a two-page birthday website for Hasini: a sunflower built from “Happy Birthday” text, then a password-protected letter.

It succeeds when:

- The flower reads clearly as a sunflower from a distance, and as words up close.
- It runs smoothly on a phone and a laptop.
- Only someone with the password can read the letter.

**Visitor flow**

1. The home page opens on a black waiting screen. One tap starts the music and the sunflower animation.
2. The visitor scrolls down to the greeting.
3. They type the password.
4. The side page shows the letter.

The builder is an AI coding agent (glm-5.3:free). There are no team roles or milestones.

**Out of scope:** user accounts, a database, a backend server and an editing panel.

## Visual theme

The look is minimal: a near-black background, lots of empty space, and colour only where it means something.

| Role | Hex (proposed) | Used for |
| --- | --- | --- |
| Black | #050505 | Page background |
| White | #F5F5F0 | Body text, input, interface |
| Sunflower yellow | #FFC21A | Petals, `**text**` in the letter |
| Brown | #B07A45 | Flower centre, `==text==` in the letter |
| Leaf green | #6BAF5B | Stem, leaves, `*text*` in the letter |

- Use one serif font for the greeting and letter, such as Cormorant Garamond.
- Use Noto fonts for the translated phrases, so every script displays.
- Use no cards, heavy borders or decorative icons.
- Add a few faint drifting dots behind the flower, like stars.

## Home page: waiting screen

The site opens on a minimal black screen with only one centred line: **Tap to begin... 😇**

- A tap or click anywhere starts the music and the sunflower animation together.
- The text is white and gently pulses.
- Nothing else shows: no flower, counters, mute button or scrolling.
- The flower and music load behind this screen, so both start without delay.
- The screen fades out after the tap.

## Home page: sunflower animation

The first screen is a full-height 3D sunflower made of about 22,000 copies of “Happy Birthday” in 118 languages. It follows the reference video of a rose built from “I love you”.

| Time (approx.) | What happens | Camera |
| --- | --- | --- |
| 0–2 s | Glowing phrases drift in dark space | Wide, still |
| 2–5 s | Words gather into the stem, leaves and closed bud | Slow orbit |
| 5–9 s | The bud opens into a sunflower | Moves closer |
| 9–14 s | Large, readable phrases pass by | Flies through the leaves and petals |
| 14–20 s | The full flower is revealed | Pulls back and orbits |
| 20 s onward | “Happy Birthday” fades in as large final text, followed by a “scroll down” hint | Gentle, endless rotation |

**Flower shape**

- Head: two or three layers of long, pointed yellow petals.
- Centre: a brown disc with words arranged in a sunflower seed spiral (golden angle, 137.5°).
- Stem and leaves: green words, with two or three broad leaves.

**Behaviour**

- Words follow the curve of each petal and leaf.
- All 118 languages appear, about 186 times each.
- The visitor can scroll at any time, without waiting for the animation.
- On phones, the whole flower head fits the screen width.
- If the device asks for reduced motion, show the finished flower without the fly-through.
- Small counters in a top corner show “sentences” (up to 22,000) and “languages” (up to 118).
- **by your favourite HB** sits in small text directly below the counters.
- There is no progress bar or code panel.

## Music

A soft instrumental version of “Sienna” by The Marías plays quietly in the background.

- It starts on the “Tap to begin” tap, because browsers block sound before a tap.
- It fades in to about 25% volume, loops, and continues onto the side page.
- A small mute button stays visible on both pages.
- You supply the audio as `music.mp3`. The agent does not create or download it.

## Home page: greeting and password

Scrolling below the flower reveals the greeting and a single password box.

- Greeting, exactly as written: **happy birthday hasiniiii!!!!**
- Input placeholder: **Type the password**
- The password is `LETTER_PASSWORD` from `.env.local` and is case-sensitive.
- Pressing Enter or a small arrow button submits it.
- A correct password fades the screen and opens the side page.
- A wrong password gently shakes the box and shows “Not quite, try again”. Attempts are unlimited.
- Turn off phone auto-capitalise and autocorrect on the input, and add a show/hide toggle.

## Side page: the letter

The side page shows the text from your Markdown file, `letter.md`, as a calm, centred letter on black.

| In `letter.md` | Shows as |
| --- | --- |
| Plain text | White |
| `*text*` | Green |
| `**text**` | Yellow |
| `==text==` | Brown |

- These markers change colour only, with no italics or bold.
- Blank lines separate paragraphs, and single line breaks are kept.
- Emoji and non-English text display correctly.
- The column is at most about 65 characters wide, with 18 px or larger text.
- Paragraphs fade in as the reader scrolls.
- Opening the side page’s address directly, without the password, returns to the home page.

## Technical requirements

Build a static site with Vite, React and Three.js, hosted free on Vercel, Netlify or GitHub Pages.

**Drawing 22,000 phrases**

- Draw each of the 118 phrases once onto a shared texture image (an atlas).
- Render all copies with instancing, so the graphics card draws them in very few calls. Do not create 22,000 separate text objects.
- Draw the atlas with the browser’s 2D canvas, after fonts load. This keeps Hindi, Arabic, Khmer and similar scripts correctly joined.
- Animate positions in a shader, not in a JavaScript loop.
- Target at least 30 frames per second on a mid-range phone. Lower the render resolution before lowering the word count.

**Protecting the letter**

A password check written only in JavaScript can be bypassed, because the letter sits in the site’s files. So:

- A build script encrypts `letter.md` using the password (Web Crypto, PBKDF2 and AES-GCM).
- The site ships only the encrypted file. A correct password decrypts it.
- Neither `letter.md` nor the password appears in the built site or a public code repository.

This stops casual snooping. A short password can still be guessed by a determined person.

**Files**

- `languageData.json`: 118 entries of language name and phrase.
- `letter.md`: your letter, kept private.
- `music.mp3`: the instrumental track.

**Translation accuracy:** AI agents can invent or garble phrases. Each entry needs checking against a reliable source.

## Build order and acceptance checks

Give the agent one step at a time, and move on only when its check passes. Small steps suit a free model with limited context.

1. **Set up** the project and theme colours. Check: a black page runs locally.
2. **Create** `languageData.json`. Check: exactly 118 unique languages, spot-checked by you.
3. **Build a still sunflower** from words. Check: recognisable as a sunflower, with readable words up close.
4. **Add the animation and camera path.** Check: it matches the timeline and stays smooth on your phone.
5. **Add the greeting and password.** Check: password works, others fails.
6. **Build the letter page** with colours and encryption. Check: all three colours show, and no letter text is readable in the built files.
7. **Add the music,** “Tap to begin” and the mute button. Check: sound starts after one tap and keeps playing on the letter page.
8. **Publish and test** on Android, iPhone and laptop. Check: the live link works on each.

Add this instruction to every prompt: “Follow the PRD. Do not add features. Do not invent translations; flag any you are unsure of.”
