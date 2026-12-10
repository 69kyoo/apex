"""Build the showcase music track (loop + tail) and its beat map.

Usage: python build_track.py <src> <out_wav> <out_json>

Structure of the built track (times in seconds):
  pass A   src[g0 .. g24]            plain playback up to the bar-group boundary
  pass B   src[g0 .. g24]            starts at loopAt, same position in the bar grid
  tail     last 4-beat group, twice  starts at tailStart, last 2.5 s exponential fade
Every join is a 30 ms equal-power crossfade. Joins sit in the sustained part of a
beat (never on a drum attack), jumping from "group end + v" to "group start + v", so
the bar grid is preserved; the join offset is picked by waveform correlation and the
beat map is derived from the actual segment layout.
"""
import json
import sys

import librosa
import numpy as np
import soundfile as sf

SR = 44100
XFADE = 0.030
GROUP = 4              # beats per group (one bar)
LOOP_MAX = 15.0        # loopAt <= this (source seconds)
TAIL_FADE = 2.5
TAIL_REPEATS = 2
FADE_FLOOR_DB = -60.0
THR = 4.5


def _grid(src_mono, sr):
    """Beat-track the source, then fit a regular grid g_k = a + k*P."""
    _, bt = librosa.beat.beat_track(y=src_mono, sr=sr, units="time", trim=False)
    bt = np.asarray(bt)
    k = np.arange(len(bt))
    period, a = np.polyfit(k, bt, 1)
    return a, period, bt


def _rms_db_steps(x, w):
    n = len(x) // w
    r = np.sqrt(np.mean(x[: n * w].reshape(n, w) ** 2, axis=1)) + 1e-9
    return 20 * np.log10(r)


def _best_join(m, end_nom, start_nom, sr, h):
    """Find the best place to jump from "A at end_nom + v" to "B at start_nom + v".

    v is searched over the sustained part of the beat (up to ~1.3 s after the
    beat), where the level is steady in both A and B, so the join never lands
    on a drum attack. Candidates need steady 10 ms RMS (+-50 ms) on both sides,
    matching levels, and are ranked by normalised waveform correlation (small
    +-4 ms phase nudge on the B side). Returns (leave_sample, enter_sample, v, d).
    """
    win, w10 = 2 * h, int(0.010 * sr)
    half = int(0.05 * sr)
    best = None
    for v in np.arange(0.0, 1.3, 0.002):
        a_c = int(round((end_nom + v) * sr))
        if a_c + half > len(m):
            break
        steps_a = _rms_db_steps(m[a_c - half:a_c + half], w10)
        if np.abs(np.diff(steps_a)).max() > THR:
            continue
        for d in np.arange(-0.004, 0.0041, 0.0005):
            b_c = int(round((start_nom + v + d) * sr))
            if b_c - half < 0 or b_c + half > len(m):
                continue
            steps_b = _rms_db_steps(m[b_c - half:b_c + half], w10)
            if np.abs(np.diff(steps_b)).max() > THR:
                continue
            A, B = m[a_c - h:a_c + h], m[b_c - h:b_c + h]
            na, nb = np.linalg.norm(A), np.linalg.norm(B)
            if na < 1e-2 or nb < 1e-2 or abs(np.log(na / nb)) > 0.35:  # < ~1.5 dB
                continue
            score = float(A @ B / (na * nb)) - 0.05 * v
            if best is None or score > best[0]:
                best = (score, a_c, b_c, v, d)
    return best


def _assemble(src, segs, sr, h):
    """segs: list of (start_sample, end_sample) in src, played back to back.
    Joins crossfade over 2h samples centred on the nominal boundary."""
    lens = [e - s for s, e in segs]
    starts = np.concatenate([[0], np.cumsum(lens)[:-1]])
    total = int(sum(lens))
    out = np.zeros((total + 2 * h, src.shape[1]))
    ramp = np.linspace(0, np.pi / 2, 2 * h, endpoint=False) + np.pi / 4 / h
    fin, fout = np.sin(ramp), np.cos(ramp)
    for i, ((s, e), t0) in enumerate(zip(segs, starts)):
        lo = s - h if i > 0 else s
        hi = e + h if i < len(segs) - 1 else e
        chunk = src[lo:hi].copy()
        if i > 0:
            chunk[:2 * h] *= fin[:, None]
        if i < len(segs) - 1:
            chunk[-2 * h:] *= fout[:, None]
        pos = int(t0) - (h if i > 0 else 0)
        out[pos:pos + len(chunk)] += chunk
    return out[:total], [int(t) for t in starts[1:]]


