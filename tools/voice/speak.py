"""The kit's voice (make_voice.py, BlueTTS), with our own sounds for the words in sounds.json that it reads wrongly."""
import json, re, unicodedata
from pathlib import Path
from make_voice import engine, model_dir

nfd = lambda s: unicodedata.normalize("NFD", s)
SOUNDS = {nfd(k): v for k, v in json.loads((Path(__file__).parent / "sounds.json").read_text(encoding="utf-8")).items()}
MARKS = re.compile(r"^([^\w'\u0591-\u05C7־׳-]*)(.*?)([^\w'\u0591-\u05C7־׳-]*)$", re.S)


def _processor(o, depth=0):
    from blue_onnx import TextProcessor
    if isinstance(o, TextProcessor):
        return o
    for v in vars(o).values() if depth < 4 and hasattr(o, "__dict__") else ():
        if (r := _processor(v, depth + 1)) is not None:
            return r


def corrected(phonemize):
    def run(text, **kw):
        heb, ipa = text.split(), phonemize(text, **kw).split()
        if len(heb) != len(ipa):
            raise ValueError(f"cannot line up {text!r} with {ipa}")
        for i, w in enumerate(heb):
            fix = SOUNDS.get(nfd(MARKS.match(w)[2].replace('׳', "'")))
            if fix:
                a, _, b = re.match(r"^([\"(]*)(.*?)([.,:;!?)\"]*)$", ipa[i]).groups()
                ipa[i] = a + fix + b
        return " ".join(ipa).replace("e- ", "e")
    return run


class Voice:
    def __init__(self, name, model="bluev3_onnx"):
        self.tts = engine(model_dir(model), name)
        self.text = _processor(self.tts) or self._load()
        g = self.text._site_renikud() if hasattr(self.text, "_site_renikud") else None
        g = g if g is not None and hasattr(g, "phonemize") else self.text.renikud
        g.phonemize = corrected(g.phonemize)

    def _load(self):
        self.tts.synthesize("שלום", lang="he", seed=1)
        return _processor(self.tts)

    def sounds(self, text):
        return self.text.site_phonemes(text, "he", True)

    def say(self, text, speed=0.92, seed=1):
        return self.tts.synthesize(text, lang="he", speed=speed, seed=seed)
