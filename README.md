<p align="center"><img src="assets/logo.png" width="140" alt="Dumps Player logo"></p>

<h1 align="center">Dumps Player</h1>

A modern desktop app for practising certification exams from PDF question banks.

- Import exam PDFs (`QUESTION n / A. B. C. / Answer: X / Explanation:` layout); they are converted once to `.json` in the **Exams** folder next to the app.
- Training and exam modes, randomized question **and answer** order, timer, passing score.
- Interactive drag-and-drop, hotspot and fill-in-the-blank questions. Drag-and-drop questions are built automatically when the PDF's explanation lists the answer (`Item -> Box`).
- Dashboard with streaks, daily goal, activity calendar, score trend and exam readiness.
- Smart review (spaced repetition), flashcards, statistics, achievements, personal notes, read-aloud, `Ctrl+K` command palette.
- **Automatic updates** from GitHub releases. If an exam is in progress, the user is notified and the update installs when the exam is finished.

No exam content is included in this repository.

## Install

Download `DumpsPlayer.exe` from the [latest release](../../releases/latest) and put it in its own folder. That's it: the app updates itself from then on.

## Development

```powershell
pip install pywebview pymupdf pyinstaller
python app/main.py           # run from source
.\build.ps1                  # build DumpsPlayer.exe
.\release.ps1 -Version 2.2.0 -Notes "- What changed"   # publish an update to every PC
```

Progress is stored in `%APPDATA%\DumpsPlayer\state.json` (daily backups in `backups\`).
Optional hand-made answers for picture-only questions: `%APPDATA%\DumpsPlayer\interactive.json` (see `app/interactive_data.py`).

---
© 2026 Giorgos Papameletiou
