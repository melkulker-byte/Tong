# Tong: Stack and first build

How we build [PLAN.md](PLAN.md), and what comes first. Checked against current docs on 2026-12-30.

**Decided since PLAN.md:** the first version has voice and video, not voice only.

## The short version

**Rust on the server, one Svelte web app for desktop and phone, LiveKit for calls, open source AI models.** The rules of the game live in a Rust crate that runs on the server and, compiled to WebAssembly, on the phone.

## Stack

| Part | Choice | Why |
| --- | --- | --- |
| Server | Rust, Axum, Tokio | One service for the API, matching and background jobs |
| Shared rules | `tong-core`, a Rust crate with no I/O | Grading, review scheduling and later Elo behave the same on the server and offline on the phone |
| Data | Postgres with SQLx | Also holds the job queue, so there is no Redis to run |
| Web and phone UI | SvelteKit and TypeScript, built as a static app | Small downloads, and spring and motion tools are built in, which suits a UI full of buttons and dials |
| Phone | Installable web app first, then the same code in Capacitor for the app stores | Solo needs no mic, so the browser is enough to start |
| Calls | LiveKit Cloud | Voice and video in one room, and each person's audio arrives separately |
| Speech-to-text | Cohere Transcribe 2.0, paid per second through OpenRouter | Can write down exactly what was said, and is strong on mixed Spanish and English |
| AI tutor | Qwen3.6-35B-A3B, through OpenRouter at first | One model for recaps, rescues and exercises, and the same model can move to our own hardware |
| Audio files | The server's temporary storage | Deleted once the recap is written. A backed-up disk would keep copies for days. |
| Hosting | Render, with one server and Postgres | Builds straight from this repo. Steps are in [HOSTING.md](HOSTING.md). |

TypeScript types are generated from the Rust ones, so the two sides can't drift apart.

### Why not Rust everywhere?

Dioxus could put the UI in Rust too. But LiveKit's browser SDK is JavaScript, so the hardest screen would be Rust wrapped around JavaScript, and theme experiments would move slower. Rust pays off most in the rules, matching and audio pipeline.

### Why Capacitor over Tauri for the phone app?

Tauri is the Rust option. Capacitor has an official push plugin for iOS and Android, while the Tauri push plugins we found are community-made and young. Reminders matter for streaks and duels. Both wrap the same web app, so this can change later.

## AI models

All of these are open source (Apache 2.0) unless noted. You can download the models, but their training data isn't published. **They are starting picks: nobody has published a test of them on Spanish learners' mistakes, so our own test decides.**

| Job | Start with | Backup | Needed by |
| --- | --- | --- | --- |
| Transcribe calls | Cohere Transcribe 2.0, verbatim mode | MOSS-Transcribe-Diarize | Step 3 |
| Recap and exercises | Qwen3.6-35B-A3B | Qwen3.6-27B, slower but possibly better | Step 3 |
| Rescue hints | Qwen3.6-35B-A3B, with its "thinking" step off | Ministral 3 14B | Step 4 |
| Check speech for abuse | Shieldstral 1.0 3B | Qwen3Guard-Gen-4B | Step 5 |
| Check video for nudity | viddexa nsfw-detection-2-mini | Marqo nsfw-image-detection-384 | Step 5 |
| Lesson voices | Qwen3-TTS 1.7B, using voices we record | Chatterbox Mexico and Spain packs (MIT, no longer maintained) | When lessons get audio |

- **Why not Whisper?** In a study of real online Spanish classes it got 51% of learners' words wrong. MOSS got 39% wrong, or 24% after training on similar classes. Cohere wasn't in that study.
- **Rescue without live transcription:** when someone presses the button, transcribe only the last 15–30 seconds. That avoids running a second speech model through every call. If it's too slow, try NVIDIA's Nemotron 3.5 streaming model. Its license is permissive but not a standard open source one.
- **Recaps give up to three fixes, not always three.** Forcing three invites the model to invent mistakes. The app checks every reply against a fixed format before using it.
- **Voices need real people.** Users report an English accent in Qwen's Spanish. Hire native speakers from Mexico, Spain and Argentina, with written consent, and have native listeners approve the results.
- **Checking video:** sample frames on our server, check them and discard them. A check in the browser alone can be bypassed.
- **Pronunciation feedback stays later.** No open model we found is ready to judge Spanish learners' speech directly.

