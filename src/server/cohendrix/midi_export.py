"""Write a Score back to a Standard MIDI File (FR20, S1-12)."""

from collections import defaultdict
from fractions import Fraction
from io import BytesIO
from math import lcm

import mido
from mido.midifiles.meta import build_meta_message

from cohendrix.schemas.score import MidiEvent, Score

# Fine enough for any DAW; raised when the sketch has positions 480 cannot hold.
_BASE_PPQ = 480
_MAX_PPQ = 0x7FFF


class MidiExportError(ValueError):
    """The Score cannot be written as MIDI; message is user-facing."""


def export_midi(score: Score) -> bytes:
    """Return the Score as a type 0/1 file, with every non-note event kept on import."""
    ppq = _ticks_per_quarter(score)
    sources: list[list[tuple[int, Fraction, mido.Message | mido.MetaMessage]]] = [
        [] for _ in range(score.source_track_count)
    ]
    tracks = {track.id: track for track in score.tracks}
    for note in score.notes:
        track = tracks[note.track_id]
        channel = track.channel - 1
        on = mido.Message("note_on", channel=channel, note=note.pitch, velocity=note.velocity)
        off = mido.Message(
            "note_on" if note.release_as_note_on else "note_off",
            channel=channel,
            note=note.pitch,
            velocity=note.release_velocity,
        )
        sources[track.source_track].append((note.on_index, note.start.fraction(), on))
        sources[track.source_track].append((note.off_index, note.end.fraction(), off))
    for tempo in score.tempo_events:
        change = mido.MetaMessage("set_tempo", tempo=tempo.microseconds_per_quarter)
        sources[tempo.source_track].append((tempo.event_index, tempo.time.fraction(), change))
    for event in score.midi_events:
        sources[event.source_track].append(
            (event.event_index, event.time.fraction(), _message(event))
        )

    midi = mido.MidiFile(type=score.midi_type, ticks_per_beat=ppq)
    for events in sources:
        events.sort(key=lambda item: item[0])
        output = mido.MidiTrack()
        now = 0
        for _, time, message in events:
            tick = round(time * ppq)
            if tick < now:
                raise MidiExportError("The sketch's events are not in time order")
            output.append(message.copy(time=tick - now))
            now = tick
        midi.tracks.append(output)
    data = BytesIO()
    midi.save(file=data)
    return data.getvalue()


def same_music(first: Score, second: Score) -> bool:
    """True if two Scores hold the same events. Note ids and track names may differ.

    Import names notes by their position in the file, so an edited sketch gets
    new ids when it is read back.
    """

    def content(score: Score) -> dict[str, object]:
        data = score.model_dump(exclude={"tracks": True, "notes": {"__all__": {"id"}}})
        groups: dict[str, list[object]] = defaultdict(list)
        for event in data.pop("midi_events"):
            groups[event["source_track"]].append(event)
        return {**data, "midi_events": groups}

    return content(first) == content(second)


def _ticks_per_quarter(score: Score) -> int:
    denominators = {1}
    for note in score.notes:
        denominators |= {note.start.fraction().denominator, note.end.fraction().denominator}
    for event in (*score.tempo_events, *score.midi_events):
        denominators.add(event.time.fraction().denominator)
    exact = lcm(*denominators)
    fine = lcm(exact, _BASE_PPQ)
    if fine <= _MAX_PPQ:
        return fine
    # Export is never blocked (FR20): at worst, positions round to the finest grid.
    return exact if exact <= _MAX_PPQ else _MAX_PPQ


def _message(event: MidiEvent) -> mido.Message | mido.MetaMessage:
    data = bytes.fromhex(event.message_hex)
    try:
        if data[0] == 0xFF:
            return _meta_message(data)
        return mido.Message.from_bytes(data)
    except (ValueError, KeyError, IndexError, TypeError) as error:
        raise MidiExportError(f"The sketch has an invalid {event.type} event") from error


def _meta_message(data: bytes) -> mido.MetaMessage:
    """Decode `FF type length data`. mido's own `from_bytes` fails on data over 127 bytes."""
    position = 2
    while data[position] & 0x80:
        position += 1
    return build_meta_message(data[1], list(data[position + 1 :]))
