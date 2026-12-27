
import os
import hashlib
import uuid

UPLOAD_DIR = "uploads/evidence"


def calculate_sha256(file_bytes):
    return hashlib.sha256(file_bytes).hexdigest()


def save_evidence_file(file_bytes, original_filename):
    os.makedirs(UPLOAD_DIR, exist_ok=True)

    extension = os.path.splitext(original_filename)[1]

    unique_filename = str(uuid.uuid4()) + extension

    file_path = os.path.join(UPLOAD_DIR, unique_filename)

    with open(file_path, "wb") as file:
        file.write(file_bytes)

    return file_path


def verify_file_integrity(file_path, stored_hash):
    if not os.path.exists(file_path):
        return False

    with open(file_path, "rb") as file:
        file_bytes = file.read()

    current_hash = calculate_sha256(file_bytes)

    return current_hash == stored_hash

