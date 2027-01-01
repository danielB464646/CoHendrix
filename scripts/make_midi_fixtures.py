"""Write the MIDI test files in `tests/fixtures/midi/` (S1-13). The music is our own.

Run it again only to change a file: `uv run python scripts/make_midi_fixtures.py`.
"""

from pathlib import Path

import mido

FOLDER = Path(__file__).resolve().parents[1] / "tests" / "fixtures" / "midi"
DRUMS = 9  # channel 10

# (start, length, pitch, velocity), times in ticks
Notes = list[tuple[int, int, int, int]]


def add_notes(track: mido.MidiTrack, channel: int, notes: Notes) -> None:
    """Releases come before onsets at the same time, as a DAW writes them."""
    events = []
    for start, length, pitch, velocity in notes:
        on = mido.Message("note_on", channel=channel, note=pitch, velocity=velocity)
        off = mido.Message("note_off", channel=channel, note=pitch, velocity=64)
        events += [(start, 1, on), (start + length, 0, off)]
    now = 0
    for time, _, message in sorted(events, key=lambda event: event[:2]):
        track.append(message.copy(time=time - now))
        now = time


def conductor(midi: mido.MidiFile, beats: int, unit: int, bpm: float) -> None:
    track = midi.add_track("Conductor")
    track.append(mido.MetaMessage("time_signature", numerator=beats, denominator=unit))
    track.append(mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(bpm)))


def four_tracks() -> mido.MidiFile:
    """Eight bars in A minor, like a sketch exported from a DAW."""
    beat = 480
    bar = 4 * beat
    midi = mido.MidiFile(type=1, ticks_per_beat=beat)
    conductor(midi, 4, 4, 120)
    chords = [(45, 57, 60, 64), (41, 57, 60, 65), (48, 55, 60, 64), (43, 55, 59, 62)] * 2
    bass: Notes = []
    piano: Notes = []
    lead: Notes = []
    drums: Notes = []
    for number, (root, *chord) in enumerate(chords):
        start = number * bar
        bass += [(start + i * beat, beat - 40, root + (i == 3) * 7, 96) for i in range(4)]
        piano += [(start, bar - 60, pitch, 70 + i) for i, pitch in enumerate(chord)]
        lead += [(start + i * beat, beat // 2, chord[i % 3] + 12, 80 + i) for i in range(1, 4)]
        drums += [(start + i * beat, 60, 38 if i % 2 else 36, 110) for i in range(4)]
        drums += [(start + i * beat // 2, 60, 42, 60 + i % 2 * 20) for i in range(8)]
    parts = [("Bass", 0, 33, bass), ("Piano", 1, 0, piano), ("Lead", 2, 81, lead)]
    for name, channel, program, notes in [*parts, ("Drums", DRUMS, 0, drums)]:
        track = midi.add_track(name)
        track.append(mido.Message("program_change", channel=channel, program=program))
        if name == "Piano":
            track.append(mido.Message("control_change", channel=channel, control=64, value=127))
        add_notes(track, channel, notes)
    return midi


def type_0() -> mido.MidiFile:
    """One track that holds two channels: bass and drums."""
    beat = 96
    midi = mido.MidiFile(type=0, ticks_per_beat=beat)
    track = midi.add_track("Loop")
    track.append(mido.MetaMessage("time_signature", numerator=4, denominator=4))
    for i in range(16):
        for channel, pitch in ((0, 40 + i % 4), (DRUMS, 38 if i % 2 else 36)):
            track.append(mido.Message("note_on", channel=channel, note=pitch, velocity=90))
        for wait, channel, pitch in ((48, DRUMS, 38 if i % 2 else 36), (48, 0, 40 + i % 4)):
            track.append(mido.Message("note_off", channel=channel, note=pitch, time=wait))
    return midi


def overlapping_notes() -> mido.MidiFile:
    """Held chords under a melody, and the same pitch started again before it ends."""
    beat = 480
    bar = 4 * beat
    midi = mido.MidiFile(type=1, ticks_per_beat=beat)
    conductor(midi, 4, 4, 90)
    notes: Notes = []
    for number in range(4):
        start = number * bar
        notes += [(start, bar - 120, pitch, 64) for pitch in (48, 52, 55)]
        notes += [(start + i * beat, beat + 200, 72 + i, 88) for i in range(3)]
    notes += [(0, 2 * beat, 84, 50), (beat, 2 * beat, 84, 70)]
    add_notes(midi.add_track("Keys"), 0, notes)
    return midi


def crossing_bar() -> mido.MidiFile:
    """6/8, with a pad held over every second bar line, and triplets."""
    beat = 480
    bar = 3 * beat
    midi = mido.MidiFile(type=1, ticks_per_beat=beat)
    conductor(midi, 6, 8, 100)
    pad = [(i * 2 * bar + bar // 2, bar, 60 + i, 75) for i in range(3)]
    add_notes(midi.add_track("Pad"), 0, pad)
    step = beat // 3
    arp = [(i * step, step - 10, 60 + i % 9, 70) for i in range(6 * bar // step)]
    add_notes(midi.add_track("Arp"), 1, arp)
    return midi


def meter_change() -> mido.MidiFile:
    """4/4, then 3/4: one sketch has one time signature, so import refuses it."""
    beat = 480
    midi = mido.MidiFile(type=1, ticks_per_beat=beat)
    track = midi.add_track("Conductor")
    track.append(mido.MetaMessage("time_signature", numerator=4, denominator=4))
    track.append(mido.MetaMessage("time_signature", numerator=3, denominator=4, time=4 * beat))
    add_notes(midi.add_track("Keys"), 0, [(i * beat, beat, 60, 80) for i in range(7)])
    return midi


if __name__ == "__main__":
    FOLDER.mkdir(parents=True, exist_ok=True)
    for name, midi in {
        "four-tracks": four_tracks(),
        "type-0": type_0(),
        "overlapping-notes": overlapping_notes(),
        "crossing-bar": crossing_bar(),
        "meter-change": meter_change(),
    }.items():
        midi.save(FOLDER / f"{name}.mid")
    (FOLDER / "not-midi.mid").write_bytes(b"This is a text file with the wrong extension.\n")
