#!/usr/bin/env python3
"""What this lane has cost, from its own transcript (NEXT task 22: "burning thru tokens so fast").
  python3 lanecost.py               print it
  python3 lanecost.py --stamp vNNN  put it in NEXT.md's Lane log line "done vNNN" (release.sh does this)
List price per million tokens (platform.claude.com pricing, read 2026-12-22): input, output, cache read; cache writes
are 1.25x input (5 min) or 2x (1 h). A model without a price here = "cost unknown", never another model's price (task 155). The release step itself,
after the stamp, is not counted."""
import glob, json, os, re, sys

PRICE = {"claude-opus-5-6": (4, 20, .20), "claude-sonnet-5-6": (2, 10, .10), "claude-fable-5-2": (8, 40, .20), "claude-sonnet-5-5": (2, 10, .10), "claude-opus-5-5": (4, 20, .20), "claude-haiku-5-5": (.10, .50, .01)}
HAIKU_LONG = (.50, 2.50, .05)  # Haiku 5.5, prompts over 100k tokens
HERE = os.path.dirname(os.path.abspath(__file__))


def edits(block):
    """does this tool call change a repo file?"""
    i, n = block.get("input") or {}, block.get("name")
    if n in ("Edit", "Write"):
        return "/scratchpad/" not in str(i.get("file_path", ""))
    c = str(i.get("command", ""))
    if n != "Bash" or re.match(r"cd \S*scratchpad", c):
        return False
    return bool(re.search(r"sed -i|git apply|\.write\(|cat >+ ?(?!/tmp/|\$)[\w./-]+\.(js|py|sh|ps1|md)", c))


def requests(path):
    """{message id: (model, usage, edits a file)} in order"""
    out = {}
    for line in open(path, errors="replace"):
        try:
            d = json.loads(line)
        except ValueError:
            continue
        m = d.get("message") or {}
        if d.get("type") != "assistant" or not m.get("usage"):
            continue
        content = m.get("content") if isinstance(m.get("content"), list) else []
        e = any(b.get("type") == "tool_use" and edits(b) for b in content)
        k = m.get("id")
        out[k] = (m.get("model") or "?", m["usage"], e or (k in out and out[k][2]))
    return out


def price(model, u):
    known = next((v for k, v in PRICE.items() if model.startswith(k)), None)
    if not known:
        return 0.0, True
    i, o, r = known
    cc = u.get("cache_creation") or {}
    size = sum(u.get(k) or 0 for k in ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens"))
    if model.startswith("claude-haiku-5-5") and size > 100000:
        i, o, r = HAIKU_LONG
    w1 = cc.get("ephemeral_1h_input_tokens", 0)
    w5 = (u.get("cache_creation_input_tokens") or 0) - w1
    usd = ((u.get("input_tokens") or 0) * i + w1 * 2 * i + w5 * 1.25 * i
           + (u.get("cache_read_input_tokens") or 0) * r + (u.get("output_tokens") or 0) * o) / 1e6
    return usd, False


def measure(root=None):
    root = root or os.path.expanduser("~/.claude/projects")
    mains = glob.glob(os.path.join(root, "*", "*.jsonl"))
    if not mains:
        return None
    main = max(mains, key=os.path.getmtime)
    total = before = 0.0
    n, edited, unknown, models = 0, False, False, {}
    for path in [main] + glob.glob(os.path.join(main[:-6], "**", "*.jsonl"), recursive=True):
        for model, u, e in requests(path).values():
            usd, unk = price(model, u)
            total += usd
            n += 1
            unknown |= unk
            if path == main:
                models[model] = models.get(model, 0) + 1
                edited |= e
                if not edited:
                    before += usd
    if not n or not models:
        return None
    name = max(models, key=models.get).replace("claude-", "")
    if unknown:
        return "cost unknown %s, %d req" % (name, n)
    return "cost $%.2f %s, %d req%s" % (total, name, n, ", %d%% before first edit" % round(100 * before / total) if total else "")


def stamp(text, v, cost):
    """NEXT.md text with `cost` in the Lane log line of release v (once)"""
    def one(m):
        line = m.group(0)
        if "(cost " in line:
            return line
        head, sep, tail = line.partition(" ; next:")
        return head + " (" + cost + ")" + sep + tail
    return re.sub(r"(?m)^- .* done %s\b.*$" % re.escape(v), one, text)


if __name__ == "__main__":
    c = measure()
    if not c:
        print("lanecost: no transcript found")
    elif sys.argv[1:2] == ["--stamp"]:
        f = os.path.join(HERE, "NEXT.md")
        t = open(f, encoding="utf-8").read()
        open(f, "w", encoding="utf-8").write(stamp(t, sys.argv[2], c))
        print("lanecost: " + c)
    else:
        print(c)
