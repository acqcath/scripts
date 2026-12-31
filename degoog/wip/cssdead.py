# Task 142: custom.css grew as append-only patches, a later `!important` rule overriding an
# earlier declaration of the SAME selector, so the earlier one could never apply. This finds those dead declarations:
# same property, same selector text (nesting chain included), same @media/@supports context, and a later declaration
# that wins (its !important >= the earlier one's). Same selector + same context = same elements and same specificity,
# so removing the earlier declaration can't change any computed style. Kept out on purpose (they can still apply):
#   - two values in ONE block (a deliberate fallback: `height: 100vh; height: 100dvh`) unless the values are identical
#   - a later value a browser may drop as unknown (dvh/svh/lvh, color-mix(), light-dark(), -webkit-/-moz- values),
#     since the earlier declaration is then the fallback
#   - an earlier !important under a later plain declaration (the earlier one wins)
# build.py runs it and fails on any dead declaration (fold a change into the rule it changes instead of appending an
# override); `python3 cssdead.py --fix` deletes them (and rules left empty).
import re, sys

MODERN = re.compile(r'\d(?:d|s|l)v[hwib]\b|color-mix\(|light-dark\(|(?<![\w-])-(?:webkit|moz)-', re.I)

def topsplit(sel):
    out, d, cur = [], 0, ''
    for ch in sel:
        if ch in '([': d += 1
        elif ch in ')]': d -= 1
        if ch == ',' and d == 0: out.append(cur); cur = ''
        else: cur += ch
    return out + [cur]

def parse(css):
    """-> list of decls {ctx, prop, val, imp, start, end, block}, list of blocks {start, open, close}"""
    decls, blocks, stack = [], [], []  # stack of (header, block index)
    i, n, seg = 0, len(css), 0          # seg = start of the current segment (after the last ; { })
    depth_par = 0
    def flush_decl(end):
        text = css[seg:end]
        clean = re.sub(r'/\*.*?\*/', '', text, flags=re.S).strip()
        if not clean or ':' not in clean or not stack: return
        prop, val = clean.split(':', 1)
        prop = prop.strip().lower()
        if not re.fullmatch(r'-?[a-z][a-z0-9-]*|--[\w-]+', prop): return
        val = val.strip().rstrip(';').strip()
        imp = bool(re.search(r'!\s*important\s*$', val, re.I))
        val = re.sub(r'\s*!\s*important\s*$', '', val, flags=re.I)
        # the declaration's own span: from its first non-space, non-comment char to the ';' (or the block end)
        lead = re.match(r'(?:\s|/\*.*?\*/)*', text, re.S).end()
        decls.append(dict(ctx=tuple(h for h, _ in stack), prop=prop, val=re.sub(r'\s+', ' ', val), imp=imp,
                          start=seg + lead, end=end, block=stack[-1][1]))
    while i < n:
        c = css[i]
        if css.startswith('/*', i):
            j = css.find('*/', i + 2); i = n if j < 0 else j + 2; continue
        if c in '"\'':
            j = i + 1
            while j < n and css[j] != c:
                j += 2 if css[j] == '\\' else 1
            i = j + 1; continue
        if c == '(':
            depth_par += 1
        elif c == ')':
            depth_par -= 1
        elif depth_par == 0 and c == '{':
            head = re.sub(r'/\*.*?\*/', '', css[seg:i], flags=re.S)
            head = re.sub(r'\s+', ' ', head).strip()
            head = ','.join(sorted(p.strip() for p in topsplit(head))) if not head.startswith('@') else head
            blocks.append(dict(start=seg, open=i, close=None, head=head))
            stack.append((head, len(blocks) - 1))
            seg = i + 1
        elif depth_par == 0 and c == ';':
            flush_decl(i + 1); seg = i + 1
        elif depth_par == 0 and c == '}':
            flush_decl(i)
            if stack:
                _, b = stack.pop(); blocks[b]['close'] = i
            seg = i + 1
        i += 1
    return decls, blocks

