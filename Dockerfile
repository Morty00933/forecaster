ARG PYTHON_IMAGE=python:3.11-slim-bookworm
FROM ${PYTHON_IMAGE}
WORKDIR /opt/crumb
ENV MPLCONFIGDIR=/tmp/matplotlib OPENBLAS_NUM_THREADS=1 PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*
COPY requirements.txt ./
RUN pip install --only-binary=:all: --no-cache-dir -r requirements.txt && pip check
COPY vendor vendor
COPY bakery bakery
COPY tests tests
USER 12001
CMD ["python", "-m", "bakery", "web", "--listen", "0.0.0.0"]
