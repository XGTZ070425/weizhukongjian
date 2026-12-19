# Assets and dependencies

## Original project assets

The deep-pit construction site, surrounding buildings, tower crane, site offices, warning gate, drainage pump, sensors, ZigBee nodes, gateway, AI cameras and camera output are original procedural geometry created for this 纬筑空间 PITGUARD demonstration. No external photographs, maps, models, proprietary brand assets or remote fonts are bundled. System fonts are selected from the viewer's installed fonts and are not redistributed.

The brand name 纬筑空间 / PITGUARD, all readings, events and site coordinates in this project are fictional or simulated; no claim is made to trademark availability. Screenshots, the exported CSV and the QA report in `artifacts/` are actual captures and outputs produced by running this project.

The source design document《基于 AIoT 的城市更新深基坑施工安全多参数协同监测与智能预警系统设计》was used as the functional and structural brief. The document itself is not redistributed in this project.

## Open-source packages

Packages retain their own licenses. The exact installed versions are pinned in `package-lock.json`; package license texts are included by npm when dependencies are installed.

- React / React DOM: MIT.
- Three.js: MIT.
- React Three Fiber / Drei: MIT.
- Recharts: MIT.
- Lucide React icons: ISC.
- Tailwind CSS / Vite / TypeScript / tsx and React Vite plugin: MIT (TypeScript: Apache-2.0).
- Playwright: Apache-2.0, development/testing only.

No `node_modules` directory is required at runtime. Install with `npm ci` to obtain dependency sources and their licenses. The compiled static build includes their relevant JavaScript implementations. `public/THIRD-PARTY-NOTICES.txt` collects declared licenses and license / notice files distributed in the clean installation; it is also copied into the static build. Development and optional dependencies are included conservatively in that inventory, even when not bundled at runtime.
