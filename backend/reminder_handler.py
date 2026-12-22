# Implements: F-05 (invoked once per reservation by EventBridge Scheduler)
import os

import boto3

from email_utils import reservation_details, restaurant_name, send_email

table = boto3.resource("dynamodb").Table(os.environ["TABLE_NAME"])


# Implements: F-05
def lambda_handler(event, context):
    reservation_id = event["reservationId"]
    reservation = table.get_item(
        Key={"PK": f"RES#{reservation_id}", "SK": "METADATA"},
        ConsistentRead=True,
    ).get("Item")

    # The reservation may have been cancelled after the reminder was scheduled
    if not reservation or reservation.get("status") != "CONFIRMED" or not reservation.get("customerEmail"):
        print(f"No reminder needed for reservation {reservation_id}")
        return

    reservation["reservationId"] = reservation_id
    name = restaurant_name(table, reservation["restaurantId"])
    send_email(
        reservation["customerEmail"],
        f"Reminder: your reservation at {name}",
        f"Hi {reservation['customerName']},\n\nThis is a reminder of your upcoming reservation.\n\n"
        f"{reservation_details(reservation, name)}",
    )
