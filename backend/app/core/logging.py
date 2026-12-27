"""Logging setup with a redaction filter so secrets never reach log output."""
from __future__ import annotations

import logging
import re

_SECRET_PATTERNS = [
    re.compile(r"(eyJ[a-zA-Z0-9_-]{8,}\.[a-zA-Z0-9_-]{8,}\.[a-zA-Z0-9_-]{8,})"),  # JWTs
    re.compile(r"(AIza[0-9A-Za-z_-]{20,})"),                                       # Google API keys
    re.compile(r"(sb_(secret|publishable)_[0-9A-Za-z_-]{10,})"),                   # Supabase keys
    re.compile(r"(?i)(key=)[^&\s]+"),
]


class RedactSecretsFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        try:
            msg = record.getMessage()
        except Exception:  # pragma: no cover
            return True
        redacted = msg
        for pat in _SECRET_PATTERNS:
            redacted = pat.sub(lambda m: (m.group(1) if m.group(0).lower().startswith("key=") else "") + "[REDACTED]",
                               redacted)
        if redacted != msg:
            record.msg = redacted
            record.args = ()
        return True


def setup_logging(level: str = "INFO") -> None:
    handler = logging.StreamHandler()
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s [%(name)s] %(message)s"))
    handler.addFilter(RedactSecretsFilter())
    root = logging.getLogger()
    root.handlers = [handler]
    root.setLevel(level.upper())
    # Quiet noisy HTTP client logs (they can include URLs with tokens)
    for noisy in ("httpx", "httpcore", "hpack", "google_genai"):
        logging.getLogger(noisy).setLevel(logging.WARNING)
