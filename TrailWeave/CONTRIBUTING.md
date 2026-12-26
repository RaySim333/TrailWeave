# Contributing to TrailWeave

Thanks for considering a contribution! Contributions are licensed under the project's
MIT License.

## Getting Started

1. Fork the repository and clone your fork.
2. Install prerequisites:
   - Node.js 22 LTS and npm (for frontend tests and packaging).
   - Rust stable (via rustup) and the [Tauri system prerequisites](docs/BUILDING.md) for desktop work.
3. Install dependencies and run tests:

   ```bash
   npm ci
   npx playwright install chromium
   npm test
   ```

## Project Guidelines

- Keep the frontend build-free (HTML, CSS, and ES modules). Edit source files in the
  repository root, not the generated `dist/` directory.
- Preserve local-first behavior: never upload user GPX/FIT files or hand-drawn routes to
  a remote service.
- Do not commit personal GPS tracks, `localStorage` exports, API keys, signing
  certificates, or local `.env` files. Test fixtures must be synthetic.
- Keep third-party code license-compatible and retain its license notices. Do not vendor
  code whose license restricts redistribution.
- Update both Chinese and English UI strings in `js/i18n.js` when adding user-facing text.

## Pull Requests

- Keep changes focused and explain the problem and approach.
- Add or update tests for behavior changes, especially parsers, GPX export, and editing.
- Ensure `npm test` passes and, for Rust or packaging changes, run `cargo check` (from
  `src-tauri/`) or `npm run tauri build` on a supported target.
- By submitting a pull request, you agree that your contributions are licensed under MIT.
