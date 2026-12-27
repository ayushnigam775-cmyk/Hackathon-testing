
from pathlib import Path

ALLOWED_EXTENSIONS = {
    ".pdf",
    ".txt",
    ".png",
    ".jpg",
    ".jpeg",
    ".docx"
}

MAX_FILE_SIZE = 10 * 1024 * 1024


def validate_file(filename, file_size):
    extension = Path(filename).suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        return False, "File type not supported"

    if file_size > MAX_FILE_SIZE:
        return False, "File size exceeds 10 MB limit"

    if file_size <= 0:
        return False, "File is empty"

    return True, "File is valid"

