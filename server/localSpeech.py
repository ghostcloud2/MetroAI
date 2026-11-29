"""Decode a single bounded 16 kHz PCM utterance from stdin with local Whisper."""
import json
import sys

import numpy as np
from faster_whisper import WhisperModel

model_path, language = sys.argv[1:3]
pcm = sys.stdin.buffer.read(16_000 * 2 * 13 + 1)
if len(pcm) % 2 or len(pcm) > 16_000 * 2 * 13:
    sys.exit(2)

samples = np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768
model = WhisperModel(model_path, device="cpu", compute_type="int8", cpu_threads=2, local_files_only=True)
segments, info = model.transcribe(
    samples,
    language=None if language == "auto" else language,
    beam_size=3,
    condition_on_previous_text=False,
    hotwords="Doha Metro, Qatar Rail, Msheireb, Souq Waqif, Lusail, Hamad International Airport, Al Wakra",
)
text = " ".join(segment.text.strip() for segment in segments).strip()
print(json.dumps({"text": text[:600], "language": info.language}))
