# MIDI upload fixtures

Small `.mid` files for the `POST /sketches` tests (S1-06). Each one imports to the contract example of the same name in [`tests/fixtures/contracts/`](../../../fixtures/contracts/):

| File | Score |
| --- | --- |
| `drums.mid` | `score-drums.json` |
| `crossing-bar.mid` | `score-crossing-bar.json` |

They were written from `drums_example()` and `crossing_example()` in `tests/server/test_midi_import.py`. If those builders or the contract examples change, regenerate the files.
