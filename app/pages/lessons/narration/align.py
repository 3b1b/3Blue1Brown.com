# Times each word of narration sentences, by aligning their text to their recorded audio (wav2vec2 forced
# alignment). Run by narrate.py:
#   python align.py <clips.json> <words.json>
# clips.json is [{"audio": path, "speech": text}]. words.json gets, for each clip, [start, end] in seconds of each
# word of its text (split on whitespace), or null for a word with nothing to time (e.g. a dash).
#
# Needs torch, torchaudio, and av. The model downloads on first run (to TORCH_HOME). Results are cached next to
# each clip's audio.

import json
import os
import re
import sys

import av
import numpy as np
import torch
import torchaudio

ONES = (
    "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen "
    "seventeen eighteen nineteen"
).split()
TENS = "_ _ twenty thirty forty fifty sixty seventy eighty ninety".split()
SCALES = [(10**9, "billion"), (10**6, "million"), (1000, "thousand"), (100, "hundred")]

bundle = torchaudio.pipelines.WAV2VEC2_ASR_BASE_960H
# characters model knows, "-" is blank and "|" is space
index = {label: position for position, label in enumerate(bundle.get_labels())}
model = None


def number(value):
    if value < 20:
        return ONES[value]
    if value < 100:
        return TENS[value // 10] + ("" if value % 10 == 0 else f" {ONES[value % 10]}")
    for size, name in SCALES:
        if value >= size:
            rest = "" if value % size == 0 else f" {number(value % size)}"
            return f"{number(value // size)} {name}{rest}"


# audio file as mono samples at model's rate
def read(audio_file):
    resampler = av.AudioResampler(format="flt", layout="mono", rate=bundle.sample_rate)
    with av.open(audio_file) as container:
        frames = [resampled for frame in container.decode(audio=0) for resampled in resampler.resample(frame)]
    frames += resampler.resample(None)
    return np.concatenate([frame.to_ndarray().reshape(-1) for frame in frames])


# word as characters model knows, numbers as said. empty if nothing to say.
def spell(word):
    word = re.sub(r"(?<=\d),(?=\d{3})", "", word)
    word = re.sub(
        r"(\d+)\.(\d+)",
        lambda match: f"{number(int(match[1]))} point {' '.join(ONES[int(digit)] for digit in match[2])}",
        word,
    )
    word = re.sub(r"\d+", lambda match: f" {number(int(match[0]))} ", word)
    return re.sub(r"[^A-Z']+", "|", word.upper()).strip("|")


def align(audio_file, speech):
    global model
    spelled = [spell(word) for word in speech.split()]
    transcript = "|".join(word for word in spelled if word)
    if not transcript:
        return [None] * len(spelled)

    waveform = torch.from_numpy(read(audio_file))[None]
    if model is None:
        model = bundle.get_model()
    with torch.inference_mode():
        emission, _ = model(waveform)
    targets = torch.tensor([[index[char] for char in transcript]], dtype=torch.int32)
    path, scores = torchaudio.functional.forced_align(torch.log_softmax(emission, dim=-1), targets, blank=0)
    # one span per transcript character
    spans = torchaudio.functional.merge_tokens(path[0], scores[0].exp())
    assert len(spans) == len(transcript), (len(spans), len(transcript))
    frame = waveform.size(1) / bundle.sample_rate / emission.size(1)

    times, char = [], 0
    for word in spelled:
        if not word:
            times.append(None)
            continue
        first, last = spans[char], spans[char + len(word) - 1]
        times.append([round(first.start * frame, 3), round(last.end * frame, 3)])
        char += len(word) + 1
    return times


clips_file, words_file = sys.argv[1:3]
with open(clips_file) as file:
    clips = json.load(file)

results = []
for position, clip in enumerate(clips):
    cache = f"{clip['audio']}.words.json"
    if os.path.exists(cache):
        with open(cache) as file:
            results.append(json.load(file))
        continue
    times = align(clip["audio"], clip["speech"])
    with open(f"{cache}.tmp", "w") as file:
        json.dump(times, file)
    os.replace(f"{cache}.tmp", cache)
    results.append(times)
    if (position + 1) % 100 == 0:
        print(f"  {position + 1}/{len(clips)} sentences timed", flush=True)

with open(words_file, "w") as file:
    json.dump(results, file)
