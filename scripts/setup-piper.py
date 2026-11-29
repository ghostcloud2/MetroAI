#!/usr/bin/env python3
"""Install the optional local Piper voice and verify the executable."""

import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from urllib.request import urlopen
import venv
import wave


ROOT = Path(__file__).resolve().parent.parent / ".metroai-local" / "piper"
VOICE = "en_US-kristin-medium.onnx"
SOURCE = "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_US/kristin/medium/"
CHECKSUMS = {
    VOICE: "5849957f929cbf720c258f8458692d6103fff2f0e3d3b19c8259474bb06a18d4",
    VOICE + ".json": "5681426d4aead22195de70531eeeeddb46493cfaffc5764b2ea3db73428b651c",
    "MODEL_CARD": "8c181b1d5f7d8152b914faab941fcbe6b8f0495e63e5189d6f27b8c68c8393fc",
}


def checksum(path: Path) -> str:
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


def download(path: Path, expected: str) -> None:
    if path.is_file() and checksum(path) == expected:
        return

    print(f"Downloading {path.name}", flush=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as target:
        temporary_path = Path(target.name)
        try:
            with urlopen(SOURCE + path.name, timeout=45) as response:
                shutil.copyfileobj(response, target)
            target.close()
            if checksum(temporary_path) != expected:
                raise ValueError(f"Checksum mismatch for {path.name}")
            temporary_path.replace(path)
        finally:
            temporary_path.unlink(missing_ok=True)


def main() -> None:
    if sys.version_info < (3, 11):
        raise SystemExit("Piper setup requires Python 3.11 or later.")

    environment = ROOT / "venv"
    binaries = environment / ("Scripts" if os.name == "nt" else "bin")
    python = binaries / ("python.exe" if os.name == "nt" else "python")
    piper = binaries / ("piper.exe" if os.name == "nt" else "piper")
    voices = ROOT / "voices"

    if not python.is_file():
        venv.EnvBuilder(with_pip=True).create(environment)
    subprocess.run([
        str(python), "-m", "pip", "install", "--disable-pip-version-check",
        "--no-cache-dir", "--only-binary=:all:",
        "piper-tts==1.4.1", "onnxruntime==1.32.0", "pathvalidate==3.3.1",
    ], check=True)

    voices.mkdir(parents=True, exist_ok=True)
    for filename, digest in CHECKSUMS.items():
        download(voices / filename, digest)

    model = voices / VOICE
    with tempfile.TemporaryDirectory() as temporary_directory:
        sample = Path(temporary_directory) / "smoke.wav"
        subprocess.run(
            [str(piper), "-m", str(model), "-f", str(sample)],
            input=b"Welcome to MetroAI.\n",
            env={**os.environ, "ORT_DISABLE_TELEMETRY": "1"},
            check=True,
            timeout=45,
        )
        with wave.open(str(sample), "rb") as output:
            if (output.getnchannels(), output.getsampwidth(), output.getframerate()) != (1, 2, 22050):
                raise ValueError("Piper did not produce the expected 22,050 Hz mono PCM audio")
            if not any(output.readframes(output.getnframes())):
                raise ValueError("Piper produced empty or silent audio")

    print("Verified Piper voice. Set these variables for the MetroAI server:")
    print("ORT_DISABLE_TELEMETRY=1")
    print(f"METROAI_LOCAL_PIPER={piper}")
    print(f"METROAI_LOCAL_PIPER_MODEL={model}")


if __name__ == "__main__":
    main()
