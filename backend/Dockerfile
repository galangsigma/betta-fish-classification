# Backend SiCupang — image CPU-only.
#
# Penting: wheel torch default di PyPI untuk Linux membawa CUDA (~2.5 GB).
# Index khusus CPU memotongnya jadi ratusan MB, yang menentukan apakah image
# ini masih bisa di-deploy di tier gratis.
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    # cache timm/torch diarahkan ke folder yang bisa ditulis user non-root
    HF_HOME=/tmp/hf \
    TORCH_HOME=/tmp/torch \
    MPLCONFIGDIR=/tmp/mpl

WORKDIR /app

COPY requirements.txt .
RUN pip install --extra-index-url https://download.pytorch.org/whl/cpu \
    -r requirements.txt

COPY app ./app
COPY models ./models

# Jalan sebagai non-root (Hugging Face Spaces mewajibkan ini).
RUN useradd --create-home --uid 1000 sicupang \
    && chown -R sicupang:sicupang /app
USER sicupang

# Hugging Face Spaces mengarahkan trafik ke port 7860; host lain umumnya
# menyuntik variabel PORT.
ENV PORT=7860
EXPOSE 7860

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT}"]
