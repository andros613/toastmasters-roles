# 01 — Brief: Toastmasters Timer

## What and why
A web page for whoever holds the **Timer role** at a Toastmasters meeting. Each speaker has a time
window with **green, yellow and red** marks, plus an **END** mark (usually 30 seconds after red) where
they have clearly run over. Today this is done with a phone stopwatch and paper notes; this replaces
both.

## Who it's for
The meeting's timer (you), on a laptop, possibly with the screen turned toward the room.

## What it does
- **Speakers list.** Type in each speaker's name and their green / yellow / red / END times. A **+** button
  adds another speaker at any time during the meeting. Common speech types (Ice Breaker 4/5/6, prepared speech 5/6/7,
  table topics 1/1½/2, evaluation, and others) are ready-made presets, and any speaker's times can be
  changed on the spot.
- **Big timer.** A large clock fills the screen. The whole background turns green, yellow, red at each
  mark, and signals clearly (flashing) once the speaker passes END. The current color is also written
  as a word, so it's readable without relying on color alone.
- **Start / Stop.** The time recorded for each speaker is based on when you click Start and Stop.
- **Notes.** A text box per speaker for your notes.
- **Summary.** A table of every speaker: their target times, how long they actually spoke, and whether
  they were under, within, or over time.
- **Export.** Download the summary and notes as **Markdown** and as **PDF**.
- **Timings from a YAML file.** Times can be set in the web page *or* loaded from a YAML file, and the
  current setup can be saved back out as YAML. The YAML format has a published schema so editors can
  autocomplete and check it. Mistakes in the file are reported clearly, never silently ignored.
- **Saved in the browser.** Everything (speakers, times, notes) survives a page refresh or closing the
  tab, even if the timer was running. A **Clear & start new meeting** button wipes it all, after asking
  you to confirm that all data will be lost.

## Success looks like
- At a real meeting you can run the whole Timer role from this page: add speakers as they come,
  time them, take notes, and hand over a Markdown or PDF report at the end.
- Colors change at exactly the configured marks.
- Refreshing the page mid-speech loses nothing, and the clock is still right.
- Live at **https://andros613.com/toastmasters-timer/**.

## Out of scope (for now)
- Accounts, sharing between devices, or syncing to a server: everything stays in this browser.
- Sounds or vibration alerts.
- A second "audience" window or remote control from a phone.
- Ah-counter, grammarian, or vote-counting roles.
