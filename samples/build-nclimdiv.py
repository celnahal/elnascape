#!/usr/bin/env python3
"""Make samples/nclimdiv.json from NOAA's nClimDiv statewide files.

Reads the statewide temperature and precipitation files (fixed-width text, as described in NOAA's
state-readme.txt) and writes, for each of the 48 contiguous states, the 9 climate regions and the
contiguous United States, its annual mean temperature (the mean of the twelve monthly means, in
degrees Fahrenheit) and its annual precipitation (the sum of the twelve months, in inches), for
every complete year.

    python3 -I samples/build-nclimdiv.py TEMPERATURE_FILE PRECIPITATION_FILE samples/nclimdiv.json

The files are downloads: they are read as data and checked line by line, and nothing in them is run.
Run with -I, so that no module is loaded from the folder the files are in.
"""

import json
import re
import sys

NAMES = {
    1: 'Alabama', 2: 'Arizona', 3: 'Arkansas', 4: 'California', 5: 'Colorado', 6: 'Connecticut',
    7: 'Delaware', 8: 'Florida', 9: 'Georgia', 10: 'Idaho', 11: 'Illinois', 12: 'Indiana',
    13: 'Iowa', 14: 'Kansas', 15: 'Kentucky', 16: 'Louisiana', 17: 'Maine', 18: 'Maryland',
    19: 'Massachusetts', 20: 'Michigan', 21: 'Minnesota', 22: 'Mississippi', 23: 'Missouri',
    24: 'Montana', 25: 'Nebraska', 26: 'Nevada', 27: 'New Hampshire', 28: 'New Jersey',
    29: 'New Mexico', 30: 'New York', 31: 'North Carolina', 32: 'North Dakota', 33: 'Ohio',
    34: 'Oklahoma', 35: 'Oregon', 36: 'Pennsylvania', 37: 'Rhode Island', 38: 'South Carolina',
    39: 'South Dakota', 40: 'Tennessee', 41: 'Texas', 42: 'Utah', 43: 'Vermont', 44: 'Virginia',
    45: 'Washington', 46: 'West Virginia', 47: 'Wisconsin', 48: 'Wyoming',
    101: 'Northeast', 102: 'East North Central', 103: 'Central', 104: 'Southeast',
    105: 'West North Central', 106: 'South', 107: 'Southwest', 108: 'Northwest', 109: 'West',
    110: 'Contiguous United States',
}
LINE = re.compile(r'^(\d{3})0(\d{2})(\d{4})(.{84}) *$')
VALUE = re.compile(r'^ *-?\d{1,4}\.\d{2}$')


def read(path, element, missing):
    """{area code: {year: [12 monthly values]}} for the areas above, complete years only."""
    out = {}
    with open(path, encoding='ascii') as f:
        for n, line in enumerate(f, 1):
            m = LINE.match(line.rstrip('\n'))
            if not m:
                raise SystemExit(f'{path}:{n}: not an nClimDiv record')
            area, el, year = int(m[1]), m[2], int(m[3])
            if el != element:
                raise SystemExit(f'{path}:{n}: element {el}, expected {element}')
            if area not in NAMES:
                continue
            fields = [m[4][i * 7:(i + 1) * 7] for i in range(12)]
            if not all(VALUE.match(v) for v in fields):
                raise SystemExit(f'{path}:{n}: not twelve values')
            values = [float(v) for v in fields]
            if any(v == missing for v in values):
                continue  # a year not yet complete
            out.setdefault(area, {})[year] = values
    return out


def main():
    if len(sys.argv) != 4:
        raise SystemExit(__doc__)
    temp = read(sys.argv[1], '02', -99.90)
    pcpn = read(sys.argv[2], '01', -9.99)
    years = sorted(set.intersection(*(set(y) for d in (temp, pcpn) for y in d.values())))
    first, last = years[0], years[-1]
    if years != list(range(first, last + 1)):
        raise SystemExit('the years are not consecutive')
    if set(temp) != set(NAMES) or set(pcpn) != set(NAMES):
        raise SystemExit('an area is missing')
    areas = []
    for code, name in NAMES.items():
        areas.append({
            'code': f'{code:03d}',
            'name': name,
            'kind': 'state' if code <= 48 else 'region' if code < 110 else 'nation',
            'temperature': [round(sum(temp[code][y]) / 12, 2) for y in years],
            'precipitation': [round(sum(pcpn[code][y]), 2) for y in years],
        })
    data = {
        'source': 'NOAA National Centers for Environmental Information, nClimDiv (Monthly U.S. Climate Divisional Database), statewide files v1.0.0-20261105',
        'first': first,
        'last': last,
        'elements': {
            'temperature': {'unit': '°F', 'what': 'annual mean of the monthly mean temperatures'},
            'precipitation': {'unit': 'in', 'what': 'annual total of the monthly precipitation'},
        },
        'areas': areas,
    }
    with open(sys.argv[3], 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')
    print(f'{len(areas)} areas, {first} to {last}')


if __name__ == '__main__':
    main()
