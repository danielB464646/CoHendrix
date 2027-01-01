# MIDI test files

Used by the full-flow test, [`tests/server/test_full_flow.py`](../../server/test_full_flow.py) (S1-13). All of them are synthetic and our own, written by [`scripts/make_midi_fixtures.py`](../../../scripts/make_midi_fixtures.py); none comes from a DAW.

| File | Type | Ticks per quarter | Tracks with notes | Time signature | Special case |
| --- | --- | --- | --- | --- | --- |
| `four-tracks.mid` | 1 | 480 | Bass, Piano, Lead, Drums | 4/4, 8 bars | Drums on channel 10, piano pedal |
| `type-0.mid` | 0 | 96 | One track with two channels | 4/4, 4 bars | Import splits it into bass and drums |
| `overlapping-notes.mid` | 1 | 480 | Keys | 4/4, 4 bars | Chords under a melody, and one pitch started again before it ends |
| `crossing-bar.mid` | 1 | 480 | Pad, Arp | 6/8, 6 bars | Notes held over a bar line, triplets |
| `meter-change.mid` | 1 | 480 | Keys | 4/4, then 3/4 | Import refuses it |
| `not-midi.mid` | – | – | – | – | A text file. Import refuses it |

Files from the customer are added only with the customer's agreement (#16).
