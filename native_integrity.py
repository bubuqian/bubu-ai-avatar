"""Check the setup-managed cache immediately before loading local model code."""

import hashlib
import json
import os
from pathlib import Path


def check_managed_model(kind, folder):
    local = os.environ.get("LOCALAPPDATA")
    if not local:
        return
    managed = Path(local, "AvatarStudio", "Models")
    if not folder.absolute().is_relative_to(managed.absolute()):
        return  # Explicitly configured external models remain user-managed.

    manifest = Path(__file__).with_name("native-model-sources.json")
    for name, size, digest in json.loads(manifest.read_text(encoding="utf-8"))[kind]["files"]:
        path = folder / name
        valid = path.is_file() and path.stat().st_size == size
        # Setup verifies the full safetensors payload. Only hash code, metadata
        # and Python checkpoints here, not gigabytes of tensor data per shot.
        if valid and path.suffix != ".safetensors":
            scheme, expected = digest.split(":", 1)
            if scheme == "blob":
                check = hashlib.sha1(f"blob {size}\0".encode("ascii"))
            elif scheme == "sha256":
                check = hashlib.sha256()
            else:
                raise ValueError("无效的模型校验标记 / Invalid model digest")
            with path.open("rb") as source:
                for chunk in iter(lambda: source.read(1024 * 1024), b""):
                    check.update(chunk)
            valid = check.hexdigest() == expected
        if not valid:
            raise ValueError(f"{name}: 托管模型校验失败，请重新检查配置 / Managed model verification failed; rerun setup.")
