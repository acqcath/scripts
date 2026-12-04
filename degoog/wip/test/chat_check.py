# Checks vision/app.py chat() on a tiny random Qwen3 (no model download): the chat template gets enable_thinking=False
# (Qwen3-1.7B would think first otherwise), only the new tokens come back, and max_new_tokens is honoured.
#   python3 test/chat_check.py files/vision/app.py
import re, sys, torch
from transformers import Qwen3Config, Qwen3ForCausalLM
torch.manual_seed(0)
cfg = Qwen3Config(vocab_size=300, hidden_size=64, intermediate_size=128, num_hidden_layers=2, num_attention_heads=4, num_key_value_heads=2, head_dim=16, max_position_embeddings=512)
m = Qwen3ForCausalLM(cfg).eval()
seen = {}
class Tok:
    pad_token_id = 0; eos_token_id = 1
    def apply_chat_template(self, msgs, tokenize=False, add_generation_prompt=True, **k):
        seen.update(k); return "".join(f"<{x['role']}>{x['content']}" for x in msgs) + "<assistant>"
    def __call__(self, text, return_tensors="pt", truncation=True, max_length=None):
        ids = [3 + (ord(c) % 290) for c in text][:max_length]
        class D(dict):
            def to(s, d): return s
        return D(input_ids=torch.tensor([ids]), attention_mask=torch.ones(1, len(ids), dtype=torch.long))
    def decode(self, ids, skip_special_tokens=True): seen["n"] = len(ids); return " ".join(str(int(i)) for i in ids) + "  "
src = open(sys.argv[1]).read()
g = {"torch": torch, "dev": "cpu", "CH": {"tok": Tok(), "model": m}}
exec(re.search(r"(def chat\(messages, max_new\):\n(?:    .*\n)+)", src).group(1), g)
out = g["chat"]([{"role": "system", "content": "s"}, {"role": "user", "content": "Search: zorbel"}], 7)
assert seen.get("enable_thinking") is False, seen
assert seen["n"] <= 7, seen
assert out == out.strip() and out, out
print("chat ok", seen["n"], "new tokens")
