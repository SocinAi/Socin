#!/bin/bash
# Cài bộ ghi giọng nói ra chữ (PhoWhisper) cho Socin Studio trên máy trạm (Mac Apple Silicon dùng GPU qua MPS).
# Dùng: bash stt/setup.sh [thư mục workspace, mặc định ~/TestHubWorkspace]
# Sau khi cài: đăng nhập Hugging Face bằng token (đã đồng ý điều khoản ở https://huggingface.co/vinai/PhoWhisper-large):
#   <venv>/bin/hf auth login
# rồi bật "Ghi giọng nói ra chữ" ở trang Máy trạm của Socin Studio.
set -euo pipefail
WS="${1:-$HOME/TestHubWorkspace}"
VENV="$WS/socin-studio/stt/venv"
PY="$(command -v python3.12 || command -v python3.11 || command -v python3)"
command -v ffmpeg >/dev/null || [ -x /opt/homebrew/bin/ffmpeg ] || echo "Cảnh báo: chưa có ffmpeg (brew install ffmpeg)"
mkdir -p "$(dirname "$VENV")"
[ -x "$VENV/bin/python" ] || "$PY" -m venv "$VENV"
"$VENV/bin/python" -m pip install -q -U pip
"$VENV/bin/python" -m pip install -q -U torch numpy "transformers>=4.45" "huggingface_hub>=0.30"
# Nhận biết tiếng người trước khi ghi chữ (stt/vad.py): Silero VAD, MIT, mô hình nằm sẵn trong gói.
"$VENV/bin/python" -m pip install -q -U "silero-vad>=6.2.3,<7"
"$VENV/bin/python" -c "import torch, transformers; print('torch', torch.__version__, '· transformers', transformers.__version__, '· MPS', torch.backends.mps.is_available())"
echo "Đã cài vào $VENV"
echo "Tiếp theo: $VENV/bin/hf auth login (dán token Hugging Face), rồi bật Ghi giọng nói ra chữ ở trang Máy trạm."
