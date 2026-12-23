#!/usr/bin/env python3
"""Recalculates the numbers of the page a second time and writes tests/fixtures.json.

Nothing is read from the page's scripts: the published formulas are written out here on their own,
and sums are made by brute force instead of with the closed form the page uses. The unit tests
compare the page's own functions with the stored results. Not part of CI. Standard library only.

Run from anywhere:  python3 sites/human-body/tests/verify-models.py [--write]
"""
import json
import math
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent


def nadler(sex, metres, kg):
    """Nadler, Hidalgo and Bloch 1962, litres."""
    a, b, c = {"male": (0.3669, 0.03219, 0.6041), "female": (0.3561, 0.03308, 0.1833)}[sex]
    return a * metres * metres * metres + b * kg + c


def beats(rows, age):
    """Counts from birth to an age by going through life one hour at a time."""
    hours = round(age * 365.25 * 24)
    low = high = 0
    for hour in range(hours):
        years = (hour + 0.5) / (365.25 * 24)
        row = [r for r in rows if r[0] <= years][-1]
        low += row[1] * 60
        high += row[2] * 60
    return [low, high]


# Usual resting values per minute by age: MedlinePlus (pulse) and the table of breathing by age.
PULSE = [(0, 70, 190), (1 / 12, 80, 160), (1, 80, 130), (3, 80, 120), (5, 75, 115), (7, 70, 110), (10, 60, 100)]
BREATHS = [(0, 30, 60), (1, 24, 40), (2, 22, 34), (6, 18, 30), (13, 12, 18)]


def nerve(height, slow, fast, cord):
    """Shortest and longest time (s) from fingertip to brain to forearm, leg by leg."""
    arm, neck, forearm = 0.49 * height, 0.14 * height, 0.36 * height
    quick = 0.001 + arm / fast + neck / cord[1] + 0.100 + neck / 80 + forearm / 80 + 0.020
    long = 0.005 + arm / slow + neck / cord[0] + 0.180 + neck / 50 + forearm / 50 + 0.050
    return [quick, long]


def reflex(height):
    leg = 0.4 * height
    return [0.001 + leg / 120 + 0.0005 + leg / 80 + 0.020, 0.003 + leg / 70 + 0.001 + leg / 50 + 0.050]


# Regression lines for resting rates, Boudoulas et al., Chest 1981;80:613-7 (ms).
BOUDOULAS = {
    str(hr): {"qt": [521 - 2.0 * hr, 511 - 1.8 * hr], "qs2": [541 - 2.2 * hr, 540 - 2.0 * hr]} for hr in (50, 60, 70, 80, 90)
}

result = {
    "nadler": [[sex, h, w, nadler(sex, h / 100, w)] for sex in ("male", "female") for h, w in ((150, 45), (160, 58), (170, 70), (185, 90), (200, 120))],
    "skin": [[h, w, math.sqrt(h * w / 3600)] for h, w in ((100, 16), (160, 58), (185, 90))],
    "output": [[rate, stroke, rate * stroke / 1000, 5 / (rate * stroke / 1000) * 60] for rate, stroke in ((40, 40), (70, 70), (120, 90), (200, 150))],
    "beats": [[age, beats(PULSE, age)] for age in (0.5, 4, 12, 40)],
    "breaths": [[age, beats(BREATHS, age)] for age in (0.5, 4, 12, 40)],
    "nerve": [[h, fibre, nerve(h / 100, s, f, c)] for h in (120, 170, 200) for fibre, s, f, c in (("touch", 35, 75, (50, 80)), ("sharp", 10, 30, (10, 30)), ("slow", 0.5, 2, (10, 30)))],
    "reflex": [[h, reflex(h / 100)] for h in (120, 170, 200)],
    # Where the line of sight to the dot makes the angle with the line to the cross: walked out in small steps.
    "blind": [[gap, angle, next(d / 1000 for d in range(1, 200000) if math.degrees(math.atan2(gap, d / 1000)) <= angle)] for gap, angle in ((5, 15.5), (8, 12), (8, 18))],
    "boudoulas": BOUDOULAS,
}

text = json.dumps(result, indent=1) + "\n"
target = HERE / "fixtures.json"
if "--write" in sys.argv:
    target.write_text(text)
    print("written")
else:
    print("same as the stored file" if target.read_text() == text else "DIFFERENT from the stored file")
