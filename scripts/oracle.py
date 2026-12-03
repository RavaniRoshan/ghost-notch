"""Independent oracle for the Ghost Notch geometry engine (Python standard library only).

Reads src/fixtures/generated.json (analytic arcs and lines) and integrates every segment with composite
Simpson's rule on the parametric speed, finds points at given distances by bisection on the cumulative
length, and cross-checks with a fine chord sum plus Richardson extrapolation. Cubic Bezier test curves are
defined here and integrated the same way. Writes src/fixtures/expected.json, which the TypeScript tests read.

The TypeScript engine uses closed forms for lines/arcs and Gauss-Legendre for cubics, so agreement is
evidence, not a self-comparison.
"""
import json
import math
import os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SIMPSON_N = 20_000  # even
SAMPLE_DISTANCES = [0.0, 30.0, 72.0, 84.0, 100.0, 150.0]


def simpson(f, a, b, n=SIMPSON_N):
    h = (b - a) / n
    s = f(a) + f(b)
    for i in range(1, n):
        s += (4 if i % 2 else 2) * f(a + i * h)
    return s * h / 3


def seg_funcs(seg):
    if seg["kind"] == "line":
        a, b = seg["a"], seg["b"]
        pos = lambda t: (a["x"] + (b["x"] - a["x"]) * t, a["y"] + (b["y"] - a["y"]) * t)
        vel = lambda t: (b["x"] - a["x"], b["y"] - a["y"])
    elif seg["kind"] == "arc":
        c, r, a0, sw = seg["c"], seg["r"], seg["a0"], seg["sweep"]
        pos = lambda t: (c["x"] + r * math.cos(a0 + sw * t), c["y"] + r * math.sin(a0 + sw * t))
        vel = lambda t: (-r * sw * math.sin(a0 + sw * t), r * sw * math.cos(a0 + sw * t))
    else:
        p = [seg["p0"], seg["p1"], seg["p2"], seg["p3"]]

        def pos(t):
            u = 1 - t
            w = (u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t)
            return (sum(w[i] * p[i]["x"] for i in range(4)), sum(w[i] * p[i]["y"] for i in range(4)))

        def vel(t):
            u = 1 - t
            w = (3 * u * u, 6 * u * t, 3 * t * t)
            return (
                sum(w[i] * (p[i + 1]["x"] - p[i]["x"]) for i in range(3)),
                sum(w[i] * (p[i + 1]["y"] - p[i]["y"]) for i in range(3)),
            )
    return pos, vel


def speed(vel):
    return lambda t: math.hypot(*vel(t))


def seg_length(seg, n=SIMPSON_N):
    _, vel = seg_funcs(seg)
    return simpson(speed(vel), 0.0, 1.0, n)


def chord_length(seg, n):
    pos, _ = seg_funcs(seg)
    pts = [pos(i / n) for i in range(n + 1)]
    return math.fsum(math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) for i in range(n))


def chord_richardson(seg):
    # chord sums converge as h^2: (4*L(2n) - L(n)) / 3 removes the leading term
    l1, l2 = chord_length(seg, 20_000), chord_length(seg, 40_000)
    return (4 * l2 - l1) / 3


def point_at(segs, lens, d):
    """Point and unit tangent at distance d, by bisection on Simpson length within the segment."""
    rest = d
    for seg, ln in zip(segs, lens):
        if rest <= ln + 1e-12 or seg is segs[-1]:
            pos, vel = seg_funcs(seg)
            sp = speed(vel)
            lo, hi = 0.0, 1.0
            for _ in range(50):
                mid = (lo + hi) / 2
                if simpson(sp, 0.0, mid, 400) < rest:
                    lo = mid
                else:
                    hi = mid
            t = (lo + hi) / 2
            x, y = pos(t)
            vx, vy = vel(t)
            n = math.hypot(vx, vy)
            return {"x": x, "y": y, "tx": vx / n, "ty": vy / n}
        rest -= ln
    raise ValueError("distance beyond path")


def main():
    with open(os.path.join(ROOT, "src", "fixtures", "generated.json"), encoding="utf8") as fh:
        gen = json.load(fh)
    out = {
        "method": "composite Simpson on parametric speed, n=%d; bisection for distance; chord Richardson cross-check" % SIMPSON_N,
        "fixtures": {},
        "cubics": [],
    }
    for pid, piece in gen["pieces"].items():
        segs = piece["path"]["segs"]
        lens = [seg_length(s) for s in segs]
        for s, a in zip(segs, lens):
            assert abs(a - chord_richardson(s)) < 1e-6, (pid, a)
        total = math.fsum(lens)
        samples = []
        for d in SAMPLE_DISTANCES + [total]:
            if d <= total + 1e-12:
                samples.append(dict(d=d, **point_at(segs, lens, min(d, total))))
        out["fixtures"][pid] = {
            "length": total,
            "segmentLengths": lens,
            "samples": samples,
            "notches": piece["notches"],
            "notchPoints": [dict(d=d, **point_at(segs, lens, d)) for d in piece["notches"]],
        }
    k = 0.5522847498  # quarter-circle Bezier handle factor
    cubics = {
        "straight": [(0, 0), (20, 0), (70, 0), (100, 0)],  # hand oracle: 100 mm exactly (x is monotone)
        "quarterCircleApprox": [(100, 0), (100, 100 * k), (100 * k, 100), (0, 100)],
        "sCurve": [(0, 0), (40, 80), (60, -80), (100, 0)],
    }
    for name, pts in cubics.items():
        seg = {"kind": "cubic"}
        for i, (x, y) in enumerate(pts):
            seg["p%d" % i] = {"x": float(x), "y": float(y)}
        ln = seg_length(seg)
        assert abs(ln - chord_richardson(seg)) < 1e-6, (name, ln)
        half = point_at([seg], [ln], ln / 2)
        out["cubics"].append({"name": name, "seg": seg, "length": ln, "half": dict(d=ln / 2, **half)})
    target = os.path.join(ROOT, "src", "fixtures", "expected.json")
    with open(target, "w", encoding="utf8", newline="\n") as fh:
        json.dump(out, fh, indent=2)
        fh.write("\n")
    for pid, f in out["fixtures"].items():
        print("%s: length %.12f" % (pid, f["length"]))
    for c in out["cubics"]:
        print("cubic %s: length %.12f" % (c["name"], c["length"]))


if __name__ == "__main__":
    main()
