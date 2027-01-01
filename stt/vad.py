"""Nhận biết có tiếng người trong âm thanh trước khi đưa cho Whisper/PhoWhisper (worker.py gọi).

Whisper bịa ra câu chữ khi chỉ nghe tiếng ồn. Bước này chạy Silero VAD (MIT, chạy tại máy, khoảng 1 MB, CPU) và chỉ cho ghi chữ
khi có tiếng người liền nhau đủ lâu. Trọng số lấy từ tệp safetensors trong gói pip silero-vad, mạng dựng lại bằng torch có sẵn:
không cần onnxruntime (chưa có bản cho Python 3.15), không dùng bản .jit (torch 2.16 đã bỏ torch.jit.load), không import
silero_vad (gói này ép torch về một luồng).
"""
import importlib.util
import os

SR = 16000
WINDOW = 512      # mẫu mỗi khung (32 ms), cỡ cố định của Silero VAD ở 16 kHz
CONTEXT = 64      # mẫu cuối của khung trước, ghép vào đầu khung sau
THRESHOLD = 0.5   # khung có điểm từ mức này trở lên tính là tiếng người
MIN_RUN = 4       # số khung liền nhau tối thiểu (128 ms): ngắn hơn một tiếng như "mua", "xả"


def enough_speech(probs, threshold=THRESHOLD, min_run=MIN_RUN):
    """Có đủ min_run khung liền nhau đạt ngưỡng không. Dừng ngay khi đủ."""
    run = 0
    for p in probs:
        run = run + 1 if p >= threshold else 0
        if run >= min_run:
            return True
    return False


def model_path():
    """Tệp trọng số trong gói silero-vad, tìm mà không import gói."""
    spec = importlib.util.find_spec("silero_vad")
    for d in (spec.submodule_search_locations or []) if spec else []:
        p = os.path.join(d, "data", "silero_vad_16k.safetensors")
        if os.path.exists(p):
            return p
    raise FileNotFoundError("chưa cài gói silero-vad (từ 6.2.3)")


class SpeechGate:
    def __init__(self):
        import torch
        from safetensors.torch import load_file

        w = load_file(model_path())
        self.torch = torch
        self.w = w
        # LSTMCell, không dùng LSTM: torch 2.16 trên Mac Apple Silicon báo "could not create a primitive" (oneDNN) với LSTM.
        self.lstm = torch.nn.LSTMCell(128, 128)
        self.lstm.load_state_dict({k: w[f"lstm_cell.{k}"] for k in ("weight_ih", "weight_hh", "bias_ih", "bias_hh")})

    def probs(self, audio):
        """Điểm tiếng người của từng khung 32 ms; audio là float32 mono 16 kHz trong khoảng -1..1."""
        torch, w, F = self.torch, self.w, self.torch.nn.functional
        with torch.inference_mode():
            x = F.pad(torch.as_tensor(audio, dtype=torch.float32), (CONTEXT, -len(audio) % WINDOW))
            x = x.unfold(0, CONTEXT + WINDOW, WINDOW).unsqueeze(1)          # mọi khung một lượt: [khung, 1, 576]
            x = F.conv1d(F.pad(x, (0, 64), mode="reflect"), w["stft_conv.weight"], stride=128)
            x = (x[:, :129] ** 2 + x[:, 129:] ** 2).sqrt()                  # biên độ phổ
            for name, stride in (("conv1", 1), ("conv2", 2), ("conv3", 2), ("conv4", 1)):
                x = F.conv1d(x, w[name + ".weight"], w[name + ".bias"], stride=stride, padding=1).relu()
            state, hs = None, []
            for v in x.squeeze(-1).split(1):                                # trạng thái nối qua các khung theo thời gian
                state = self.lstm(v, state)
                hs.append(state[0])
            x = F.conv1d(torch.cat(hs).unsqueeze(-1).relu(), w["final_conv.weight"], w["final_conv.bias"]).sigmoid()
            return x.flatten().tolist()

    def has_speech(self, audio):
        return enough_speech(self.probs(audio))
