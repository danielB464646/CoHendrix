"""The likely key of a sketch, to show the producer. Nothing is checked against it.

Compares how long each of the 12 notes sounds with the typical use of each note in the
24 major and minor keys. The key profiles are from Albrecht and Shanahan (2013).
"""

from statistics import correlation

from cohendrix.schemas.base import ContractModel
from cohendrix.schemas.score import Score

# How much each note is used, from the tonic up in semitones.
MAJOR = (0.238, 0.006, 0.111, 0.006, 0.137, 0.094, 0.016, 0.214, 0.009, 0.080, 0.008, 0.081)
MINOR = (0.220, 0.006, 0.104, 0.123, 0.019, 0.103, 0.012, 0.214, 0.062, 0.022, 0.061, 0.052)
MAJOR_NAMES = ["C", "D-flat", "D", "E-flat", "E", "F", "F-sharp", "G", "A-flat", "A", "B-flat", "B"]
MINOR_NAMES = [
    "C",
    "C-sharp",
    "D",
    "E-flat",
    "E",
    "F",
    "F-sharp",
    "G",
    "G-sharp",
    "A",
    "B-flat",
    "B",
]

# One key is shown only when its correlation leads the next one by this much.
CLEAR_LEAD = 0.05
# With fewer different notes than a chord has, any key would be a guess.
FEWEST_NOTES = 3
SHOWN_WHEN_UNCLEAR = 3


class KeyEstimate(ContractModel):
    """Response of `POST /keys`: one key when clear, else the closest ones, best first.

    `keys` is empty when the sketch has too few different notes outside the drums.
    """

    clear: bool
    keys: list[str]


def estimate_key(score: Score) -> KeyEstimate:
    drums = {track.id for track in score.tracks if track.is_drum}
    lengths = [0.0] * 12
    for note in score.notes:
        if note.track_id not in drums:
            lengths[note.pitch % 12] += float(note.end.fraction() - note.start.fraction())
    # With all notes equally long there is no pattern to compare.
    if sum(length > 0 for length in lengths) < FEWEST_NOTES or len(set(lengths)) == 1:
        return KeyEstimate(clear=False, keys=[])

    ranked = sorted(
        (
            (correlation(lengths[tonic:] + lengths[:tonic], profile), f"{names[tonic]} {mode}")
            for profile, names, mode in (
                (MAJOR, MAJOR_NAMES, "major"),
                (MINOR, MINOR_NAMES, "minor"),
            )
            for tonic in range(12)
        ),
        reverse=True,
    )
    clear = ranked[0][0] - ranked[1][0] >= CLEAR_LEAD
    shown = ranked[: 1 if clear else SHOWN_WHEN_UNCLEAR]
    return KeyEstimate(clear=clear, keys=[name for _, name in shown])