### Where they run

1. **Building and testing:** the RTX 4070 SUPER here. Cohere should fit easily. Qwen spills into system memory, so run them one at a time.
2. **First users:** both through OpenRouter, with one account. Cohere has been there since December 8, 2026. `speech/modal_app.py` can run it on a rented GPU if that ever changes.
3. **Growth:** at roughly 1,000–3,000 calls a month, price a GPU rented for the evening hours. Consider our own LiveKit server from about 1,250. Both are estimates.

The Rust server reaches every model through one small interface, so switching models or hosts is a settings change. Real users shouldn't depend on a home computer.

### The test that decides

- **Speech-to-text:** 8–10 consenting learners talk freely and read lines with planted mistakes. Two Spanish speakers write down exactly what was said. *Pass:* at least 85% of mistakes kept, and under 5% silently corrected.
- **Tutor:** 60 short transcripts: 20 with real mistakes, 20 in correct regional Spanish and 20 with transcription errors. A Spanish teacher scores them without knowing which model wrote what. *Pass:* it "corrects" at most 5% of the correct ones.
- **Benchmark:** run Claude Opus 5.6 on the same tutor test, to see what open source costs us in quality.

If speech-to-text fails, train MOSS or Cohere on our own learner calls, with consent.

## The core idea to build around: the Moment

A **Moment** is one point where a learner got stuck: the situation, what they said, a better way to say it, and where it came from.

- A rescue, a recap fix or a missed exercise **creates** a Moment.
- Second Chance **replays** it.
- Weak Spots **schedules** it.
- A later conversation **closes** it, when the phrase comes out without a hint.

Every mode reads or writes Moments, so this gets designed first. It also gives us the "does the lesson travel?" measure directly.

## What to build first

Each step can be used on its own.

1. **Moments and Solo on the phone.** Second Chance and Weak Spots, with a small set of hand-written situations. It needs no other players, no mic and no speech-to-text.
   *Done when:* you miss a phrase, it comes back later, and it works with no signal.
2. **Talk by invite link, with voice and video.** Two people, one link, a shared mission, a timer, mute, camera on or off, and leave. Each person picks their camera setting before joining and can change it at any time. If the connection drops, video goes before voice does. Recording needs a yes from both, and only audio is recorded. Try having each browser send its own mic audio straight to our server: it avoids LiveKit's recording fee and gives speech-to-text cleaner sound.
   *Done when:* two people finish a ten-minute video call on different networks, and the talk carries on when one camera goes off. This is also the tool for the 10–20 guided calls in PLAN.md.
3. **Recap.** After the call, transcribe each person's audio and give each player up to three private fixes. Each fix becomes a Moment.
   *Done when:* something you fumbled in a call shows up in Solo. **This closes the loop.**
4. **Rescue button.** Hint, then starter phrase, then full sentence. Begin with hints written for each mission, then use the live conversation.
   *Done when:* every rescue becomes a Moment.
5. **Press start.** Matching by language, level and interests during set evening hours. Accounts, 18+ checks, block, report and moderation of both speech and video ship with it, because this is when strangers meet.

Placement, the starter path and streaks fill out the first version after that. Ranked, Elo, duels, the AI third wheel, XP and Boss Battles wait, as PLAN.md has it.

**Why invite links before matching:** matching needs a crowd. An invite link needs one friend, and it tests the same call.

## Risks to settle early

