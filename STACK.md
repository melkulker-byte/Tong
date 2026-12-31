# Tong: Stack and first build

How we build [PLAN.md](PLAN.md), and what comes first. Checked against current docs on 2026-12-30.

**Decided since PLAN.md:** the first version has voice and video, not voice only.

## The short version

**Rust on the server, one Svelte web app for desktop and phone, LiveKit for calls.** The rules of the game live in a Rust crate that runs on the server and, compiled to WebAssembly, on the phone.

## Stack

| Part | Choice | Why |
| --- | --- | --- |
| Server | Rust, Axum, Tokio | One service for the API, matching and background jobs |
| Shared rules | `tong-core`, a Rust crate with no I/O | Grading, review scheduling and later Elo behave the same on the server and offline on the phone |
| Data | Postgres with SQLx | Also holds the job queue, so there is no Redis to run |
| Web and phone UI | SvelteKit and TypeScript, built as a static app | Small downloads, and spring and motion tools are built in, which suits a UI full of buttons and dials |
| Phone | Installable web app first, then the same code in Capacitor for the app stores | Solo needs no mic, so the browser is enough to start |
| Calls | LiveKit Cloud | Voice and video in one room, and each person's audio arrives separately |
| Speech-to-text | Undecided; kept behind one Rust interface | Open source models are being researched, then tested on real learner speech (see Risks) |
| AI | Undecided. Claude Opus 5.6 is the quality benchmark. | We want an open source model we can host. Research is under way. |
| Audio files | S3-compatible storage with automatic expiry | Makes the "how long audio is kept" rule enforceable |

TypeScript types are generated from the Rust ones, so the two sides can't drift apart.

### Why not Rust everywhere?

Dioxus could put the UI in Rust too. But LiveKit's browser SDK is JavaScript, so the hardest screen would be Rust wrapped around JavaScript, and theme experiments would move slower. Rust pays off most in the rules, matching and audio pipeline.

### Why Capacitor over Tauri for the phone app?

Tauri is the Rust option. Capacitor has an official push plugin for iOS and Android, while the Tauri push plugins we found are community-made and young. Reminders matter for streaks and duels. Both wrap the same web app, so this can change later.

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
2. **Talk by invite link, with voice and video.** Two people, one link, a shared mission, a timer, mute, camera on or off, and leave. Each person picks their camera setting before joining and can change it at any time. If the connection drops, video goes before voice does. Recording needs a yes from both, and only audio is recorded.
   *Done when:* two people finish a ten-minute video call on different networks, and the talk carries on when one camera goes off. This is also the tool for the 10–20 guided calls in PLAN.md.
3. **Recap.** After the call, transcribe each person's audio and give each player three private fixes. Each fix becomes a Moment.
   *Done when:* something you fumbled in a call shows up in Solo. **This closes the loop.**
4. **Rescue button.** Hint, then starter phrase, then full sentence. Begin with hints written for each mission, then use the live conversation.
   *Done when:* every rescue becomes a Moment.
5. **Press start.** Matching by language, level and interests during set evening hours. Accounts, 18+ checks, block, report and moderation of both speech and video ship with it, because this is when strangers meet.

Placement, the starter path and streaks fill out the first version after that. Ranked, Elo, duels, the AI third wheel, XP and Boss Battles wait, as PLAN.md has it.

**Why invite links before matching:** matching needs a crowd. An invite link needs one friend, and it tests the same call.

## Risks to settle early

| Risk | What we know | How to settle it |
| --- | --- | --- |
| Speech-to-text tidies up mistakes | Research on learner English finds many systems drop hesitations. Deepgram's filler-word option is English only. | Run 2–3 services on the guided calls and compare with a hand transcript. Hesitation can also be read from gaps between words. |
| Video between strangers | Someone can show something a transcript will never catch, and we don't record video | Choose how to check video before step 5. Until then, video calls are by invite only. |
| Calls on iPhone | Reports about mic access inside app wrappers are mixed | Test mic and camera on a real iPhone during step 2 |
| iPhone reminders | Web push works only after the app is added to the Home Screen (iOS 16.4+) | Fine for early testers; Capacitor fixes it later |
| Claude keeps data for 30 days | Opus 5.6 requires it | Say so in the consent text, or use Opus 5.5 if we need zero retention |
| Rescue hints feel slow | Not measured | Time it in step 4; if it lags, try a smaller Claude model |
| Rust SDK for Claude is in beta | Its interface can change between minor versions | Pin the version and keep it behind one module |

## Rough cost of a ten-minute call

These are estimates, before free allowances.

- **LiveKit:** about $0.06 for two people with video: $0.01 for minutes, $0.02 to record each person's audio, and $0.03 for video data, assuming 1.5 Mbps each way. Voice only is about $0.03.
- **LiveKit's free plan:** covers roughly 220 video calls a month, but its 60 recording minutes run out after 3 recorded calls. Real testing needs the $50 plan (about 30 recorded calls, then the rates above), our own recorder, or self-hosting.
- **Claude recap:** about $0.08 for both players, assuming 5,000 tokens in and 3,000 out.
- **Speech-to-text:** not priced yet; it depends on the test above.

## Decision for you

**Launch language.** Suggestion: Spanish, since IDEAS.md already uses it. Only the written content depends on this.

## Sources

[LiveKit pricing](https://livekit.com/pricing) · [LiveKit self-hosting](https://docs.livekit.io/transport/self-hosting/) · [LiveKit Rust SDKs](https://github.com/livekit/rust-sdks) · [Capacitor push](https://capacitorjs.com/docs/apis/push-notifications) · [Tauri mobile push plugin](https://github.com/yanqianglu/tauri-plugin-mobile-push) · [Web push on iOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) · [Deepgram filler words](https://developers.deepgram.com/docs/filler-words) · [Learner speech transcription study](https://arxiv.org/html/2506.04076v2) · [SvelteKit docs](https://svelte.dev/docs/kit)
