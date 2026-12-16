# Notes for contributors and agents

- Smart (Word) is the default page at `/`; Images is `/images`.
- Keep UI copy short: one- or two-word labels and buttons (Build, Generate, Download, Add more). No intro paragraphs; put rare settings under **More**.
- Keep names simple: plain words over brand prefixes (`smart.js`, `images.js`, `common.js`), short form field labels, short error messages.
- Colors live in CSS variables in `static/app.css`; dark mode only overrides variables under `:root[data-theme="dark"]`.
- Run `python -m unittest` before committing.
