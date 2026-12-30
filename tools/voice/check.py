"""Listens to the clips with a Hebrew speech recogniser and lists the lines it heard differently.
A help for finding bad takes; it does not replace a person's ear (listen.html).

  python tools/voice/check.py MODEL [--alone] [KEY ...]      MODEL: a folder with ivrit-ai/whisper-large-v3-turbo-ct2
Needs faster-whisper and ffmpeg. Several clips are played to it at once, which is much quicker."""
import argparse, json, re, subprocess, sys
from pathlib import Path
import numpy as np

APP = Path(__file__).resolve().parent.parent.parent
p = argparse.ArgumentParser()
p.add_argument("model"); p.add_argument("keys", nargs="*"); p.add_argument("--alone", action="store_true")
a = p.parse_intermixed_args()
WORDS = json.loads(subprocess.run(["node", "--input-type=module", "-e",
    f"import {{words}} from '{APP}/js/numbers.js'; console.log(JSON.stringify(Array.from({{length:2000}},(_,n)=>words(n))))"], capture_output=True, check=True).stdout)
SAY = {x["key"]: x["say"] for x in json.loads(subprocess.run(["node", str(APP / "tools/voice/lines.mjs")], capture_output=True, check=True).stdout)}
SAME = str.maketrans("ךםןףץטקחש", "כמנפצתככס")


def bones(t):
    """The consonants, with letters that sound alike as one: spelling differs, sounds should not."""
    t = re.sub(r"\d+", lambda m: f" {WORDS[int(m[0])] if int(m[0]) < 2000 else ''} ", t)
    t = re.sub(r"[\u0591-\u05C7]", "", t)
    return re.sub(r"[^בגדזכלמנספצרת]", "", re.sub(r"[^א-ת]", "", t).translate(SAME))


def misses(want, got):
    """For each wanted text, how many of its consonants the heard text has otherwise."""
    A, owner = "", []
    for i, w in enumerate(want):
        A += w; owner += [i] * len(w)
    n, m = len(A), len(got)
    D = np.zeros((n + 1, m + 1), int); D[:, 0] = range(n + 1); D[0] = range(m + 1)
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            D[i, j] = min(D[i - 1, j] + 1, D[i, j - 1] + 1, D[i - 1, j - 1] + (A[i - 1] != got[j - 1]))
    out, i, j = [0] * len(want), n, m
    while i or j:
        if i and j and D[i, j] == D[i - 1, j - 1] + (A[i - 1] != got[j - 1]):
            out[owner[i - 1]] += A[i - 1] != got[j - 1]; i -= 1; j -= 1
        elif i and D[i, j] == D[i - 1, j] + 1:
            out[owner[i - 1]] += 1; i -= 1
        else:
            out[owner[min(i, n - 1)]] += 1; j -= 1
    return out


def pcm(b):
    r = subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "mp3", "-i", "-", "-ac", "1", "-ar", "16000", "-f", "s16le", "-"], input=b, capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.int16).astype(np.float32) / 32768


from faster_whisper import WhisperModel
model = WhisperModel(a.model, device="cpu", compute_type="int8", cpu_threads=4)
clips = json.loads((APP / "voice/clips.json").read_text(encoding="utf-8"))
data = {k: (APP / "voice" / f).read_bytes() for k, f in clips["packs"].items()}
gap, batch, size = np.zeros(11200, np.float32), [], 0


def flush():
    global batch, size
    if not batch:
        return
    seg, _ = model.transcribe(np.concatenate([y for _, s in batch for y in (s, gap)]), language="he", beam_size=1, condition_on_previous_text=False, without_timestamps=True)
    got = " ".join(s.text for s in seg).strip()
    for (k, _), e in zip(batch, misses([bones(SAY[k]) for k, _ in batch], bones(got))):
        if e or a.alone:
            print(json.dumps([e, k, got if a.alone or len(batch) == 1 else ""], ensure_ascii=False), flush=True)
    batch, size = [], 0


for k in a.keys or [k for k in clips["clips"] if k != "…"]:
    pack, at, n, _ = clips["clips"][k]
    s = pcm(data[pack][at:at + n])
    if size + len(s) > 27 * 16000 or a.alone:
        flush()
    batch.append((k, s)); size += len(s) + len(gap)
flush()
print("done", file=sys.stderr)
