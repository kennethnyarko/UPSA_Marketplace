# AI coding guidance

Before changing the website, read `docs/DESIGN_REFERENCE.md` and the relevant UPSA project documents listed there.

- Build UPSA Marketplace as its own product. Use JERTS CART only as a reference for familiar marketplace structure and interaction patterns; do not reproduce its name, copy, exact page composition, assets, or branding.
- Use the supplied Champagne & Wine image as the color reference and the CSS variables in `src/styles/tokens.css` as the palette source. Keep text and controls accessible; never use color alone to communicate state.
- Treat the UPSA project documents as the authority for requirements, access, and user flows. Do not invent marketplace features, metrics, testimonials, prices, or policy claims.
- Use semantic HTML, CSS, native browser JavaScript modules, and Firebase. Do not introduce a front-end framework or extra libraries unless the user asks.
- Work on only the page or environment step the user requested. Preserve the existing project structure and unrelated user changes. Do not connect production Firebase, add real student data, commit, or push unless the user explicitly requests it.
- For development, use synthetic data and the local emulator project `demo-upsa-marketplace`. Do not claim a Firebase action succeeded unless a trusted backend confirms it.
