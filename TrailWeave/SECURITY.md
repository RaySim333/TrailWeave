# Security Policy

## Supported Versions

The latest release on the default branch receives security updates.

| Version | Supported |
| --- | --- |
| 1.0.x | Yes |

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for suspected vulnerabilities.

Use GitHub's private vulnerability reporting on this repository:
**Security → Advisories → Report a vulnerability**.

Include:

- Affected version or commit and operating system.
- Steps to reproduce or a minimal proof of concept.
- Impact assessment (for example, local file write, script injection, or data exposure).

Maintainers will acknowledge reports as soon as practical and coordinate a fix before
public disclosure. Please avoid testing against accounts, devices, or files that do not
belong to you.

## Privacy and Data Handling Notes

- GPX and FIT files selected by the user are parsed locally in the browser/WebView.
  Imported reference tracks are kept in memory for the current session only.
- Hand-drawn routes, layer names/colors, camera position, and language choice are stored
  in `localStorage` on the local device.
- Online basemap tiles are fetched from Esri and OpenStreetMap servers. Those requests
  reveal network metadata (such as IP address) and the tile coordinates of areas you view.
  Drawing and local file import work without loading tiles if you block tile hosts.
- If you share exported GPX files or screenshots, review track start/end locations and
  timestamps first, since they can reveal home addresses or daily routines.
