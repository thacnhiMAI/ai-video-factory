FROM python:3.11-slim-bookworm

# Use the latest patch version and ensure all system packages are up to date to reduce vulnerabilities
RUN apt-get update && apt-get dist-upgrade -y && apt-get upgrade -y && apt-get autoremove -y && apt-get clean && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN apt-get update && apt-get install -y --no-install-recommends gcc && \
	pip install --no-cache-dir -r requirements.txt && \
	apt-get purge -y --auto-remove gcc && \
	rm -rf /var/lib/apt/lists/*
COPY . .
# Chạy ứng dụng sẽ được điều khiển bởi docker-compose.yml