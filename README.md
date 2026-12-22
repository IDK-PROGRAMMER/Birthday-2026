# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

## Replacing the letter

1. Edit `private/letter.md` with the new letter. Blank lines separate paragraphs. You can mark text with `*text*` for green, `**text**` for yellow, and `==text==` for brown.
2. Keep the existing `LETTER_PASSWORD` in your local `.env.local` if you want recipients to keep using the same password. Do not put the password in this README or commit `.env.local`.
3. From the project root, run:

   ```sh
   npm run encrypt
   ```

   This encrypts `private/letter.md` and replaces `public/letter.enc.json`. If the command reports that the password is missing, check that `.env.local` contains a `LETTER_PASSWORD=...` entry; do not share its value.
4. Confirm the command completed and `public/letter.enc.json` was updated. The encrypted file is what the website uses; changing `private/letter.md` alone does not update the letter visitors can open.

Keep `private/letter.md` and `.env.local` private. Only the encrypted `public/letter.enc.json` belongs in the website build.
