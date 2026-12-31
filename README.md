# Tong

Learn Spanish by talking. Two friends meet on a video call with something to sort out. When you get stuck, **Help me** gives you a hint, then a start, then the full line. Afterwards you get up to three moments worth another look, and those come back in solo practice until you say them in a call without help.

[PLAN.md](PLAN.md) is the long-term plan and [STACK.md](STACK.md) explains the technology.

## Run it on this PC

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/) running, [Rust](https://rustup.rs), Node 22.17 or newer, and `wasm-bindgen-cli` 0.2.132. LiveKit goes in `.tools/livekit`.

```powershell
powershell -ExecutionPolicy Bypass -File scripts\dev.ps1
```

Open http://127.0.0.1:8080. To try a call alone, open the invite link in a private window. Ctrl+C stops everything.

Add `-Models` for transcripts, recaps that find slips, and help written for your conversation. It needs a 12 GB GPU, about 10 GB of free memory, `speech/.venv` (see [speech/requirements.txt](speech/requirements.txt)), llama.cpp in `.tools/llama` and the tutor model in `.tools/models`. Without it, calls still work with written help.

For quick web changes, keep that running and use `npm --prefix web run dev`, which reloads as you type.

## Put it online

A phone only allows the camera on `https://`, so testing on a real phone needs a public address. Copy `.env.example` to `.env`, set `PUBLIC_URL`, and point `LIVEKIT_*` at a LiveKit Cloud project. `SPEECH_URL` and `TUTOR_URL` can point at any hosted copy of the same open models.

Before strangers can use it: limits on how often someone can sign up or create calls, real accounts, age checks and moderation.

## Where things are

| Folder | What's in it |
| --- | --- |
| `crates/core` | The learning rules and all Spanish content. No network or database. |
| `crates/wasm` | The same rules for the browser, so practice works without signal. |
| `crates/server` | Accounts, calls, help and recaps. |
| `web` | The app. |
| `speech` | The speech model, behind a small local service. |
| `design` | The concepts. The app follows `design/round-2/3-corner-booth.html`. |

## Tests

```powershell
cargo test
cargo build -p tong-server; node --test tests/api.test.mjs
npm --prefix web run build; npm --prefix web test
```

The last one opens two Chrome browsers that call each other. It needs LiveKit running. Before changing the tutor model, run the judgement test in [ai.rs](crates/server/src/ai.rs): it fails if the model corrects good Spanish.

After changing a type in `crates/core`, run `cargo test -p tong-core --features ts` to update the web app's copy. After changing rules or content, run `npm --prefix web run wasm`.

## Your data

Audio is saved only when both people say yes. It's deleted once the recap is written, or as soon as either person says no. Deleting your data in the app also removes your words from your friends' recaps.
