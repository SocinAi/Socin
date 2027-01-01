#!/usr/bin/env python3
"""Bộ ghi giọng nói ra chữ của Socin Studio (stt.js gọi, một tiến trình luôn mở).

Vào (stdin, mỗi dòng một JSON): {"id", "wav": đường dẫn WAV 16 kHz mono, "language": "vi"|"en", "prompt": từ cần chờ}
Ra (stdout, mỗi dòng một JSON): {"ready": true, "vad": có bộ nhận biết tiếng người không, ...} khi nạp xong; {"fatal": "..."} khi không nạp được;
{"id", "ok": true, "text", "alternatives", "confidence", "model"} hoặc {"id", "ok": false, "error"}.

Riêng tư: không ghi chữ nghe được ra stderr hay tệp nào; âm thanh chỉ đọc từ tệp tạm do stt.js tạo và xoá.
Model: SOCIN_STT_MODEL (mặc định vinai/PhoWhisper-large, BSD-3, cần đồng ý điều khoản trên Hugging Face và đăng nhập token),
SOCIN_STT_EN_MODEL cho tiếng Anh (rỗng = dùng chính PhoWhisper với language "en"; nạp khi có câu tiếng Anh đầu tiên).
"""
import json
import math
import os
import sys
import time
import wave

SR = 16000
BEAMS = 5


