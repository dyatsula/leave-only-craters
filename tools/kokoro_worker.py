"""Long-lived Kokoro renderer. Reads one JSON request per line on stdin, answers one per line on stdout.

Request:  {"voice": "am_onyx", "speed": 1, "text": "...", "out": "path.ogg"}
Response: {"d": seconds} or {"error": "..."}. The first line out is {"ready": true, "voices": [...]}.
"""
import json
import pathlib
import sys

import soundfile as sf
from kokoro_onnx import Kokoro

model_dir = pathlib.Path(sys.argv[1])
kokoro = Kokoro(str(model_dir / "kokoro-v1.0.onnx"), str(model_dir / "voices-v1.0.bin"))
english = [v for v in kokoro.get_voices() if v[:2] in ("am", "bm", "af", "bf")]
print(json.dumps({"ready": True, "voices": english}), flush=True)

for raw in sys.stdin:
    if not raw.strip():
        continue
    try:
        req = json.loads(raw)
        audio, rate = kokoro.create(req["text"], voice=req["voice"], speed=float(req["speed"]), lang="en-us")
        # Ogg keeps the whole script to a couple of MB. The radio filter hides any compression.
        sf.write(req["out"], audio, rate, format="OGG", subtype="VORBIS", compression_level=0.6)
        print(json.dumps({"d": round(len(audio) / rate, 2)}), flush=True)
    except Exception as e:  # noqa: BLE001 - report any failure back to the caller
        print(json.dumps({"error": str(e)}), flush=True)
