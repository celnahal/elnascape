# Samples

Data for the demo and the checks. Everything here is in the public domain or invented. Nothing here
is in the package: `npm pack` holds only `dist/`, the README and the changelog (`checks/pack.js`).

## `nclimdiv.json`

Each year's mean temperature (°F, the mean of the twelve monthly means) and total precipitation
(inches, the sum of the twelve months), 1895 to 2025, for the 48 contiguous states, NOAA's nine
climate regions and the contiguous United States: 58 areas, 131 years.

- **Source:** NOAA National Centers for Environmental Information, the Monthly U.S. Climate Divisional
  Database (nClimDiv), its statewide files `climdiv-tmpcst-v1.0.0-20261105` and
  `climdiv-pcpnst-v1.0.0-20261105` (downloaded 2026-12-07), described by NOAA's `state-readme.txt`.
  Only complete years are kept: 2026 was not yet over.
- **Licence:** a work of the United States government, with no copyright in the United States
  (17 U.S.C. 105). NOAA asks for a citation:

  > Vose, Russell S.; Applequist, Scott; Squires, Mike; Durre, Imke; Menne, Matthew J.; Williams,
  > Claude N., Jr.; Fenimore, Chris; Gleason, Karin; Arndt, Derek (2014): NOAA Monthly U.S. Climate
  > Divisional Database (NClimDiv). Statewide temperature and precipitation, annual. NOAA National
  > Climatic Data Center. doi:10.7289/V5M32STR. Accessed 2026-12-07.

  No endorsement by NOAA is implied. NOAA revises the latest two years' values monthly, so a newer
  download may differ from these in 2024 and 2025.
- **Made by** `build-nclimdiv.py` from the two files:

  ```bash
  python3 -I samples/build-nclimdiv.py TEMPERATURE_FILE PRECIPITATION_FILE samples/nclimdiv.json
  ```

## Invented

`demo/categories.ts`, `checks/at-once.js` and `checks/frames.js` make their own series from a seed,
and the tests theirs from formulas. None of them is anyone's data.
