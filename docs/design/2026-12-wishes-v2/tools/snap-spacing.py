"""Snap padding, margin and gap values in px to the ELT Suite spacing scale (src/visual-system.css).
mm and pt values (printed sheets) are left alone. Controls keep 10 or 14 px side padding (src/controls.css).
Usage: python3 tools/snap-spacing.py [--write] files..."""
import re, sys
SCALE = [0, 1, 2, 4, 8, 12, 16, 24, 32, 48, 64]
def snap(n):
    a = abs(n)
    if a in SCALE: return n
    if a > 64: return n  # large offsets are layout, not spacing
    best = min(SCALE, key=lambda s: (abs(s - a), -s))  # ties go up: calm and generous
    return best if n >= 0 else -best
PROP = re.compile(r'((?:padding|margin)(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?|(?:row-|column-)?gap)(\s*:\s*)([^;"\'}`]+)')
NUM = re.compile(r'(-?\d+(?:\.\d+)?)px')
def fix_value(prop, val):
    parts = val.strip().split()
    # Control side padding: "0 10px", "0 14px", "0 15px" -> 14, "0 11px" -> 10
    if prop == 'padding' and len(parts) == 2 and parts[0] in ('0', '0px'):
        m = NUM.fullmatch(parts[1])
        if m:
            n = float(m.group(1))
            if n in (10, 14): return val
            if n == 15: return val.replace(parts[1], '14px')
            if n == 11: return val.replace(parts[1], '10px')
    def r(m):
        n = float(m.group(1)); s = snap(n)
        return (str(int(s)) if s == int(s) else str(s)) + 'px'
    return NUM.sub(r, val)
def process(text):
    count = 0
    def r(m):
        nonlocal count
        new = fix_value(m.group(1), m.group(3))
        if new != m.group(3): count += 1
        return m.group(1) + m.group(2) + new
    return PROP.sub(r, text), count
write = '--write' in sys.argv
for f in [a for a in sys.argv[1:] if not a.startswith('--')]:
    t = open(f).read()
    out, n = process(t)
    print(f'{n:4d} {f}')
    if write and n: open(f, 'w').write(out)
