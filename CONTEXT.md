# EchoShadow

EchoShadow is a browser-based audio practice tool with a waveform player and a large text display. This context captures the product language used around playback and navigation behavior.

## Language

**Anchor**:
A lightweight return point on an audio timeline, created by the user during the current playback session. Anchors are not saved across page reloads or future openings of the same audio file.
_Avoid_: Bookmark, marker, cue point

**Anchor Lane**:
A narrow interaction lane above the waveform where Anchors can be clicked and deleted. Anchor guide lines may extend visually through the waveform, but their interactive hit area stays inside the Anchor Lane so waveform clicks remain available for playback seeking.
_Avoid_: Waveform overlay, region track

**Return to Anchor**:
A playback navigation action that sends the current position to the nearest eligible Anchor, or to the start of the audio when no eligible Anchor exists.
_Avoid_: Return to start, restart, rewind
