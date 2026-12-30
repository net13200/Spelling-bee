"""Makes the app's voice: a clip for every line, joined into voice/*.pack with the list voice/clips.json.

  cd BlueTTS && uv run python <app>/tools/voice/build.py                 make what is new or changed
                 ... build.py --voice noa                                 another voice (all of it again)
                 ... build.py --retake "תַּנִּין" "כׇּל הַכָּבוֹד"             a new take of these lines (keys, as in clips.json)
                 ... build.py --only words --part 1/3                     share the work between processes

Clips are kept in tools/voice/takes/ (not in git); a line with the same text, sounds, voice and take is not made again.
"""
import argparse, hashlib, json, re, subprocess, sys, tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
APP = HERE.parent.parent
sys.path.insert(0, str(HERE))
import make_voice
from speak import SOUNDS, MARKS, Voice, nfd

TAKES, OUT, CONFIG = HERE / "takes", APP / "voice", HERE / "voice.json"
RATE = 24000


def mp3(samples, rate, after, out):
    """Even loudness, no dead air at the start, the wanted silence after it; plain frames that can be joined."""
    import soundfile as sf
    trim = "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.02"
    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / "a.wav"
        sf.write(wav, samples, rate)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-af",
                        f"{trim},areverse,{trim},areverse,{loudness(wav, trim)}apad=pad_dur={after}",
                        "-ac", "1", "-ar", str(RATE), "-c:a", "libmp3lame", "-b:a", "40k", "-reservoir", "0",
                        "-write_xing", "0", "-id3v2_version", "0", "-f", "mp3", str(out)], check=True)


def loudness(wav, trim):
    """One gain for the whole clip: a changing one would pump on such short words."""
    log = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(wav), "-af",
                          f"{trim},areverse,{trim},areverse,apad=whole_dur=3,loudnorm=print_format=json", "-f", "null", "-"],
                         capture_output=True, text=True, check=True).stderr
    m = json.loads(log[log.rindex("{"):])
    gain = min(-17 - float(m["input_i"]), -1.5 - float(m["input_tp"]))
    return f"volume={gain:.2f}dB," if abs(gain) < 40 else ""


def lines():
    return json.loads(subprocess.run(["node", str(HERE / "lines.mjs")], capture_output=True, check=True).stdout)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--model", default="bluev3_onnx")
    p.add_argument("--voice")
    p.add_argument("--retake", nargs="+", default=[])
    p.add_argument("--only")
    p.add_argument("--part", default="1/1")
    args = p.parse_args()
    cfg = json.loads(CONFIG.read_text(encoding="utf-8"))
    all_lines = lines()
    keys = {x["key"] for x in all_lines}
    if unknown := set(args.retake) - keys:
        sys.exit(f"No such line: {', '.join(unknown)}")
    if args.voice or args.retake:
        cfg["voice"] = args.voice or cfg["voice"]
        for k in args.retake:
            cfg["takes"][k] = cfg["takes"].get(k, 1) + 1
        CONFIG.write_text(json.dumps(cfg, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    TAKES.mkdir(exist_ok=True)

    voice, made = None, 0
    for x in all_lines:
        sounds = sorted({SOUNDS[w] for t in x["say"].split() if (w := nfd(MARKS.match(t)[2])) in SOUNDS})
        what = [make_voice.MODEL_VERSION, x["say"], sounds, cfg["voice"], cfg["speed"], cfg["takes"].get(x["key"], 1), x["after"], 1]
        x["file"] = TAKES / (hashlib.sha256(json.dumps(what, ensure_ascii=False).encode()).hexdigest()[:16] + ".mp3")
    part, parts = map(int, args.part.split("/"))
    for i, x in enumerate(all_lines):
        if x["file"].exists() or (args.only and x["pack"] != args.only) or i % parts != part - 1:
            continue
        if x["say"] == "…":
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", f"anullsrc=r={RATE}:cl=mono", "-t", str(x["after"]),
                            "-c:a", "libmp3lame", "-b:a", "40k", "-reservoir", "0", "-write_xing", "0", "-id3v2_version", "0", str(x["file"])], check=True)
            continue
        voice = voice or Voice(cfg["voice"], args.model)
        samples, rate = voice.say(x["say"], cfg["speed"], cfg["takes"].get(x["key"], 1))
        tmp = x["file"].with_suffix(f".{part}")
        mp3(samples, rate, x["after"], tmp)
        tmp.replace(x["file"])
        made += 1
    missing = [x for x in all_lines if not x["file"].exists()]
    print(f"{made} new clips, {len(missing)} still missing")
    if missing:
        return

    OUT.mkdir(exist_ok=True)
    clips, packs = {}, {}
    titles = {x["pack"]: x["title"] for x in all_lines}
    for name in dict.fromkeys(x["pack"] for x in all_lines):
        data = b""
        for x in all_lines:
            if x["pack"] == name:
                b = x["file"].read_bytes()
                clips[x["key"]] = [name, len(data), len(b), x["file"].stem[:8]]
                data += b
        packs[name] = f"{name}.{hashlib.sha256(data).hexdigest()[:8]}.pack"
        for old in OUT.glob(f"{name}.????????.pack"):  # only packs this script made
            if old.name != packs[name]:
                old.unlink()
        (OUT / packs[name]).write_bytes(data)
        print(f"{packs[name]}: {len(data) // 1024} KB")
    (OUT / "clips.json").write_text(json.dumps({"voice": cfg["voice"], "packs": packs, "titles": titles, "clips": clips}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    main()
