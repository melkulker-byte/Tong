"""Cohere Transcribe 2.0 behind the common /v1/audio/transcriptions API.

It writes down exactly what was said, with word times. Audio stays in memory and is never saved.
The model leaves the GPU after 15 quiet minutes.
"""
import asyncio, gc, io, os, time
os.environ.setdefault("USE_HUB_KERNELS", "NO")  # never fetch code while running
from contextlib import asynccontextmanager

import soundfile as sf
import torch
from fastapi import FastAPI, Form, UploadFile
from huggingface_hub import snapshot_download
from transformers import AutoModelForSpeechSeq2Seq, AutoProcessor

MODEL = os.environ.get("SPEECH_MODEL", "CohereLabs/cohere-transcribe-2.0")
REVISION = os.environ.get("SPEECH_REVISION")
PRELOAD = os.environ.get("SPEECH_PRELOAD") == "1"  # for a rented GPU: load before answering, and stay loaded
IDLE_SECONDS = int(os.environ.get("SPEECH_IDLE_SECONDS", "900"))
GPU = torch.cuda.is_available()
one_at_a_time = asyncio.Lock()
model = None
used = 0.0
try:
    folder = snapshot_download(MODEL, revision=REVISION, local_files_only=True)
except Exception:
    folder = snapshot_download(MODEL, revision=REVISION)  # about 5 GB, the first time only
# Load by folder, not by name. By name and offline, the library quietly swaps in the wrong tokenizer
# for word times, and every time comes out wrong.
processor = AutoProcessor.from_pretrained(folder)
if len(processor.alignment_tokenizer) == len(processor.tokenizer):
    raise SystemExit("The tokenizer for word times didn't load. Delete the model from the Hugging Face cache and start again.")


def ready():
    global model
    if model is None:
        model = AutoModelForSpeechSeq2Seq.from_pretrained(folder, dtype=torch.bfloat16 if GPU else torch.float32, device_map="cuda" if GPU else "cpu")
        model.eval()
    return model


@torch.inference_mode()
def listen(audio, language):
    m = ready()
    x = processor.apply_transcription_request(audio, language=language, transcript_mode="verbatim").to(m.device, dtype=m.dtype)
    out = m.generate(**x, return_alignment_logits=True)
    # Long audio is split into chunks. Time each chunk, then join them.
    chunks = processor.decode(out.sequences, skip_special_tokens=True)
    timed = processor.align_word_timestamps(chunks, out.alignment_logits, x["attention_mask"], language=language, audio_chunk_index=x.get("audio_chunk_index"))
    words = [{"word": w["text"], "start": w["timestamp"][0], "end": w["timestamp"][1]} for w in timed[0]["chunks"] if None not in w["timestamp"]]
    return {"text": timed[0]["text"], "language": language, "words": words}


async def make_room():
    global model
    while True:
        await asyncio.sleep(5)
        async with one_at_a_time:
            if model is not None and time.monotonic() - used > IDLE_SECONDS:
                model = None
                gc.collect()
                if GPU:
                    torch.cuda.empty_cache()


@asynccontextmanager
async def life(_):
    if PRELOAD:
        ready()
        yield
        return
    task = asyncio.create_task(make_room())
    yield
    task.cancel()


app = FastAPI(lifespan=life)


@app.get("/health")
def health():
    return {"ok": True, "gpu": GPU, "loaded": model is not None}


@app.post("/v1/audio/transcriptions")
async def transcribe(file: UploadFile, language: str = Form("es")):
    global used
    audio, rate = sf.read(io.BytesIO(await file.read()), dtype="float32")
    if audio.ndim > 1:
        audio = audio.mean(axis=1)
    if rate != 16000:
        import librosa
        audio = librosa.resample(audio, orig_sr=rate, target_sr=16000)
    async with one_at_a_time:
        out = await asyncio.to_thread(listen, audio, language)
        used = time.monotonic()
    return out
