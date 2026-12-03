# Speaks narration sentences with Kokoro text-to-speech and joins them into one mp3. Run by generate.ts:
#   python narrate.py <jobs.json> <out.mp3> <timings.json> <voice> <speed>
# jobs.json is [{"hash", "speech", "pause"}]. timings.json gets, for each job in order, [start, end, words] in ms,
# where words is [start, end] (or null) of each word of its speech, split on whitespace (timed by align.py).
#
# Needs kokoro-onnx, soundfile, numpy, ffmpeg, and Kokoro's model files from
# https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0. Env vars:
#   KOKORO_MODEL      path to kokoro-v1.0.onnx (default ~/.cache/kokoro/kokoro-v1.0.onnx)
#   KOKORO_VOICES     path to voices-v1.0.bin (default ~/.cache/kokoro/voices-v1.0.bin)
#   NARRATION_CACHE   folder to keep each sentence's audio in (default ~/.cache/narration)
#   NARRATION_ALIGN_PYTHON   python to run align.py with, if it needs other packages (default: this one)

import hashlib
import json
import os
import subprocess
import sys
import tempfile

import numpy as np
import soundfile as sf


def setting(name, default):
    return os.path.expanduser(os.environ.get(name, default))


MODEL = setting("KOKORO_MODEL", "~/.cache/kokoro/kokoro-v1.0.onnx")
VOICES = setting("KOKORO_VOICES", "~/.cache/kokoro/voices-v1.0.bin")
CACHE = setting("NARRATION_CACHE", "~/.cache/narration")
ALIGN_PYTHON = setting("NARRATION_ALIGN_PYTHON", sys.executable)
RATE = 24000
# silence before each sentence, so seeking to it never clips its first word
LEAD = 0.1

jobs_file, mp3_file, timings_file, voice, speed = sys.argv[1:6]
with open(jobs_file) as file:
    jobs = json.load(file)
os.makedirs(CACHE, exist_ok=True)

kokoro = None
clips, timings, sources, time, spoken = [], [], [], 0.0, 0
for index, job in enumerate(jobs):
    # cache by everything that affects the audio, so re-recording only speaks changed sentences
    key = hashlib.sha1(f"{voice}|{speed}|{job['speech']}".encode()).hexdigest()
    path = os.path.join(CACHE, f"{key}.flac")
    if not os.path.exists(path):
        if kokoro is None:
            from kokoro_onnx import Kokoro

            kokoro = Kokoro(MODEL, VOICES)
        samples, rate = kokoro.create(job["speech"], voice=voice, speed=float(speed), lang="en-us")
        assert rate == RATE, rate
        sf.write(f"{path}.tmp", samples, RATE, format="FLAC")
        os.replace(f"{path}.tmp", path)
        spoken += 1
    # always from cache, so mp3 comes out the same whether or not sentences were just spoken
    samples, _ = sf.read(path, dtype="float32")

    clip = np.concatenate([np.zeros(int(LEAD * RATE)), samples, np.zeros(int(job["pause"] * RATE))])
    # sentences are back to back, so one's end is the next one's start
    timings.append([round(time * 1000), round((time + len(clip) / RATE) * 1000)])
    time += len(clip) / RATE
    clips.append(clip.astype(np.float32))
    sources.append({"audio": path, "speech": job["speech"]})

    if (index + 1) % 50 == 0:
        print(f"  {index + 1}/{len(jobs)} sentences", flush=True)

with tempfile.NamedTemporaryFile(suffix=".wav") as wav:
    sf.write(wav.name, np.concatenate(clips), RATE)
    # constant bit rate, so seeking to a sentence is exact
    subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-y", "-i", wav.name, "-ac", "1", "-c:a", "libmp3lame", "-b:a", "48k", mp3_file],
        check=True,
    )

# time words of each sentence
with tempfile.TemporaryDirectory() as folder:
    with open(os.path.join(folder, "clips.json"), "w") as file:
        json.dump(sources, file)
    align = os.path.join(os.path.dirname(os.path.abspath(__file__)), "align.py")
    subprocess.run([ALIGN_PYTHON, align, *(os.path.join(folder, name) for name in ["clips.json", "words.json"])], check=True)
    with open(os.path.join(folder, "words.json")) as file:
        words = json.load(file)
for timing, sentence in zip(timings, words):
    # word times are from start of sentence's speech, after its lead silence
    start = timing[0] / 1000 + LEAD
    timing.append([word and [round((start + seconds) * 1000) for seconds in word] for word in sentence])

with open(timings_file, "w") as file:
    json.dump(timings, file)

print(f"  {len(jobs)} sentences ({spoken} new), {time / 60:.1f} min of audio", flush=True)
