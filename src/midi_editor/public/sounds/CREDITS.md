# Local sampled sound bank

These are instrument sound recordings, not MIDI compositions. No application
code or Tone.js runtime from the sample repositories is used.

## Piano, electric bass, acoustic guitar

Selected samples from **tonejs-instruments**, Nicholaus P. Brosowsky:
https://github.com/nbrosowsky/tonejs-instruments

Pinned source revision: `622c2f1c32c8cfce4158ddc3eb26e518ddef37e5`.
The repository explicitly licenses its samples under **Creative Commons
Attribution 3.0 Unported (CC BY 3.0)**:
https://creativecommons.org/licenses/by/3.0/

License declaration:
https://github.com/nbrosowsky/tonejs-instruments/blob/622c2f1c32c8cfce4158ddc3eb26e518ddef37e5/LICENSE.md

Source provenance supplied by that project: piano from VSCO Community Edition,
bass-electric from Karoryfer, guitar-acoustic from University of Iowa.
Source details:
https://github.com/nbrosowsky/tonejs-instruments/blob/622c2f1c32c8cfce4158ddc3eb26e518ddef37e5/sample-source-info.txt

The upstream author edited these samples for consistency. CoHendrix retains
the selected MP3 bytes unchanged, and at playback applies level scaling,
pitch shifting between sampled notes, velocity scaling, and release envelopes.
This attribution must accompany redistribution. No author endorses CoHendrix.

## Electronic drums

Selected original **Roland TR-808 Rhythm Composer Sound Sample Set** recordings
by **Michael Fischer / Technopolis**, distributed in
https://github.com/tidalcycles/sounds-tr808-fischer

Pinned revision: `85fbecf1bec32553395625ea659e2a56dfd7c0e1`.
The repository's license is **CC0 1.0 Universal**:
https://creativecommons.org/publicdomain/zero/1.0/

License declaration:
https://github.com/tidalcycles/sounds-tr808-fischer/blob/85fbecf1bec32553395625ea659e2a56dfd7c0e1/LICENSE

Selected WAV bytes are unchanged. Playback levels and MIDI note mappings are
adapted. The kit is electronic, not an acoustic rock/jazz kit. Alternate
articulations map to the nearest available kit voice; unsupported percussion
uses the nearest sampled drum, not authentic General MIDI coverage.

## Scope and reproducibility

`manifest.json` records exact source URLs, licenses, sizes, and SHA-256 values.
Only explicitly listed files are served to the browser. At runtime all sound
requests go to the local editor server, not GitHub or another CDN.
Run `node scripts\fetch-sounds.ts` from the editor directory to restore missing
assets using the pinned source URLs. Do not bypass blocked downloads.

Sampled sounds improve the demo timbre, but do not guarantee realism, subjective
quality, originality, or instrument-library fidelity. The original Basic synth
mode remains available explicitly. No silent fallback occurs if assets fail.
