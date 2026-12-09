FROM python:3.11-slim-bookworm
WORKDIR /opt/crumb
ENV OPENBLAS_NUM_THREADS=1 PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY requirements.txt ./
RUN pip install --only-binary=:all: --no-cache-dir -r requirements.txt && pip check
COPY bakery bakery
COPY tests tests
USER 12001
CMD ["python", "-m", "bakery", "web", "--listen", "0.0.0.0"]
