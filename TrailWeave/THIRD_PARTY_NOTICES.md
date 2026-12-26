# Third-Party Notices

TrailWeave's original source code is released under the MIT License (see `LICENSE`).
The project also uses or interoperates with third-party software and online services
listed below, each under its own license or terms.

## Bundled in the source repository

### Leaflet 1.9.4 (`vendor/leaflet/`)

Copyright (c) 2010–2023 Vladimir Agafonkin, (c) 2010–2011 CloudMade.

Licensed under the BSD 2-Clause License. The full license text is retained in
`vendor/leaflet/LICENSE`.

## Development and build dependencies (not committed to source control)

Installed via npm (`npm ci`) or Cargo when building or testing:

- **@tauri-apps/cli** — MIT OR Apache-2.0
- **Playwright** — Apache-2.0
- **Tauri 2** — MIT OR Apache-2.0
- **rfd** — MIT
- **serde** — MIT OR Apache-2.0

Transitive Rust and npm dependencies are listed with resolved versions and hashes in
`src-tauri/Cargo.lock` and `package-lock.json`.

## Map tile services (loaded over the network, not redistributed)

TrailWeave does not bundle map tiles. When online, the client requests tiles directly from:

- **Esri World Imagery and reference overlays** — imagery and map content are provided
  by Esri and its data providers under Esri's service terms, not under MIT.
  Attribution is displayed in the map UI.
- **OpenStreetMap standard tiles** — © OpenStreetMap contributors, map data available
  under the Open Database License (ODbL). Attribution is displayed in the map UI.

## FIT protocol interoperability

FIT track and course-point decoding in `js/fit.js` is an independent implementation
written for TrailWeave and licensed under MIT. Garmin's FIT SDK source code is **not**
bundled or redistributed in this repository. Garmin and FIT are trademarks of their
respective owners.
