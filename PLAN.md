# Tong: Plan

Press start, talk with someone learning the same language while an AI tutor keeps it moving, then practice the exact moments where you got stuck.

Background and open ideas live in [IDEAS.md](IDEAS.md).

## The loop

**Practice → talk to a person → see where you got stuck → practice that moment → use it in a new conversation.**

## Key decisions

- **Match learners of the same language.** Both players practice the whole time, and there is no need to balance native speakers.
- **The AI is the language expert.** Two learners can't reliably correct each other.
- **The AI helps in casual talks and stays silent in ranked.** Ranked feedback comes after the match.
- **Speech-to-text first.** Accent and pronunciation feedback comes later.
- **Solo stays mic-free.**

## Modes

| Mode | What happens | AI's role |
| --- | --- | --- |
| **Talk** | Press start for a casual live chat around a shared mission | Third wheel, rescue button, recap |
| **Ranked** | 3-minute match, alternating turns, Elo | Silent during play, then referee and coach |
| **Duels** | Voice notes, 12 hours per move | Feedback after the match |
| **[Speaking Puzzles](IDEAS.md#speaking-puzzles)** | Hear a situation and say one reply using a target word or phrase, no partner needed | Check whether the reply uses the phrase naturally and achieves the goal, then explain the result |
| **Solo** | Mic-free practice | Builds exercises from your history |

## AI tutor in Talk

- **Third wheel:** steps in only after a long silence, a drift out of the target language or a misunderstanding.
- **Rescue button:** a hint first, then a starter phrase, then the full sentence. Every rescue becomes a Weak Spot.
- **Recap:** three private fixes per player, which feed the next lesson.

## Mentor

[Mentor](IDEAS.md#mentor) is a proposed paid AI coach available across Tong. It combines what you're looking at with your goals, saved Moments and progress across modes. Ask for an explanation anywhere, or let Mentor suggest a short practice session when it spots a recurring problem.

Test a free preview after a Talk recap. A subscription could cover ongoing personal coaching while everyone keeps basic rescues and recaps. Mentor stays silent during Ranked and waits until a rated puzzle or duel is over to coach you.

## Solo

Duolingo teaches a course. Tong prepares you for a real person and learns from what happened.

- **Second Chance:** return to the moment you froze and choose or type a better reply.
- **Say It Another Way:** the word you need is blocked, so get the meaning across without it.
- **Curveball:** the situation changes and you reply before the clock runs out.
- **Warm-up:** three minutes of prep for an upcoming talk.
- **Weak Spots:** spaced review of misses from lessons and conversations.
- **Boss Battle:** a timed text argument using the chapter's material.

New users start with a placement check and a short starter path.

## Matching and friends

- **Press start:** match on language, then level, then interests. Widen the search as the wait grows.
- **Nobody available:** offer a duel or solo practice.
- **Friends:** if both players tap "talk again," they connect and can schedule sessions with reminders.

## Game layer

- **Streaks:** a daily streak for any practice, plus a weekly count of minutes spoken.
- **XP and levels:** earned in every mode. Levels unlock harder situations.
- **Assist credits:** earned by helping your partner speak.
- **Rank:** Elo and seasons, kept separate from XP.
- **Puzzle Elo** tracks solves and misses separately from Ranked. As it rises, puzzles ask you to handle trickier situations with less help.

## Safety and privacy

- 18+ with age checks and verified accounts
- Leave, block and report in every conversation
- Moderation from the first release
- Clear consent for recording, and clear rules for how long audio is kept

## Build order

1. **Test**
   - [ ] Pick one launch language
   - [ ] Run 10–20 guided calls with hand-assisted recaps
   - [ ] Check whether people want a second call
   - [ ] Check whether speech-to-text keeps learners' mistakes instead of cleaning them up
2. **First version**
   - [ ] Voice-only Talk with press start, during set evening hours
   - [ ] Rescue button and recap
   - [ ] Placement check, starter path, Second Chance and Weak Spots
   - [ ] Streaks
   - [ ] Safety and privacy basics
3. **Return**
   - [ ] Friends and scheduled sessions, with warm-ups
   - [ ] AI third wheel
   - [ ] Duels
   - [ ] Full solo path, XP, levels and assist credits
4. **Compete**
   - [ ] Ranked, Elo and seasons
   - [ ] Boss Battles
5. **Later**
   - [ ] Accent and pronunciation feedback
   - [ ] Squads, trending slang and more languages

## How we'll know it's working

- **Weekly Active Speakers:** people who complete at least one Talk, duel or ranked match in a week.
- **Does the lesson travel?** How often a missed phrase is later used correctly without a hint.
- **Do people return?** How many come back for a second conversation.

## Open questions

- Which language launches first?
- Should ranked move ahead of step 3? It is central to IDEAS.md, but it needs more players and a judge people trust.
- What makes a win fair when the audio or transcript is uncertain?
- Which kinds of help would make Mentor worth subscribing to, and how much should the free preview include?
