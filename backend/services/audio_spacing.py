"""Pure-Python MP3 spacing helper for inserting quiet intervals between spoken cues."""

import struct

# MPEG-2 (ver=2) Layer III (layer=1) 24,000 Hz Mono:
# 576 samples/frame = 0.024s/frame. 16 kbps -> 48 bytes per silent frame.
MPEG2_FRAME_DURATION_SEC = 576.0 / 24000.0
SILENT_FRAME_24K_16K_MONO = bytes([0xFF, 0xF3, 0x24, 0xC4]) + bytes(44)

_BITRATES_V1_L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0]
_BITRATES_V2_L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0]
_SR_V1 = [44100, 48000, 32000]
_SR_V2 = [22050, 24000, 16000]
_SR_V25 = [11025, 12000, 8000]


def _parse_frame_header(header: bytes) -> tuple[int, int, float, int] | None:
    """Return (frame_len, side_info_len, duration_sec, sample_rate) or None."""
    if len(header) < 4:
        return None
    b0, b1, b2, b3 = header[0], header[1], header[2], header[3]
    if b0 != 0xFF or (b1 & 0xE0) != 0xE0:
        return None
    ver = (b1 >> 3) & 0x03
    layer = (b1 >> 1) & 0x03
    if ver == 1 or layer != 1:  # Only Layer III supported
        return None
    br_idx = (b2 >> 4) & 0x0F
    sr_idx = (b2 >> 2) & 0x03
    pad = (b2 >> 1) & 0x01
    ch = (b3 >> 6) & 0x03
    if br_idx in (0, 15) or sr_idx == 3:
        return None

    if ver == 3:
        bitrate = _BITRATES_V1_L3[br_idx] * 1000
        sr = _SR_V1[sr_idx]
        frame_len = (144 * bitrate) // sr + pad
        samples = 1152
        side_info = 17 if ch == 3 else 32
    else:
        bitrate = _BITRATES_V2_L3[br_idx] * 1000
        sr = _SR_V2[sr_idx] if ver == 2 else _SR_V25[sr_idx]
        frame_len = (72 * bitrate) // sr + pad
        samples = 576
        side_info = 9 if ch == 3 else 17

    if frame_len < 4 + side_info:
        return None
    return frame_len, side_info, samples / sr, sr


def strip_mp3_wrappers(data: bytes) -> tuple[bytes, int, float]:
    """Strip ID3 tags and any Xing/Info VBR header frame; return (raw_frames, frame_count, duration_sec)."""
    start = 0
    end = len(data)
    if end >= 10 and data[:3] == b"ID3":
        sz = (
            ((data[6] & 0x7F) << 21)
            | ((data[7] & 0x7F) << 14)
            | ((data[8] & 0x7F) << 7)
            | (data[9] & 0x7F)
        )
        start = min(end, 10 + sz)
    if end - start >= 128 and data[end - 128 : end - 125] == b"TAG":
        end -= 128

    # Find first valid MPEG Layer III frame sync
    pos = start
    while pos <= end - 4:
        if data[pos] == 0xFF and (data[pos + 1] & 0xE0) == 0xE0:
            if _parse_frame_header(data[pos : pos + 4]) is not None:
                break
        pos += 1

    chunks: list[bytes] = []
    frame_count = 0
    total_duration = 0.0
    first = True

    while pos <= end - 4:
        parsed = _parse_frame_header(data[pos : pos + 4])
        if parsed is None:
            break
        frame_len, side_info, dur, _sr = parsed
        if pos + frame_len > end:
            break
        frame_bytes = data[pos : pos + frame_len]
        if first:
            first = False
            tag_offset = 4 + side_info
            tag = frame_bytes[tag_offset : tag_offset + 4]
            if tag in (b"Xing", b"Info"):
                pos += frame_len
                continue
        chunks.append(frame_bytes)
        frame_count += 1
        total_duration += dur
        pos += frame_len

    return b"".join(chunks), frame_count, total_duration


def build_xing_header_frame(total_frames: int, total_bytes: int) -> bytes:
    """Build a 384-byte MPEG-2 24kHz mono Xing VBR header frame for exact browser duration reporting."""
    # 0xFF 0xF3 0xC4 0xC4 -> ver=2, layer=1, no CRC, 128kbps, 24000Hz, mono -> 384 bytes
    frame = bytearray(384)
    frame[0:4] = bytes([0xFF, 0xF3, 0xC4, 0xC4])
    # Mono MPEG-2 side_info is 9 bytes, so Xing marker starts at byte 13.
    xing_offset = 4 + 9
    frame[xing_offset : xing_offset + 4] = b"Xing"
    frame[xing_offset + 4 : xing_offset + 8] = struct.pack(">I", 0x00000003)  # frames + bytes present
    frame[xing_offset + 8 : xing_offset + 12] = struct.pack(">I", total_frames)
    frame[xing_offset + 12 : xing_offset + 16] = struct.pack(">I", total_bytes)
    return bytes(frame)


def assemble_spaced_meditation_mp3(
    clips: list[bytes],
    target_duration_seconds: int,
) -> bytes:
    """Stitch spoken one-liner MP3 clips with quiet intervals spread across the session."""
    if not clips:
        return b""
    if len(clips) == 1:
        return clips[0]

    parsed_clips: list[tuple[bytes, int, float]] = []
    for clip in clips:
        raw, count, dur = strip_mp3_wrappers(clip)
        if count == 0:
            # Non-MPEG test fixture or unsupported payload fallback
            return b"".join(clips)
        parsed_clips.append((raw, count, dur))

    total_speech_sec = sum(item[2] for item in parsed_clips)
    num_gaps = len(parsed_clips) - 1

    intro_sec = 2.0
    outro_sec = 5.0
    remaining_for_gaps = max(0.0, float(target_duration_seconds) - total_speech_sec - intro_sec - outro_sec)
    if target_duration_seconds >= num_gaps * 60:
        gap_sec = max(60.0, remaining_for_gaps / num_gaps)
    else:
        gap_sec = remaining_for_gaps / num_gaps

    intro_frames = max(0, round(intro_sec / MPEG2_FRAME_DURATION_SEC))
    outro_frames = max(0, round(outro_sec / MPEG2_FRAME_DURATION_SEC))
    gap_frames = max(0, round(gap_sec / MPEG2_FRAME_DURATION_SEC))

    intro_bytes = SILENT_FRAME_24K_16K_MONO * intro_frames
    outro_bytes = SILENT_FRAME_24K_16K_MONO * outro_frames
    gap_bytes = SILENT_FRAME_24K_16K_MONO * gap_frames

    body_parts: list[bytes] = []
    body_frames = 0

    if intro_frames:
        body_parts.append(intro_bytes)
        body_frames += intro_frames

    for idx, (raw, count, _dur) in enumerate(parsed_clips):
        body_parts.append(raw)
        body_frames += count
        if idx < num_gaps and gap_frames:
            body_parts.append(gap_bytes)
            body_frames += gap_frames

    if outro_frames:
        body_parts.append(outro_bytes)
        body_frames += outro_frames

    body_payload = b"".join(body_parts)
    total_frames = body_frames + 1  # Including the Xing header frame itself
    total_bytes = len(body_payload) + 384
    header_frame = build_xing_header_frame(total_frames=total_frames, total_bytes=total_bytes)
    return header_frame + body_payload
