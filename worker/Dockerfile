# Konteks build: root repo (lihat docker-compose.yml)
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY tools ./tools
COPY worker ./worker
COPY data/manifest ./data/manifest
COPY data/rules ./data/rules
CMD ["python", "-u", "worker/worker.py"]
