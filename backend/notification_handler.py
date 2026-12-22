# Implements: F-04 (confirmation email, plus change/cancellation emails from the same stream)
import os

import boto3
from boto3.dynamodb.types import TypeDeserializer

from email_utils import reservation_details, restaurant_name, send_email

table = boto3.resource("dynamodb").Table(os.environ["TABLE_NAME"])
deserializer = TypeDeserializer()

CHANGE_FIELDS = ("date", "timeSlot", "guests", "tableId")


# Implements: F-04
def _image(record: dict, key: str) -> dict:
    raw = record["dynamodb"].get(key, {})
    return {k: deserializer.deserialize(v) for k, v in raw.items()}


# Implements: F-04
def classify(record: dict) -> str | None:
    """Returns the subject prefix for the email to send, or None to send nothing."""
    new = _image(record, "NewImage")
    if record["eventName"] == "INSERT":
        return "Reservation confirmed"
    if record["eventName"] != "MODIFY":
        return None
    old = _image(record, "OldImage")
    if new.get("status") == "CANCELLED" and old.get("status") != "CANCELLED":
        return "Reservation cancelled"
    if new.get("status") == "CONFIRMED" and any(old.get(f) != new.get(f) for f in CHANGE_FIELDS):
        return "Reservation updated"
    return None


# Implements: F-04
def process_record(record: dict):
    keys = _image(record, "Keys")
    if not keys["PK"].startswith("RES#"):
        return

    subject = classify(record)
    if not subject:
        return

    reservation = _image(record, "NewImage")
    reservation["reservationId"] = keys["PK"].removeprefix("RES#")
    email = reservation.get("customerEmail")
    if not email:
        print(f"No customerEmail on reservation {reservation['reservationId']}, skipping")
        return

    name = restaurant_name(table, reservation["restaurantId"])
    send_email(
        email,
        f"{subject} - {name}",
        f"Hi {reservation['customerName']},\n\n{subject}.\n\n{reservation_details(reservation, name)}",
    )


# Implements: F-04
def lambda_handler(event, context):
    for record in event.get("Records", []):
        try:
            process_record(record)
        except Exception as e:
            sequence_number = record["dynamodb"]["SequenceNumber"]
            print(f"Failed to process stream record {sequence_number}: {e!r}")
            # Retry from this record onwards, so earlier emails are not sent twice
            return {"batchItemFailures": [{"itemIdentifier": sequence_number}]}
    return {"batchItemFailures": []}
