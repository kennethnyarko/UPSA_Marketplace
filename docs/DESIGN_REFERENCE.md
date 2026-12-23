# UPSA Marketplace design reference

This brief helps AI coding tools keep the product identity and design direction consistent. Read it before creating or changing a page.

## Source of truth

1. **UPSA requirements and user journeys** define product behavior, access, language, and claims.
2. **Champagne & Wine reference image** defines the color mood: `docs/design-references/champagne-wine-color-reference.jpg`. The central CSS tokens are in `src/styles/tokens.css`.
3. **JERTS CART** (`https://jertscart.com/`) is a design inspiration for clear marketplace navigation and browsing patterns. It is not the product specification or a source for copied assets or wording.

## Visual direction

- Use deep wine or burgundy for primary navigation and important actions.
- Use warm ivory and cream for page and card surfaces.
- Use soft rose for gentle highlights and section contrast.
- Use champagne gold sparingly for small accents and emphasis.
- Keep typography readable, spacing generous, and layouts responsive. The style should feel polished and welcoming while staying suitable for a university marketplace.
- Use the existing variables in `src/styles/tokens.css`; do not scatter unrelated hard-coded palette values through page styles. Check contrast and do not communicate status through color alone.

## JERTS CART inspiration

Use broad, familiar marketplace patterns where they fit UPSA: a clear header, a prominent introduction, obvious browse or account actions, category entry points, concise trust or process information, and a useful mobile navigation pattern. Choose an original UPSA layout and content. Do not copy JERTS CART's name, logo, text, photography, exact arrangement, social links, metrics, testimonials, promotions, or product catalogue.

## UPSA product requirements

Use the approved project materials as the authority, especially:

- `docs/ONBOARDING.md` for student signup, UPSA email verification, read-only browsing, student-ID review, and approved account access.
- `docs/PAGE_MAP.md` for the intended pages and their audiences.
- `docs/ARCHITECTURE.md` for trust boundaries and Firebase responsibilities.
- `docs/DATA_MODEL.md` for planned marketplace records.
- `docs/ACCESSIBILITY.md` and `docs/SECURITY.md` for accessibility and security expectations.

The approved listing types include Sell, Wanted, and Free. Do not make public landing copy promise access before the required account state. Use synthetic information in development. Real student ID data is pending required approval.

## Working with AI

For each coding step, ask the AI to read `AGENTS.md`, this brief, and the relevant UPSA documents; request one page or feature at a time; and review the file list and behavior before continuing. If a requirement is unclear or conflicts with the reference, follow the UPSA project documents and ask the user instead of copying the reference site.