def overridden(css):
    decls, _ = parse(css)
    last = {}  # (ctx, prop) -> list of later decl indexes, walked from the end
    out = []
    for k in range(len(decls) - 1, -1, -1):
        d = decls[k]
        key = (d['ctx'], d['prop'])
        for j in last.get(key, []):
            e = decls[j]
            if d['imp'] and not e['imp']: continue
            if e['block'] == d['block'] and e['val'] != d['val']: continue
            if MODERN.search(e['val']) and e['val'] != d['val']: continue
            out.append((d, e)); break
        last.setdefault(key, []).append(k)
    return sorted(out, key=lambda x: x[0]['start'])

def twice(css):
    """Task 359: each selector sets a property once. Split comma lists into single selectors; flag (a) a selector that sets
    the same property in two rules of the same @media/nesting context, (b) a declaration that never wins because a rule of
    the same selector in a wider context (no @media, or fewer conditions) beats it (!important, or later). Same-block
    fallbacks (`100vh; 100dvh`) stay. -> list of (selector, prop, [declarations])."""
    decls, _ = parse(css)
    by, out = {}, []
    for i, d in enumerate(decls):
        if not d['ctx'][-1].startswith('@'):
            for s in topsplit(d['ctx'][-1]): by.setdefault((s.strip(), d['prop']), []).append(i)
    for (s, prop), ix in by.items():
        for i in ix:
            d, oc = decls[i], set(decls[i]['ctx'][:-1])
            for j in ix:
                e = decls[j]
                if j == i or e['block'] == d['block']: continue
                if e['ctx'][:-1] == d['ctx'][:-1] or (set(e['ctx'][:-1]) <= oc and (e['imp'] > d['imp'] or (e['imp'] == d['imp'] and j > i))):
                    out.append((s, prop, [d, e])); break
    return out

def dead(css):
    """What build.py refuses: overridden declarations, and (task 359) a property set twice for one selector."""
    return overridden(css) + [(d, e) for _, _, (d, e) in twice(css)]

def line(css, pos): return css.count('\n', 0, pos) + 1

def cut(css, spans):
    """Delete the spans (plus the spaces after each); a line left with nothing goes whole, other lines stay as they were."""
    gone = bytearray(len(css))
    for a, b in spans:
        while b < len(css) and css[b] in ' \t': b += 1
        gone[a:b] = b'\1' * (b - a)
    out, pos = [], 0
    for ln in css.split('\n'):
        kept = ''.join(ch for k, ch in enumerate(ln) if not gone[pos + k])
        if not (ln.strip() and not kept.strip()): out.append(kept.rstrip() if kept != ln else ln)
        pos += len(ln) + 1
    return '\n'.join(out)

def fix(css):
    css = cut(css, [(d['start'], d['end']) for d, _ in overridden(css)])
    while True:  # rules left with nothing but whitespace/comments inside: removed with their header
        _, blocks = parse(css)
        empty = [bl for bl in blocks if bl['close'] is not None and not bl['head'].startswith('@')
                 and not re.sub(r'/\*.*?\*/|\s', '', css[bl['open'] + 1:bl['close']], flags=re.S)]
        if not empty: return css
        css = cut(css, [(bl['start'] + re.match(r'(?:\s|/\*.*?\*/)*', css[bl['start']:], re.S).end(), bl['close'] + 1) for bl in empty
                        if not any(o is not bl and o['open'] < bl['open'] and o['close'] > bl['close'] for o in empty)])

if __name__ == '__main__':
    p = 'files/custom.css'
    css = open(p, encoding='utf-8').read()
    ds = overridden(css)
    for d, e in ds:
        print(f"custom.css:{line(css, d['start'])} {' > '.join(d['ctx'])} {{ {d['prop']}: {d['val']}{' !important' if d['imp'] else ''} }}"
              f"  dead: overridden at :{line(css, e['start'])} ({e['val']}{' !important' if e['imp'] else ''})")
    print(len(ds), 'dead declarations')
    tw = twice(css)
    for s, prop, (d, e) in tw:
        print(f"custom.css:{line(css, d['start'])} {s} {{ {prop}: {d['val']} }} also set at :{line(css, e['start'])} ({e['val']})")
    print(len(tw), 'properties set twice for one selector')
    if '--fix' in sys.argv and ds:
        open(p, 'w', encoding='utf-8', newline='\n').write(fix(css))
