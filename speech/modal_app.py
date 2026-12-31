"""Rents a GPU from Modal for serve.py, by the second, only while people are talking.

  modal deploy speech/modal_app.py

This is a Modal Server on purpose: Modal doesn't keep what passes through Servers, but keeps the input
of ordinary functions for up to 7 days. Callers need a Proxy Token. Never print what people say: logs are kept.
"""
from pathlib import Path

import modal

HERE = Path(__file__).parent
MODEL, REVISION = "CohereLabs/cohere-transcribe-2.0", "e7a14c47621a0b2f905fe22e42f601ac0e218201"

image = (
    modal.Image.debian_slim(python_version="3.13")
    .pip_install("torch==2.14.1", "torchaudio==2.11.0", index_url="https://download.pytorch.org/whl/cu126")
    .pip_install_from_requirements(str(HERE / "requirements.txt"))
    # The model is part of the image, so waking up never waits for a download.
    .run_commands(f"hf download {MODEL} --revision {REVISION}")
    .env({"SPEECH_MODEL": MODEL, "SPEECH_REVISION": REVISION, "SPEECH_PRELOAD": "1", "HF_HUB_OFFLINE": "1"})
    .add_local_file(str(HERE / "serve.py"), "/root/serve.py")
)
app = modal.App("tong-speech")


# One GPU at most, because target_concurrency isn't set. It sleeps after 5 quiet minutes.
@app.server(image=image, gpu="L4", memory=8192, port=8000, startup_timeout=600, scaledown_window=300, exit_grace_period=120, routing_region="us-east")
class Speech:
    @modal.enter()
    def start(self):
        import subprocess
        subprocess.Popen(["uvicorn", "serve:app", "--host", "0.0.0.0", "--port", "8000", "--log-level", "warning"], cwd="/root")
