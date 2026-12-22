# Implements: F-04, F-05 (shared SES helpers for the notification and reminder workers)
import os

import boto3

ses = boto3.client("sesv2")


# Implements: F-04, F-05
def send_email(to_address: str, subject: str, body: str):
    ses.send_email(
        FromEmailAddress=os.environ["SENDER_EMAIL"],
        Destination={"ToAddresses": [to_address]},
        Content={
            "Simple": {
                "Subject": {"Data": subject, "Charset": "UTF-8"},
                "Body": {"Text": {"Data": body, "Charset": "UTF-8"}},
            }
        },
    )


# Implements: F-04, F-05
def restaurant_name(table, restaurant_id: str) -> str:
    item = table.get_item(
        Key={"PK": f"RESTAURANT#{restaurant_id}", "SK": "CONFIG"}
    ).get("Item")
    return (item or {}).get("name", restaurant_id)


# Implements: F-04, F-05
def reservation_details(reservation: dict, name: str) -> str:
    return (
        f"Restaurant: {name}\n"
        f"Date: {reservation['date']}\n"
        f"Time: {reservation['timeSlot']}\n"
        f"Guests: {reservation['guests']}\n"
        f"Reservation ID: {reservation['reservationId']}\n\n"
        "Sign in to TableFlow to view or manage your reservations."
    )
