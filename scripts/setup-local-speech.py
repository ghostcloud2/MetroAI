"""Install the pinned Whisper CPU runtime and model into an ignored local directory."""
import hashlib
import os
from pathlib import Path
import subprocess
import sys
import urllib.request

revision = "d90ca5fe260221311c53c58e660288d3deb8d356"
checksums = {
    "config.json": "a73a28cdfe1c43ccc7202fa333d1f89c202477271407ae9a7f19afa52039cac8",
    "model.bin": "dcb76c6586fc06cbdac6dd21f14cfd129cc4cdd9dce19bf4ffa62e59cbe6e6d1",
    "tokenizer.json": "fb7b63191e9bb045082c79fd742a3106a12c99513ab30df4a0d47fa6cb6fd0ab",
    "vocabulary.txt": "34ce3fe1c5041027b3f8d42912270993f986dbc4bb34cf27f951e34a1e453913",
}
project = Path(__file__).resolve().parents[1]
runtime = Path(os.environ.get("METROAI_LOCAL_SPEECH_DIR", project / ".metroai-local")).resolve()
model = runtime / "model"
model.mkdir(parents=True, exist_ok=True)


def sha256(path):
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


for name, digest in checksums.items():
    target = model / name
    if target.exists() and sha256(target) == digest:
        continue
    url = f"https://huggingface.co/Systran/faster-whisper-tiny/resolve/{revision}/{name}"
    staged = target.with_suffix(target.suffix + ".part")
    try:
        with urllib.request.urlopen(url, timeout=90) as response, staged.open("wb") as output:
            while block := response.read(1024 * 1024):
                output.write(block)
        if sha256(staged) != digest:
            raise RuntimeError(f"Checksum mismatch for {name}")
        staged.replace(target)
    finally:
        staged.unlink(missing_ok=True)
    print(f"Verified {name}", flush=True)

env = {**os.environ, "PYTHONPATH": str(runtime / "python"), "ORT_DISABLE_TELEMETRY": "1"}
probe = subprocess.run(
    [sys.executable, "-c", "import faster_whisper; assert faster_whisper.__version__ == '1.2.1'"],
    env=env, check=False, capture_output=True,
)
if probe.returncode:
    subprocess.run([
        sys.executable, "-m", "pip", "install", "--no-cache-dir", "--upgrade",
        "--target", str(runtime / "python"), "faster-whisper==1.2.1",
    ], check=True)
    subprocess.run([sys.executable, "-c", "import faster_whisper"], env=env, check=True)
print(f"Whisper CPU model and runtime available in {runtime}")
print("Restart the Node server to enable local microphone recognition.")
