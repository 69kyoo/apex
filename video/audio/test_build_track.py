import json
import os
import sys

import numpy as np
import pytest
import soundfile as sf

sys.path.insert(0, os.path.dirname(__file__))
from build_track import build  # noqa: E402

SRC = os.environ.get(
    "APEX_MUSIC_SRC",
    "/root/.claude/uploads/ed43f11a-d470-5631-8e9c-a4e2940406d7/3e787271-zene_2.mp3",
)


@pytest.fixture(scope="module")
def built(tmp_path_factory):
    d = tmp_path_factory.mktemp("track")
    wav, js = str(d / "music.wav"), str(d / "beats.json")
    info = build(SRC, wav, js)
    y, sr = sf.read(wav, always_2d=True)
    with open(js) as f:
        data = json.load(f)
    return info, data, y, sr


def rms_db(x):
    return 20 * np.log10(np.sqrt(np.mean(x**2)) + 1e-9)


def test_duration(built):
    info, data, y, sr = built
    assert 32.0 <= data["duration"] <= 34.0
    assert abs(len(y) / sr - data["duration"]) < 0.01
    assert sr == 44100 and y.shape[1] == 2


def test_bpm(built):
    assert 100 <= built[1]["bpm"] <= 107


def test_beats_monotonic_and_regular(built):
    b = np.array(built[1]["beats"])
    gaps = np.diff(b)
    assert np.all(gaps > 0)
    assert 0.55 <= np.median(gaps) <= 0.61
    assert gaps.min() >= 0.45 and gaps.max() <= 0.70
    assert b[-1] > built[1]["tailStart"] > built[1]["loopAt"]
    assert b[-1] > built[1]["duration"] - 1.5  # beats cover the whole track


def test_downbeats(built):
    d = built[1]
    assert set(d["downbeats"]) <= set(d["beats"])
    assert np.allclose(np.diff(d["downbeats"]), 4 * np.median(np.diff(d["beats"])), atol=0.02)


def test_loop_on_beat(built):
    d = built[1]
    assert min(abs(np.array(d["beats"]) - d["loopAt"])) < 0.01


def test_no_click_at_seam(built):
    info, d, y, sr = built
    m = y.mean(axis=1)
    w = int(0.010 * sr)
    assert info["seams"]
    for seam in info["seams"]:
        c = int(seam * sr)
        lo = c - int(0.05 * sr)
        levels = [rms_db(m[lo + i * w: lo + (i + 1) * w]) for i in range(10)]
        jumps = np.abs(np.diff(levels))
        assert jumps.max() < 6.0, (seam, jumps)


def test_tail_fades(built):
    info, d, y, sr = built
    m = y.mean(axis=1)
    w = int(0.010 * sr)
    peak = max(rms_db(m[i:i + w]) for i in range(0, len(m) - w, w))
    last = rms_db(m[-int(0.2 * sr):])
    assert last <= peak - 30
