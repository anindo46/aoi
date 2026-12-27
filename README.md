# StudyMap Studio

Journal-ready study area maps of Bangladesh (1, 2 or 3 panels).
**Created by Anindo Paul Sourav** (anindo.glm@gmail.com)

## Features
- Search 64 districts, upazilas and city thanas, 5,160 unions (English; Bangla where available)
- Merge several areas into one study area
- Villages: marker, hand-drawn boundary or approximate circle; optional OpenStreetMap search (needs internet)
- Upload shapefile ZIP, GeoJSON or KML; sampling points
- Ready-made designs for 1, 2 and 3 panels; PNG, JPG, TIFF, PDF, SVG, GeoJSON

## Open it
- On a computer: unzip and open `index.html` in Chrome, Edge or Firefox.
- GitHub Pages: create a public repository, upload everything in this folder, then Settings > Pages > Deploy from a branch > main.

## Data and credits (cite these in your paper)
- Upazila boundaries: BBS / OCHA COD-AB Bangladesh, CC BY 3.0 IGO (via github.com/imran110219/geo-vault)
- Union boundaries: geoBoundaries ADM4, CC BY 4.0 (via the same repository)
- City thanas: npm package `bangladesh-geojson`, ODbL
- Union Bangla names: npm package `bangladesh-location-data`, MIT
- District, national and world boundaries: supplied by the site owner. Confirm their source and licence before publishing.
- Fonts: Liberation (SIL OFL 1.1)

## Accuracy
Mercator on WGS 84. Scale bars are exact at each panel's centre latitude. Boundaries are simplified
(roughly 30-60 m for upazilas and unions), so areas are approximate. A few unions do not line up exactly with
upazila edges because the two layers come from different sources. Check official boundaries before publishing.
Drawn village boundaries and circles are approximations and should be described as such.
Map text must be Latin letters.