def build(src, out_wav, out_json):
    y, _ = librosa.load(src, sr=SR, mono=False)
    y = np.atleast_2d(y)
    if y.shape[0] == 1:
        y = np.vstack([y, y])
    stereo = y.T.copy()
    mono = stereo.mean(axis=1)
    h = int(round(XFADE * SR / 2))

    a, P, _ = _grid(mono, SR)
    n_beats = int((len(mono) / SR - a) / P)
    g = lambda k: a + k * P
    # loopAt: last group start (every 4th beat from the first beat) <= LOOP_MAX
    k_end = max(k for k in range(0, n_beats, GROUP) if g(k) <= LOOP_MAX)
    k_tail = k_end - GROUP

    # joins: A->B maps g_end -> g_0, B->C1 and C1->C2 map g_end -> g_tail
    j1 = _best_join(mono, g(k_end), g(0), SR, h)
    j2 = _best_join(mono, g(k_end), g(k_tail), SR, h)
    if j1 is None or j2 is None:
        raise RuntimeError("no suitable join found")
    _, a_leave, b_enter, v1, d1 = j1
    _, c_leave, c_enter, v2, d2 = j2

    segs = [(0, a_leave), (b_enter, c_leave)]
    for _ in range(TAIL_REPEATS):
        segs.append((c_enter, c_leave))
    out, join_samples = _assemble(stereo, segs, SR, h)
    seams = [t / SR for t in join_samples]

    seg_starts_built = [0] + join_samples
    seg_starts_src = [s for s, _ in segs]

    def built_time(i, src_t):
        return (seg_starts_built[i] + (src_t * SR - seg_starts_src[i])) / SR

    # beat grid on the built track: every source beat is owned by the segment
    # whose play range contains it (joins sit mid-beat, so no beat is cut)
    beats = []
    for i, (s_, e_) in enumerate(segs):
        for k in range(0, n_beats + 1):
            t = g(k) * SR
            if s_ <= t < e_:
                beats.append(built_time(i, g(k)))
    beats = sorted(beats)
    dur = len(out) / SR
    beats = [round(b, 4) for b in beats if b < dur - 0.05]
    loop_at = built_time(0, g(k_end))          # A reaches the group boundary
    tail_start = built_time(1, g(k_end))       # B reaches it again -> outro

    # tail: exponential fade over the last TAIL_FADE seconds, -60 dB at the end
    n_f = int(TAIL_FADE * SR)
    env = 10 ** (np.linspace(0, FADE_FLOOR_DB, n_f) / 20)
    out[-n_f:] *= env[:, None]
    peak = np.abs(out).max()
    if peak > 0.98:
        out *= 0.98 / peak

    sf.write(out_wav, out.astype(np.float32), SR, subtype="PCM_16")

    data = {
        "bpm": round(60.0 / P, 2),
        "duration": round(dur, 4),
        "beats": beats,
        "downbeats": beats[::GROUP],
        "loopAt": round(loop_at, 4),
        "tailStart": round(tail_start, 4),
    }
    with open(out_json, "w") as f:
        json.dump(data, f, indent=1)
        f.write("\n")
    info = dict(data)
    info["seams"] = seams
    info["joins"] = {"AB": (v1, d1 * 1000), "tail": (v2, d2 * 1000)}
    return info


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit("usage: build_track.py <src> <out_wav> <out_json>")
    r = build(*sys.argv[1:])
    print({k: v for k, v in r.items() if k not in ("beats", "downbeats")})
