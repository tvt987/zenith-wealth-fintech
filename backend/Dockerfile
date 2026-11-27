# syntax=docker/dockerfile:1.7

FROM python:3.12-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

RUN groupadd --system zenith && useradd --system --gid zenith zenith

COPY requirements.txt ./
RUN pip install --upgrade pip && pip install -r requirements.txt

COPY zenith_api ./zenith_api
COPY tests ./tests

RUN chown -R zenith:zenith /app
USER zenith

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=3)" || exit 1

CMD ["uvicorn", "zenith_api.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2"]
