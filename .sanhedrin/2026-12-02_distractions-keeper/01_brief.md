# 01 — Brief: Distractions Keeper / Grammarian

## What and why
A second page next to the Timer for whoever holds the **Grammarian / Distractions Keeper** role (the club
agenda's name for it). In the user's words: "I'll just have a list of the filler words. So... And, you know,
like, basically... And also Word of the Day. And basically for each speaker as they're speaking, you go into
their view and then you can click to increase the number of times you heard these things. And if they're five
or more, it gets highlighted with crutch word."

## Who it's for
A club member doing this role, usually on **their own phone or laptop**, separate from the Timer's device.

## What it does
- **Filler words.** A list of words to listen for: uh, um, so, and, you know, like, basically. The list is
  configurable on the page ("similarly configurable" to the timer): add, remove, rename, reorder.
- **Word of the Day.** Set the word (plus an optional meaning and example sentence, shown at the top) and count
  how often each speaker uses it. Using it is good, so it is highlighted positively.
- **Per-speaker view.** Pick the speaker who is talking; big buttons, one per filler word, each showing its count.
  Tap = +1. Mistaps happen mid-speech, so each word has a small "−" and there is an **Undo last tap**.
- **Crutch words.** When a speaker says a filler word **5 or more** times, that word is highlighted and labeled
  "crutch word" everywhere it appears. The 5 is a setting.
- **Speakers.** Start from the same default meeting agenda as the Timer; add (+ below the selected one), rename,
  reorder and delete speakers.
- **Notes.** Optional free-text notes per speaker (grammar notes, good phrases).
- **Summary.** A table of every speaker's counts, total fillers, Word of the Day uses and crutch words, with
  **Markdown** and **PDF** export.
- **Saved in the browser**, like the Timer: survives a refresh; damaged saved data is reported, never wiped
  silently; **Clear & start new meeting** asks first.

## Success looks like
At a real meeting the Grammarian can run the whole role from a phone: tap counts while each person speaks,
see crutch words light up, and read out or hand over the report at the end.

## Out of scope (for now)
- Setting the filler words or Word of the Day from the Timer's YAML config (follow-up).
- Syncing with the Timer's device; sharing between devices.
- Speech recognition or automatic counting.
