"""Cleans text that people typed, before it is used or sent on."""
import unicodedata


def clean_text(text: str) -> str:
    """One line with single spaces, and without control characters or invisible ones that can hide or reorder text."""
    visible = "".join(" " if c.isspace() else c for c in text if c.isspace() or unicodedata.category(c) not in ("Cc", "Cf", "Cs"))
    return " ".join(visible.split())
