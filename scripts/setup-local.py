"""Bootstrap CloudDS local Compose. Also usable manually with Python 3.11+."""
import argparse
import os
from pathlib import Path
import re
import secrets
import tempfile
import tomllib

ROOT = Path(__file__).resolve().parents[1]
ENV = ROOT / "deploy/local/.env"
CONFIG = ROOT / "garage/config/garage.local.toml"
TEMPLATE = CONFIG.with_suffix(".toml.example")
KEYS = ("DB_PASSWORD", "DB_ROOT_PASSWORD", "FLASK_SECRET", "GARAGE_RPC_SECRET",
        "GARAGE_ADMIN_TOKEN", "GARAGE_ACCESS_KEY", "GARAGE_SECRET_KEY")
# Separate volumes: the application never receives the root password or RPC key.
FILES = {
    "mysql/password": "DB_PASSWORD",
    "mysql/root_password": "DB_ROOT_PASSWORD",
    "garage/rpc": "GARAGE_RPC_SECRET",
    "garage/admin": "GARAGE_ADMIN_TOKEN",
    "garage/access": "GARAGE_ACCESS_KEY",
    "garage/secret": "GARAGE_SECRET_KEY",
    "backend/password": "DB_PASSWORD",
    "backend/flask": "FLASK_SECRET",
    "backend/access": "GARAGE_ACCESS_KEY",
    "backend/secret": "GARAGE_SECRET_KEY",
}


def read_env():
    values = {}
    for line in ENV.read_text(encoding="utf-8-sig").splitlines():
        key, sep, value = line.strip().partition("=")
        if sep and key.strip().startswith("CLOUDDS_"):
            value = value.strip()
            if len(value) >= 2 and value[0] in ("'", '"') and value[-1] == value[0]:
                value = value[1:-1]
            values[key.strip()[8:]] = value
    return values


def recover_keys(runtime):
    """Read existing service keys, checking the copies shared by several services."""
    values = {}
    for filename, key in FILES.items():
        path = runtime / filename
        if not path.exists():
            continue
        if not path.is_file() or path.is_symlink():
            raise SystemExit(f"Invalid {filename}. Restore the original deploy/local/.env.")
        value = path.read_text(encoding="utf-8")
        # Restore only values that round-trip safely as a single unquoted dotenv field.
        if not re.fullmatch(r"[A-Za-z0-9_./+=:-]+", value):
            raise SystemExit(f"Cannot restore CLOUDDS_{key} automatically. Copy the original deploy/local/.env.")
        if key in values and values[key] != value:
            raise SystemExit(f"Conflicting copies of CLOUDDS_{key}. Check the Docker volumes before restarting.")
        values[key] = value
    if values or (runtime / "garage/garage.toml").exists():
        missing = [key for key in KEYS if key not in values]
        if missing:
            raise SystemExit("Incomplete configuration volumes. Restore the original deploy/local/.env. "
                             "Missing: " + ", ".join(missing))
    return values


def validate_keys(values):
    for key in KEYS:
        value = values.get(key, "")
        if not value or "\x00" in value:
            raise SystemExit(f"Missing CLOUDDS_{key} in deploy/local/.env. Restore the original values.")
    for key in ("DB_PASSWORD", "DB_ROOT_PASSWORD", "GARAGE_RPC_SECRET"):
        if not re.fullmatch(r"[0-9a-fA-F]{64}", values[key]):
            raise SystemExit(f"CLOUDDS_{key} must contain 64 hex characters.")
    if len(values["FLASK_SECRET"]) < 32 or "REPLACE" in values["FLASK_SECRET"]:
        raise SystemExit("Invalid CLOUDDS_FLASK_SECRET.")


def credentials(runtime):
    if ENV.exists():
        values = read_env()
        validate_keys(values)
        return values

    saved = recover_keys(runtime) if runtime else {}
    if saved:
        values = {key: saved[key] for key in KEYS}
    else:
        values = {key: secrets.token_hex(32) for key in KEYS}
        values["GARAGE_ACCESS_KEY"] = "GK" + secrets.token_hex(16)
    validate_keys(values)
    values.update(WEB_PORT="8080", GARAGE_ADMIN_PORT="3904",
                  VNPAY_TMN_CODE="", VNPAY_HASH_SECRET="", VNPAY_RETURN_URL="",
                  VNPAY_PAYMENT_URL="https://sandbox.vnpayment.vn/paymentv2/vpcpay.html")
    with ENV.open("x", encoding="ascii", newline="\n") as out:
        out.write("# Keep this private file with the existing Docker volumes.\n")
        out.writelines(f"CLOUDDS_{key}={value}\n" for key, value in values.items())
    if saved:
        print("Restored MySQL, Flask and Garage keys from Docker volumes to deploy/local/.env. "
              "Reconfigure VNPay and any custom ports if needed.")
    else:
        print("Created deploy/local/.env.")
    return values


def garage_config(runtime):
    # A failed short-form Docker bind mount may have left an empty directory.
    if CONFIG.is_dir():
        try:
            CONFIG.rmdir()  # Only succeeds for an empty directory.
        except OSError:
            raise SystemExit(f"Expected a TOML file, found a non-empty or busy directory: {CONFIG}")
    source = CONFIG
    if not CONFIG.exists():
        previous = runtime / "garage/garage.toml" if runtime else None
        source = previous if previous and previous.is_file() else TEMPLATE
    # Keep a pre-existing standalone TOML intact. Docker uses its own copy.
    config = source.read_text(encoding="utf-8-sig")
    config = re.sub(r"(?m)^[ \t]*(?:rpc_secret|admin_token)(?:_file)?[ \t]*=.*$", "", config)
    parsed = tomllib.loads(config)
    for name in ("metadata_dir", "data_dir", "s3_api", "admin"):
        if name not in parsed:
            raise SystemExit(f"Missing {name} in garage/config/garage.local.toml.")
    if source != CONFIG:
        with CONFIG.open("x", encoding="utf-8", newline="\n") as out:
            out.write(config)
        print("Created garage/config/garage.local.toml.")
    return config


def publish(path, value, mode):
    # Readers see either the complete old file or the complete new file.
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as out:
        tmp = Path(out.name)
        out.write(value.encode("utf-8"))
    try:
        tmp.chmod(mode)
        tmp.replace(path)
    finally:
        tmp.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--runtime", type=Path, help="Docker service volume parent")
    runtime = parser.parse_args().runtime
    os.umask(0o077)
    config = garage_config(runtime)
    values = credentials(runtime)
    if runtime:
        for filename, key in FILES.items():
            path = runtime / filename
            if key in ("DB_PASSWORD", "DB_ROOT_PASSWORD", "GARAGE_RPC_SECRET",
                       "GARAGE_ACCESS_KEY", "GARAGE_SECRET_KEY") and path.exists():
                if path.read_text(encoding="utf-8") != values[key]:
                    raise SystemExit(f"CLOUDDS_{key} differs from existing volumes. Restore deploy/local/.env.")
        for filename, key in FILES.items():
            # The backend runs as an unprivileged user in its own read-only mount.
            mode = 0o444 if filename.startswith(("backend/", "mysql/")) else 0o600
            publish(runtime / filename, values[key], mode)
        publish(runtime / "garage/garage.toml", config, 0o600)
    print("CloudDS local configuration ready.")


if __name__ == "__main__":
    main()
