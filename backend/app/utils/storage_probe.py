"""Authenticated S3 readiness check and optional read/write/delete smoke test."""
import argparse
import io
import time
import uuid

from flask import current_app
from app import create_app
from app.services import garage_service


def check_bucket():
    cfg = current_app.config
    # A dedicated timeout keeps readiness checks from hanging indefinitely.
    from botocore.config import Config
    import boto3
    s3 = boto3.client(
        "s3", endpoint_url=cfg["GARAGE_ENDPOINT"],
        region_name=cfg["GARAGE_REGION"],
        aws_access_key_id=cfg["GARAGE_ACCESS_KEY"],
        aws_secret_access_key=cfg["GARAGE_SECRET_KEY"],
        config=Config(signature_version="s3v4", s3={"addressing_style": "path"},
                      connect_timeout=3, read_timeout=5,
                      retries={"total_max_attempts": 1}),
    )
    # list_objects_v2 verifies the key has read permission, not just TCP access.
    s3.list_objects_v2(Bucket=cfg["GARAGE_BUCKET"], MaxKeys=1)


def roundtrip():
    """Test only an isolated random probe object and remove it afterwards."""
    key = "_cloudds_probe/" + uuid.uuid4().hex
    payload = b"CloudDS S3 smoke test"
    try:
        garage_service.upload(key, io.BytesIO(payload), "application/octet-stream")
        data = garage_service.stream_object(key)
        try:
            if data.read() != payload:
                raise RuntimeError("Downloaded bytes differ from uploaded bytes")
        finally:
            data.close()
    finally:
        garage_service.delete(key)
    print("[CloudDS] Garage upload/download/delete OK.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--wait", type=int, default=0)
    parser.add_argument("--roundtrip", action="store_true")
    args = parser.parse_args()
    app = create_app()
    deadline = time.monotonic() + args.wait
    with app.app_context():
        while True:
            try:
                check_bucket()
                break
            except Exception as exc:
                if time.monotonic() >= deadline:
                    # Do not print credentials, headers, or connection strings.
                    raise SystemExit("Garage readiness failed: " + type(exc).__name__) from None
                print("[CloudDS] Garage not ready; retrying...", flush=True)
                time.sleep(3)
        print("[CloudDS] Authenticated Garage bucket access OK.")
        if args.roundtrip:
            roundtrip()


if __name__ == "__main__":
    main()