| Risk | What we know | How to settle it |
| --- | --- | --- |
| Speech-to-text tidies up mistakes | Cohere keeps fillers and repeats, but nobody has shown it keeps wrong grammar such as *yo sabo* | Run the speech test above before building the recap. Hesitation can also be read from gaps between words. |
| The tutor "corrects" good Spanish | It did: 5 of the first 6 correct sentences we tried. Every fix now has to survive code checks and two blind votes, and 11 of 11 correct sentences are left alone. It's a small test that we wrote ourselves. | Have a Spanish teacher grow the test in `crates/server/src/ai.rs`, and run it before changing models |
| Video between strangers | Someone can show something a transcript will never catch, and we don't record video | Test the frame checker on 200 ordinary webcam images with varied skin tones before step 5. Until then, video calls are by invite only. |
| Calls on iPhone | Reports about mic access inside app wrappers are mixed | Test mic and camera on a real iPhone during step 2 |
| iPhone reminders | Web push works only after the app is added to the Home Screen (iOS 16.4+) | Fine for early testers; Capacitor fixes it later |
| Where voice data goes | OpenRouter passes audio to Cohere and transcripts to a company that runs Qwen. It lists both models with companies that keep nothing, except suspected child abuse material. | Every OpenRouter request asks only for companies that keep nothing. Still to do: name every service in the consent text |
| Rescue hints feel slow | On the test PC the tutor alone takes 2.7 to 4.4 seconds, so most requests hit the 5-second limit and show the handwritten hint | Time it on hosted models, then show the hint as it's written |

## Rough cost of a ten-minute call

Estimates for two people on video, before free allowances.

| Part | Cost | Based on |
| --- | --- | --- |
| Video call | $0.04 | LiveKit minutes and data at 1.5 Mbps each way. Add $0.02 if LiveKit records the audio. |
| Speech-to-text | $0.03 | Two people, ten minutes each, at $0.09 an hour on OpenRouter |
| Recaps and hints | under $0.01 | 8,000 tokens in and 6,000 out on OpenRouter |
| **Total** | **about $0.08** | |

LiveKit's free plan covers about 220 of these calls a month if we record the audio ourselves. Its own recording allowance runs out after 3 calls. The next plan is $50 a month.

## Decisions for you

1. **Launch language.** Suggestion: Spanish, since IDEAS.md already uses it. The model picks assume it.
2. **Launch countries.** Suggestion: the US first. Launching in Europe would probably mean keeping voice data there, which means checking where each OpenRouter company runs and changes the hosting plan.

## Sources

[LiveKit pricing](https://livekit.com/pricing) · [LiveKit self-hosting](https://docs.livekit.io/transport/self-hosting/) · [LiveKit Rust SDKs](https://github.com/livekit/rust-sdks) · [Capacitor push](https://capacitorjs.com/docs/apis/push-notifications) · [Tauri mobile push plugin](https://github.com/yanqianglu/tauri-plugin-mobile-push) · [Web push on iOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) · [SvelteKit docs](https://svelte.dev/docs/kit)

**Models:** [Cohere Transcribe 2.0](https://huggingface.co/CohereLabs/cohere-transcribe-2.0) · [MOSS-Transcribe-Diarize](https://huggingface.co/OpenMOSS-Team/MOSS-Transcribe-Diarize) · [Nemotron 3.5 streaming](https://huggingface.co/nvidia/nemotron-3.5-asr-streaming-0.6b) · [Qwen3.6-35B-A3B](https://huggingface.co/Qwen/Qwen3.6-35B-A3B) · [Qwen3.6-27B](https://huggingface.co/Qwen/Qwen3.6-27B) · [Ministral 3 14B](https://huggingface.co/mistralai/Ministral-3-14B-Instruct-2512) · [Shieldstral](https://huggingface.co/mistralai/Shieldstral-1.0-3B) · [Qwen3Guard](https://huggingface.co/Qwen/Qwen3Guard-Gen-4B) · [viddexa](https://huggingface.co/viddexa/nsfw-detection-2-mini) · [Marqo](https://huggingface.co/Marqo/nsfw-image-detection-384) · [Qwen3-TTS](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-Base) · [Chatterbox Mexico](https://huggingface.co/ResembleAI/Chatterbox-Multilingual-es-mx-latam)

**Evidence and hosting:** [Speech-to-text in Spanish classes](https://arxiv.org/abs/2610.38016) · [Cohere's paper](https://arxiv.org/abs/2612.19230) · [Closed models over-correcting Spanish](https://files.eric.ed.gov/fulltext/EJ1494470.pdf) · [Qwen voice accent reports](https://github.com/QwenLM/Qwen3-TTS/discussions/230) · [OpenRouter speech model](https://openrouter.ai/cohere/transcribe-2) · [OpenRouter data retention](https://openrouter.ai/docs/guides/features/zdr) · [Modal pricing](https://modal.com/pricing) · [Modal data retention](https://modal.com/docs/guide/security)
