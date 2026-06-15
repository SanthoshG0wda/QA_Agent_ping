# EchoPeak Monitor

Lightweight uptime pinger that keeps your Render (or any) service awake by sending periodic GET requests.

## Usage

```bash
BACKEND_URL=https://your-service.onrender.com/docs npm start
```

## Docker

```bash
BACKEND_URL=https://your-service.onrender.com/docs docker compose up --build -d
```

## Configuration

| Variable                 | Default  | Description                    |
| ------------------------ | -------- | ------------------------------ |
| `BACKEND_URL`            | —        | URL to ping **(required)**      |
| `CHECK_INTERVAL_MINUTES` | `5`      | Interval between pings          |
| `LOG_LEVEL`              | `info`   | Pino log level                  |
