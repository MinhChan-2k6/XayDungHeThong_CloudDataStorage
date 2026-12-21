"""Private S3-compatible Garage object store; bucket/key never exposed to browsers."""
from functools import lru_cache
from os import getpid
import boto3
from boto3.exceptions import S3UploadFailedError
from botocore.client import Config as BotocoreConfig
from botocore.exceptions import BotoCoreError, ClientError
from flask import current_app
from app.utils.errors import APIError


def client():
    conf = current_app.config
    needed = ('GARAGE_ENDPOINT', 'GARAGE_BUCKET', 'GARAGE_ACCESS_KEY', 'GARAGE_SECRET_KEY')
    if any(not conf.get(key) for key in needed):
        raise APIError(503, 'SERVICE_UNAVAILABLE', 'Garage chưa được cấu hình.')
    return _client(getpid(), conf['GARAGE_ENDPOINT'], conf['GARAGE_REGION'],
                   conf['GARAGE_ACCESS_KEY'], conf['GARAGE_SECRET_KEY'])


# Reuse HTTP connections within one worker. A new process or credentials get a new client.
@lru_cache(maxsize=2)
def _client(pid, endpoint, region, access_key, secret_key):
    return boto3.client(
        's3', endpoint_url=endpoint, region_name=region,
        aws_access_key_id=access_key, aws_secret_access_key=secret_key,
        config=BotocoreConfig(signature_version='s3v4', s3={'addressing_style': 'path'},
                              connect_timeout=5, retries={'max_attempts': 3, 'mode': 'standard'}),
    )


def upload(key, stream, mime):
    try:
        client().upload_fileobj(stream, current_app.config['GARAGE_BUCKET'], key,
                                ExtraArgs={'ContentType': mime})
    except (BotoCoreError, ClientError, S3UploadFailedError, OSError) as exc:
        current_app.logger.warning('Garage upload error: %s', type(exc).__name__)
        raise APIError(503, 'SERVICE_UNAVAILABLE', 'Không thể lưu tệp lên Garage.') from exc


def stream_object(key):
    try:
        return client().get_object(Bucket=current_app.config['GARAGE_BUCKET'], Key=key)['Body']
    except (BotoCoreError, ClientError, OSError) as exc:
        current_app.logger.warning('Garage download error: %s', type(exc).__name__)
        raise APIError(503, 'SERVICE_UNAVAILABLE', 'Không thể tải tệp từ Garage.') from exc


def delete(key):
    try:
        client().delete_object(Bucket=current_app.config['GARAGE_BUCKET'], Key=key)
    except (BotoCoreError, ClientError, OSError) as exc:
        current_app.logger.warning('Garage delete error: %s', type(exc).__name__)
        raise APIError(503, 'SERVICE_UNAVAILABLE', 'Không thể xóa tệp khỏi Garage.') from exc
