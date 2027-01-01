# Implements: F-02, F-03, F-05, F-06, F-10 (slot, lock and reminder logic shared by the booking and admin Lambdas)
import json
import os
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import boto3
from botocore.exceptions import ClientError

scheduler = boto3.client("scheduler")
ISRAEL_TZ = ZoneInfo("Asia/Jerusalem")
# The last booking of the day starts this long before closing, even if the seating runs past it.
# Keep in step with LAST_BOOKING_MINUTES in frontend/src/lib/slots.ts
LAST_BOOKING_MINUTES = 30


# Implements: F-02, F-03, F-06, F-10
def get_interval_slots(start_time: str, duration_minutes: int = 90, step_minutes: int = 15) -> list[str]:
    """
    עבור '20:00' ו-90 דקות מחזיר:
    ['20:00', '20:15', '20:30', '20:45', '21:00', '21:15']
    """
    start_dt = datetime.strptime(start_time, "%H:%M")
    num_blocks = duration_minutes // step_minutes
    return [
        (start_dt + timedelta(minutes=i * step_minutes)).strftime("%H:%M")
        for i in range(num_blocks)
    ]

# Implements: F-02, F-03, F-06, F-10
def validate_booking_time(date_str: str, time_str: str, open_hour: str, close_hour: str) -> str | None:
    """
    מחזיר הודעת שגיאה אם הזמן לא תקין, או None אם הכל תקין.
    """
    try:
        booking_dt = datetime.strptime(f"{date_str} {time_str}", "%Y-%m-%d %H:%M").replace(tzinfo=ISRAEL_TZ)
    except ValueError:
        return "Invalid date or time format. Expected YYYY-MM-DD and HH:MM"

    # Lock keys are built from these strings, so "9:00" and "09:00" must not both be accepted
    if booking_dt.strftime("%Y-%m-%d %H:%M") != f"{date_str} {time_str}":
        return "Invalid date or time format. Expected YYYY-MM-DD and HH:MM"

    if booking_dt.minute % 15 != 0:
        return "Time slot must be in 15-minute increments (e.g. 20:00, 20:15, 20:30)"

    if booking_dt < datetime.now(ISRAEL_TZ):
        return "Cannot book a reservation in the past"

    open_dt = datetime.strptime(f"{date_str} {open_hour}", "%Y-%m-%d %H:%M").replace(tzinfo=ISRAEL_TZ)
    close_dt = datetime.strptime(f"{date_str} {close_hour}", "%Y-%m-%d %H:%M").replace(tzinfo=ISRAEL_TZ)
    if booking_dt < open_dt or booking_dt + timedelta(minutes=LAST_BOOKING_MINUTES) > close_dt:
        return (
            f"Booking must start within opening hours ({open_hour}-{close_hour}), "
            f"at least {LAST_BOOKING_MINUTES} minutes before closing"
        )

    return None

# Implements: F-05, F-10
def schedule_reminder(reservation_id: str, schedule_name: str, date_str: str, time_slot: str, hours_before: int):
    """Creates the one-time reminder. Never raises: the booking is already committed."""
    reservation_dt = datetime.strptime(f"{date_str} {time_slot}", "%Y-%m-%d %H:%M").replace(tzinfo=ISRAEL_TZ)
    remind_at = reservation_dt.astimezone(timezone.utc) - timedelta(hours=hours_before)

    # Booked too close to the reservation time: the confirmation email is enough
    if remind_at <= datetime.now(timezone.utc):
        return

    try:
        scheduler.create_schedule(
            Name=schedule_name,
            GroupName=os.environ["SCHEDULE_GROUP"],
            ScheduleExpression=f"at({remind_at.strftime('%Y-%m-%dT%H:%M:%S')})",
            ScheduleExpressionTimezone="UTC",
            FlexibleTimeWindow={"Mode": "OFF"},
            ActionAfterCompletion="DELETE",
            Target={
                "Arn": os.environ["REMINDER_FUNCTION_ARN"],
                "RoleArn": os.environ["SCHEDULER_ROLE_ARN"],
                "Input": json.dumps({"reservationId": reservation_id}),
            },
        )
    except Exception as e:
        print(f"Failed to schedule reminder for reservation {reservation_id}: {e!r}")

# Implements: F-05, F-06, F-10
def delete_reminder(schedule_name: str | None):
    """Never raises: the change is already committed."""
    if not schedule_name:
        return
    try:
        scheduler.delete_schedule(Name=schedule_name, GroupName=os.environ["SCHEDULE_GROUP"])
    except ClientError as e:
        # Missing is normal: already fired, or the booking was too close to get a reminder
        if e.response["Error"]["Code"] != "ResourceNotFoundException":
            print(f"Failed to delete reminder {schedule_name}: {e!r}")
    except Exception as e:
        print(f"Failed to delete reminder {schedule_name}: {e!r}")

# Implements: F-06, F-10
def lock_key(restaurant_id: str, date_str: str, slot: str, table_id: str) -> tuple[str, str]:
    return f"LOCK#{restaurant_id}#{date_str}#{slot}", f"TABLE#{table_id}"
