# Checks vision/app.py embed() on a tiny random Qwen3 (no model download): unit vectors, a search gives the same vector
# alone or in a left-padded batch (last-token pooling reads the real last token), different searches differ.
#   python3 test/embed_check.py files/vision/app.py
import re, sys, torch
from transformers import Qwen3Config, Qwen3Model
torch.manual_seed(0)
cfg = Qwen3Config(vocab_size=300, hidden_size=64, intermediate_size=128, num_hidden_layers=2, num_attention_heads=4, num_key_value_heads=2, head_dim=16, max_position_embeddings=512)
emodel = Qwen3Model(cfg).eval()
class Tok:
    def __call__(self, texts, max_length=None, **k):
        return {"input_ids": [[3 + (ord(c) % 290) for c in t][:max_length] for t in texts]}
    def pad(self, enc, padding=True, return_tensors="pt"):
        L = max(len(x) for x in enc["input_ids"])
        class D(dict):
            def to(s, d): return s
        return D(input_ids=torch.tensor([[0] * (L - len(x)) + x for x in enc["input_ids"]]), attention_mask=torch.tensor([[0] * (L - len(x)) + [1] * len(x) for x in enc["input_ids"]]))
etok = Tok(); dev = "cpu"; E_EOS = 2; E_TASK = "t"; E_MAX = 128
src = open(sys.argv[1]).read()
g = dict(globals()); exec(re.search(r"(@torch.inference_mode\(\)\ndef embed\(.*?\n    return .*?\n)", src, re.S).group(1), g)
embed = g["embed"]
qs = ["rust traits", "how do i cook rice in a pot", "go"]
both = embed(qs)
assert both.shape == (3, 64), both.shape
assert torch.allclose(both.norm(dim=-1), torch.ones(3), atol=1e-5)
for k, q in enumerate(qs):
    d = (embed([q])[0] - both[k]).abs().max().item()
    assert d < 1e-4, (q, d)
assert (both[0] @ both[1]).item() < 0.9999
print("embed ok", both.shape)
