from pathlib import Path


def read_whatsapp_txt(file_path: str):
    """
    Read exported WhatsApp chat TXT file.
    Original text ko preserve karta hai.
    """

    path = Path(file_path)

    if not path.exists():
        raise FileNotFoundError("WhatsApp chat file not found")

    if path.suffix.lower() != ".txt":
        raise ValueError("Only WhatsApp TXT files are supported")

    raw_text = path.read_text(
        encoding="utf-8",
        errors="replace"
    )

    if not raw_text.strip():
        raise ValueError("WhatsApp chat file is empty")

    return {
        "source_type": "whatsapp_chat",
        "source_label": path.name,
        "raw_text": raw_text,
        "total_characters": len(raw_text)
    }

