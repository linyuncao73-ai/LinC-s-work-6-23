"""给每条线挑起点、终点和切段次序，让 NB 的连续号段尽量落在原来的分区里。
用法: build-lines.py <订单坐标文件，可选>   每行: 11|lat*1e4-440000,lng*1e4+770000;...
没有真实坐标的线用分区内的随机点代替。输出 src/data/lines.json"""
import json, math, os, random, sys
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
Z = json.load(open(f'{HERE}/src/data/zones.json'))['templates']
SHARE = json.load(open(f'{HERE}/scripts/shares.json'))
KX, KY, DEP = 78.1, 111.2, (45.3845 * 111.2, -75.60588 * 78.1)
random.seed(7)
def inside(x, y, r):
    c, j = False, len(r) - 1
    for i in range(len(r)):
        (xi, yi), (xj, yj) = r[i], r[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi: c = not c
        j = i
    return c
real = {}
if len(sys.argv) > 1:
    for l in open(sys.argv[1]):
        z, s = l.strip().split('|')
        real['330' + z] = [(44 + int(a) / 1e4, -77 + int(b) / 1e4) for a, b in (p.split(',') for p in s.split(';'))]
def points(name):
    subs, out = Z[name], []
    if name[:5] in real:
        for la, ln in real[name[:5]]:
            h = next((i for i, t in enumerate(subs) if any(inside(ln, la, r) for r in t['rings'])), None)
            if h is not None: out.append((la, ln, h))
        return out
    for i, t in enumerate(subs):
        rs = [r for r in t['rings'] if len(r) > 8] or t['rings']
        xs = [p[0] for r in rs for p in r]; ys = [p[1] for r in rs for p in r]
        need = round(SHARE[name][i] * 900)
        while need:
            x, y = random.uniform(min(xs), max(xs)), random.uniform(min(ys), max(ys))
            if any(inside(x, y, r) for r in rs): out.append((y, x, i)); need -= 1
    return out
def score(P, k, deg, even):
    u = (math.sin(math.radians(deg)), math.cos(math.radians(deg)))
    s = sorted((p[0] * KY * u[0] + p[1] * KX * u[1], p[2]) for p in P)
    by = [[a for a, b in s if b == i] for i in range(k)]
    order = sorted(range(k), key=lambda i: sum(by[i]) / max(1, len(by[i])))
    pos = ok = 0
    for j, i in enumerate(order):
        n = len(P) // k + (j < len(P) % k) if even else len(by[i])
        ok += sum(b == i for _, b in s[pos:pos + n]); pos += n
    return ok / len(P), order
out = {}
for name in sorted(Z):
    P, k = points(name), len(Z[name])
    best = {e: max(((score(P, k, d, e)[0], -d) for d in range(0, 180, 3))) for e in (False, True)}
    even = best[True][0] >= best[False][0] - 0.02
    m, deg = best[even]; order = score(P, k, -deg, even)[1]
    u = (math.sin(math.radians(-deg)), math.cos(math.radians(-deg)))
    q = sorted(P, key=lambda p: p[0] * KY * u[0] + p[1] * KX * u[1]); w = max(3, len(q) // 25)
    mean = lambda g: [round(sum(p[i] for p in g) / len(g), 5) for i in (0, 1)]
    a, b = mean(q[:w]), mean(q[-w:])
    far = lambda p: math.hypot(p[0] * KY - DEP[0], p[1] * KX - DEP[1])
    if far(a) > far(b): a, b, order = b, a, order[::-1]
    out[name] = dict(share=SHARE[name], order=[i + 1 for i in order], even=even, start=a, end=b, match=round(m, 2))
json.dump(out, open(f'{HERE}/src/data/lines.json', 'w'), separators=(',', ':'))
print({n: (v['match'], 'even' if v['even'] else 'share') for n, v in out.items()})