def out(obj):
    sys.stdout.write(json.dumps(obj, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def short(e):
    return (type(e).__name__ + ": " + str(e)).replace("\n", " ")[:240]


def main():
    try:
        import numpy as np
        import torch
        from transformers import GenerationMixin, WhisperForConditionalGeneration, WhisperProcessor
    except Exception as e:  # thiếu thư viện
        out({"fatal": "Thiếu thư viện Python (numpy, torch, transformers): chạy stt/setup.sh. " + short(e)})
        return

    if torch.backends.mps.is_available():
        dev = "mps"
    elif torch.cuda.is_available():
        dev = "cuda"
    else:
        dev = "cpu"
    want = os.environ.get("SOCIN_STT_DTYPE", "")
    dtype = torch.float32 if (dev == "cpu" or want == "float32") else torch.float16
    vi_name = os.environ.get("SOCIN_STT_MODEL") or "vinai/PhoWhisper-large"
    en_name = os.environ.get("SOCIN_STT_EN_MODEL") or ""
    models = {}
    # Bộ nhận biết tiếng người (vad.py). Máy cài từ trước chưa có gói thì vẫn ghi chữ như cũ, Studio nhắc chạy lại stt/setup.sh.
    gate = None
    try:
        from vad import SpeechGate
        gate = SpeechGate()
        gate.has_speech(np.zeros(SR, dtype=np.float32))  # chạy thử: gói hỏng hay khác bản thì biết ngay lúc nạp
    except Exception as e:
        gate = None
        sys.stderr.write("Không có bộ nhận biết tiếng người: " + short(e) + "\n")

    def heard_speech(audio):
        if gate is None:
            return True
        try:
            return gate.has_speech(audio)
        except Exception as e:  # lỗi ở bước phụ không được làm mất câu nói thật
            sys.stderr.write("Bộ nhận biết tiếng người lỗi: " + short(e) + "\n")
            return True

    def load(name):
        if name not in models:
            proc = WhisperProcessor.from_pretrained(name)
            model = WhisperForConditionalGeneration.from_pretrained(name, torch_dtype=dtype).to(dev).eval()
            models[name] = (proc, model)
        return models[name]

    def read_wav(p):
        with wave.open(p, "rb") as w:
            if w.getnchannels() != 1 or w.getsampwidth() != 2 or w.getframerate() != SR:
                raise ValueError("WAV phải là 16 kHz mono 16-bit")
            frames = w.readframes(w.getnframes())
        return np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0

    def prompt_tensor(proc, prompt):
        ids = list(proc.get_prompt_ids(prompt, return_tensors="np"))
        # Whisper chỉ nhận tối đa 448 vị trí cho cả lời nhắc và câu ra: giữ token đầu (<|startofprev|>) + 200 token cuối.
        if len(ids) > 201:
            ids = ids[:1] + ids[-200:]
        return torch.tensor(ids, dtype=torch.long, device=dev)

    def generate(model, feats, kw):
        with torch.inference_mode():
            try:
                return model.generate(feats, **kw)
            except ValueError:
                # model tinh chỉnh không có bảng ngôn ngữ: chạy không ép ngôn ngữ
                kw = {k: v for k, v in kw.items() if k not in ("language", "task")}
                return model.generate(feats, **kw)

    def transcribe(audio, language, prompt):
        name = en_name if (language == "en" and en_name) else vi_name
        proc, model = load(name)
        # Không có tiếng nói (quá ngắn, gần như im lặng, hoặc chỉ có tiếng ồn): trả rỗng, không cho model đoán bừa.
        if audio.size < SR // 4 or float(np.sqrt(np.mean(audio ** 2))) < 0.002 or not heard_speech(audio):
            return {"text": "", "alternatives": [], "confidence": 0.0, "model": name}
        feats = proc(audio, sampling_rate=SR, return_tensors="pt").input_features.to(dev, dtype)
        # Tự dựng tiền tố (lời nhắc + <|startoftranscript|><|vi|><|transcribe|><|notimestamps|>) rồi gọi thẳng
        # GenerationMixin.generate: generate() riêng của Whisper (transformers 5.x) nhân âm thanh theo num_return_sequences
        # và trả 5 bản giống nhau, nên không lấy được 5 cách nghe khác nhau (đo trên Mac Studio: chậm hơn ~4 lần).
        tok = proc.tokenizer
        prefix = prompt_tensor(proc, prompt).tolist() if prompt else []
        for t in ("<|startoftranscript|>", f"<|{language}|>", "<|transcribe|>", "<|notimestamps|>"):
            i = tok.convert_tokens_to_ids(t)
            if i is not None and i != tok.unk_token_id:
                prefix.append(i)
        with torch.inference_mode():
            res = GenerationMixin.generate(model, input_features=feats, decoder_input_ids=torch.tensor([prefix], device=dev),
                                           num_beams=BEAMS, num_return_sequences=BEAMS, return_dict_in_generate=True,
                                           output_scores=True, max_new_tokens=min(160, 440 - len(prefix)))
        scores = getattr(res, "sequences_scores", None)
        clean = [" ".join(t.split()) for t in proc.batch_decode(res.sequences[:, len(prefix):], skip_special_tokens=True)]
        conf = 0.0
        if scores is not None and len(scores):
            conf = float(math.exp(float(scores[0])))  # điểm beam = log xác suất trung bình mỗi token
        alts, seen = [], set()
        for t in clean:
            k = t.lower()
            if t and k not in seen:
                seen.add(k)
                alts.append(t)
        return {"text": clean[0] if clean else "", "alternatives": alts[:BEAMS], "confidence": round(max(0.0, min(1.0, conf)), 3), "model": name}

    try:
        load(vi_name)
        # chạy nóng một lần cho MPS biên dịch sẵn, câu đầu tiên của người dùng không bị chậm
        proc, model = models[vi_name]
        feats = proc(np.zeros(SR, dtype=np.float32), sampling_rate=SR, return_tensors="pt").input_features.to(dev, dtype)
        generate(model, feats, dict(language="vi", task="transcribe", num_beams=1, max_new_tokens=4))
    except Exception as e:
        msg = short(e)
        if any(s in msg for s in ("401", "403", "gated", "restricted", "Unauthorized", "token")):
            msg = f"Chưa tải được {vi_name}: cần đồng ý điều khoản trên Hugging Face và đăng nhập token trên máy này (hf auth login). " + msg
        else:
            msg = f"Chưa nạp được {vi_name}: " + msg
        out({"fatal": msg})
        return

    out({"ready": True, "device": dev, "model": vi_name, "dtype": str(dtype).replace("torch.", ""), "vad": gate is not None})

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        jid = None
        try:
            req = json.loads(line)
            jid = req.get("id")
            lang = "en" if req.get("language") == "en" else "vi"
            t0 = time.time()
            r = transcribe(read_wav(req["wav"]), lang, str(req.get("prompt") or "")[:1000])
            r.update({"id": jid, "ok": True, "ms": int((time.time() - t0) * 1000)})
            out(r)
        except Exception as e:
            out({"id": jid, "ok": False, "error": short(e)})


if __name__ == "__main__":
    main()
