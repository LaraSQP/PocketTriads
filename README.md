# Pocket Triads

A web page to learn your way around a four string bass, one triad at a time.

See each major and minor shape on the neck, then play through your own chord progressions, with a drum machine keeping the beat.

**Play it here:** [Pocket Triads](https://larasqp.github.io/PocketTriads/)

## Features

**Bass triads**

- Four string bass in standard tuning (E A D G), 22 frets
- All twelve roots, major and minor
- Sharps or flats
- Optional shape lines from root to third to fifth
- A view of every note on the neck
- A view that finds every place with the same pitch
- Click any note to hear it
- Four views, **Triads**, **Chords**, **Notes** and **Pitches**, picked with the switch or with **Alt+T**, **Alt+C**, **Alt+N** and **Alt+P**
- Press a letter to pick that root, or Shift and a letter for its sharp

**Chord progressions**

- Type chords with their number of bars, such as Cx2 Fx3 Gx2 Cx2 or 2xC 3xF
- Add m for minor, # for sharp and b for flat, a chord alone lasts one bar
- Roman numerals such as Ix2 IVx3 V follow the selected key, upper case is major and lower case is minor
- A count-in, then the neck follows the progression and hints at the next shape
- Play once or loop
- Optional bass notes that walk each shape, root, third, fifth, third, lighting up on the neck
- Turn the chord notes on or off with the speaker button or **Alt+S**
- While stopped, click a chord box to see that chord faintly on the neck, click again to hide it, or use **Shift** with the arrow keys
- Hover the speaker button to set the volume of notes and drums
- Save, rename and delete progressions
- Eight ready-made progressions are included, add your own in `presets.js`
- Export and import a backup file, with or without your practice time

**Practice time**

- A practice clock that adds up the time of each day
- Press **Ctrl+Space** to start or stop it, and **Ctrl+Shift+Space** to reset it to 0:00, the day keeps its total
- A report, opened with the calendar button beside the clock or with **Alt+R**, with totals, averages, streaks and comparisons
- A calendar of every month since you started, newest first, where the days you practiced are lit and show their time. Only the first row shows until you ask for the earlier month
- Export, import, or erase the practice time on its own

**Drum machine**

- One bar of 4/4 in 16 steps
- Kick, snare, hi-hat, open hat ,and tom
- Tempo from 40 to 220 BPM
- Sounds are generated in the browser, so there are no audio files
- Switching a square on plays its drum while the beat is stopped
- Rock beat, metronome, and clear buttons
  
## How to use it

1. Pick a root note, then **Major** or **Minor**
2. Turn **Shape lines** on to see a playable shape
3. Click another root marker (filled circle) to move the shape there
4. Use the left and right arrow keys to move between shapes or between chords in the **Chords** view
5. Click cells in the drum grid to change the beat
6. Type a progression and press Enter
7. Press **Space** to start or stop
8. Press the clock while you practice, then open the report with the calendar button or **Alt+R**, and close it the same way

Shapes start on the E, A or D string. None is shown from the G string or where a shape would run past fret 22.

Use the switch at the top right, or **Alt+T/C/N/P**, to change between **Triads**, **Chords**, **Notes** and **Pitches**. In **Pitches**, hover a note to find the same pitch elsewhere and click to pin it.

Your settings, beat, progressions, and practice time are saved in the browser. Export makes a copy you can keep or move to another computer.

### Practice report

- Weeks start on Sunday
- Averages per week and month count from your first recorded day, days off included, and never divide by less than one week or month
- The comparisons set this week or month against the same number of days of the one before
- The current streak is not broken until a whole day has passed without practice
- Importing keeps the larger time for a day that you already have, so importing a file twice does no harm. It cannot lower or remove a day. Erase removes all of them

## Run it

There is nothing to install or build.

**Play it here:** [Pocket Triads](https://larasqp.github.io/PocketTriads/)

Or download the files into one folder and open `index.html` in a desktop browser.

## License

**Pocket Triads** is released under the [MIT License](LICENSE).

Icons are [Codicons](https://github.com/microsoft/vscode-codicons) by Microsoft, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).