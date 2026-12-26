# Sound credits

All sounds come from [Pixabay](https://pixabay.com/sound-effects/) and are used
under the [Pixabay Content License](https://pixabay.com/service/license-summary/):
free to use and modify, attribution not required (credited here anyway). It
doesn't allow selling or redistributing the files on their own, unchanged; here
they're part of the game.

Each file is the original download, renamed and trimmed (see below). "Artist"
is the original creator, when Pixabay lists one separately from the uploader.

| File | Used for | Title | Uploader | Artist | Page |
| --- | --- | --- | --- | --- | --- |
| `buzzer.mp3` | Turn timer runs out | Wrong | freesound_community | TheBuilder15 (Freesound) | [wrong-47985](https://pixabay.com/sound-effects/wrong-47985/) |
| `celebration.mp3` | Final scores, one winner | Tada Fanfare A | freesound_community | plasterbrain (Freesound) | [tada-fanfare-a-6313](https://pixabay.com/sound-effects/tada-fanfare-a-6313/) |
| `quit.mp3` | Quit | UI Close SFX | LitUpSubway | | [ui-close-sfx-513359](https://pixabay.com/sound-effects/ui-close-sfx-513359/) |
| `round.mp3` | Round complete | Bell | freesound_community | SamsterBirdies (Freesound) | [bell-98033](https://pixabay.com/sound-effects/bell-98033/) |
| `skip.mp3` | Prompt skipped | Quick Whoosh Transition Sound | biww | | [quick-whoosh-transition-sound-561929](https://pixabay.com/sound-effects/quick-whoosh-transition-sound-561929/) |
| `tap.mp3` | Action buttons | bubble_pop_1 | u_o8xh7gwsrj | | [bubble-pop-1-476367](https://pixabay.com/sound-effects/bubble-pop-1-476367/) |
| `tick.mp3` | Turn start, last seconds | back tick | freesound_community | Alexsani (Freesound) | [back-tick-107822](https://pixabay.com/sound-effects/back-tick-107822/) |
| `tie.mp3` | Final scores, a tie | Clapping | freesound_community | cloe.king (Freesound) | [clapping-6474](https://pixabay.com/sound-effects/clapping-6474/) |
| `bump.mp3` | Skipping the last prompt, which isn't allowed | Thump | freesound_community | Macif (Freesound) | [thump-105302](https://pixabay.com/sound-effects/thump-105302/) |
| `press.mp3` | Small changes: steppers, switches, prompts, the first of two presses | Made from `tap.mp3` (bubble_pop_1, above) | | | |
| `cancel.mp3` | A dialog answered Cancel | Made from `tap.mp3` (bubble_pop_1, above) | | | |
| `win.mp3` | Prompt won | bell1 | u_3ay6aijdt2 | | [bell1-445873](https://pixabay.com/sound-effects/bell1-445873/) |

## Trimming

Every file is cut to the part you can hear, so each sound starts the moment
it's played and the files stay small (665 KB in all before, 151 KB after):

- From 5 ms before the first sample above -50 dBFS, to 30 ms after the last,
  with a 50 ms fade-out so the cut is silent.
- `tie.mp3` keeps only 0.42–4.5 s of the 13.8 s of clapping, fading out over
  its last second: the claps alone, without the room noise before them.
- `bump.mp3` was trimmed earlier, from its first 0.15 s.
- `skip.mp3` was then brightened, as nearly all of the whoosh was below 300 Hz,
  which phone speakers hardly play: the performer heard it, the guessers across
  the room didn't. Its bass is cut and its 2 kHz range raised, then it's made
  louder to a -1 dBFS peak:
  `ffmpeg -i skip.mp3 -af "highpass=f=300:p=2,equalizer=f=2000:t=o:w=2.5:g=10,equalizer=f=5000:t=o:w=1:g=4,volume=11.5dB" -c:a libmp3lame -q:a 2 skip.mp3`.
- `press.mp3` is `tap.mp3` raised in pitch and 6 dB quieter, for a lighter
  pop: `ffmpeg -i tap.mp3 -af "asetrate=44100*1.4,aresample=44100,volume=-6dB" -c:a libmp3lame -q:a 2 press.mp3`.
- `cancel.mp3` is `tap.mp3` lowered in pitch and 3 dB quieter, for a softer
  pop: `ffmpeg -i tap.mp3 -af "asetrate=44100*0.75,aresample=44100,volume=-3dB" -c:a libmp3lame -q:a 2 cancel.mp3`.
- Re-encoded with LAME (`-c:a libmp3lame -q:a 2`), at each file's own sample
  rate and channels. For example, for `win.mp3`:

```sh
ffmpeg -i original.mp3 -af "atrim=start=0.192:end=1.158,asetpts=N/SR/TB,afade=t=out:st=0.916:d=0.05" -c:a libmp3lame -q:a 2 win.mp3
```
