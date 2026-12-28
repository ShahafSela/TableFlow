import json
import os
import re
import uuid
from datetime import datetime, timezone
from decimal import Decimal
import boto3
from boto3.dynamodb.conditions import Key
from botocore.exceptions import ClientError
from datetime import timedelta
from zoneinfo import ZoneInfo

dynamodb = boto3.resource("dynamodb")
dynamodb_client = boto3.client("dynamodb")
TABLE_NAME = os.environ["TABLE_NAME"]
table = dynamodb.Table(TABLE_NAME)
scheduler = boto3.client("scheduler")
EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class DecimalEncoder(json.JSONEncoder):
    def default(self, obj):
        if isinstance(obj, Decimal):
            return int(obj) if obj % 1 == 0 else float(obj)
        return super().default(obj)


def _response(status_code: int, body: dict):
    return {
        "statusCode": status_code,
        "headers": {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Headers": "Content-Type,Authorization",
            "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
        },
        "body": json.dumps(body, cls=DecimalEncoder),
    }

ISRAEL_TZ = ZoneInfo("Asia/Jerusalem")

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

def validate_booking_time(date_str: str, time_str: str, open_hour: str, close_hour: str, duration_minutes: int = 90) -> str | None:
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
    if booking_dt < open_dt or (booking_dt + timedelta(minutes=duration_minutes)) > close_dt:
        return f"Booking must fit within opening hours ({open_hour}-{close_hour})"

    return None

def normalize_restaurant_id(raw_id: str | None) -> str:
    return (raw_id).strip().upper()

# Implements: F-05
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


# Implements: F-01
def get_restaurant(query_params: dict):
    restaurant_id = normalize_restaurant_id((query_params or {}).get("restaurantId"))
    item = table.get_item(
        Key={"PK": f"RESTAURANT#{restaurant_id}", "SK": "CONFIG"}
    ).get("Item")

    if not item:
        return _response(404, {"message": f"Restaurant '{restaurant_id}' not found"})

    return _response(200, {"restaurantId": restaurant_id, **item})


# Implements: F-02 (with nearest alternative slots when requested time is full)
def find_alternative_slots(
    restaurant_id: str,
    date_str: str,
    requested_time: str,
    guests: int,
    matching_tables: list[dict],
    open_hour: str,
    close_hour: str,
    duration_minutes: int = 90,
    window_minutes: int = 120,
    max_results: int = 4,
    own_locks: frozenset = frozenset(),
) -> list[dict]:
    req_dt = datetime.strptime(f"{date_str} {requested_time}", "%Y-%m-%d %H:%M").replace(tzinfo=ISRAEL_TZ)
    slot_locks_cache: dict[str, set[str]] = {}

    def get_locked_sks(slot: str) -> set[str]:
        if slot not in slot_locks_cache:
            locks_res = table.query(
                KeyConditionExpression=Key("PK").eq(f"LOCK#{restaurant_id}#{date_str}#{slot}")
            )
            slot_locks_cache[slot] = {
                item["SK"] for item in locks_res.get("Items", []) if (slot, item["SK"]) not in own_locks
            }
        return slot_locks_cache[slot]

    candidates = []
    for offset in range(-window_minutes, window_minutes + 1, 15):
        if offset == 0:
            continue

        candidate_dt = req_dt + timedelta(minutes=offset)
        candidate_time = candidate_dt.strftime("%H:%M")

        # Skip dates that cross midnight or fail opening-hours / past-time checks
        if candidate_dt.strftime("%Y-%m-%d") != date_str:
            continue
        if validate_booking_time(date_str, candidate_time, open_hour, close_hour, duration_minutes):
            continue

        slots = get_interval_slots(candidate_time, duration_minutes=duration_minutes, step_minutes=15)
        locked_sks = set()
        for slot in slots:
            locked_sks.update(get_locked_sks(slot))

        free_tables = [
            {
                "tableId": t["SK"].replace("TABLE#", ""),
                "tableNumber": t.get("tableNumber"),
                "minSeats": t.get("minSeats"),
                "maxSeats": t.get("maxSeats"),
            }
            for t in matching_tables
            if t["SK"] not in locked_sks
        ]

        if free_tables:
            candidates.append({
                "timeSlot": candidate_time,
                "availableTables": free_tables,
                "_diff": abs(offset),
                "_offset": offset,
            })

    # Sort by closest distance to requested_time, then earlier before later
    candidates.sort(key=lambda c: (c["_diff"], c["_offset"]))

    return [
        {
            "timeSlot": c["timeSlot"],
            "availableTables": c["availableTables"],
        }
        for c in candidates[:max_results]
    ]

# Implements: F-06 (slots held by a reservation that is being edited)
def reservation_locks(reservation_id: str | None, restaurant_id: str, date_str: str) -> frozenset:
    if not reservation_id:
        return frozenset()
    item = get_reservation_item(reservation_id)
    if (
        not item
        or item.get("status") != "CONFIRMED"
        or item.get("restaurantId") != restaurant_id
        or item.get("date") != date_str
    ):
        return frozenset()
    return frozenset((slot, f"TABLE#{item['tableId']}") for slot in item.get("lockedSlots", []))


# Implements: F-02, F-06
def get_availability(query_params: dict):
    restaurant_id = normalize_restaurant_id((query_params or {}).get("restaurantId"))
    date_str = (query_params or {}).get("date")
    time_str = (query_params or {}).get("time")
    guests_raw = (query_params or {}).get("guests")

    if not date_str or not time_str or not guests_raw:
        return _response(400, {"message": "Missing required query parameters: date, time, guests"})

    try:
        datetime.strptime(date_str, "%Y-%m-%d")
        datetime.strptime(time_str, "%H:%M")
        guests = int(guests_raw)
        if guests <= 0:
            raise ValueError()
    except ValueError:
        return _response(400, {"message": "Invalid format for date (YYYY-MM-DD), time (HH:MM), or guests"})

    # 1. Fetch restaurant config & validate booking time
    config = table.get_item(
        Key={"PK": f"RESTAURANT#{restaurant_id}", "SK": "CONFIG"}
    ).get("Item")
    if not config:
        return _response(404, {"message": f"Restaurant '{restaurant_id}' not found"})

    duration_minutes = int(config.get("slotDurationMinutes", 90))
    error_msg = validate_booking_time(
        date_str,
        time_str,
        config.get("openHour", "12:00"),
        config.get("closeHour", "23:00"),
        duration_minutes,
    )
    if error_msg:
        return _response(400, {"message": error_msg})

    # 2. Fetch all active tables for this restaurant matching guest count
    tables_res = table.query(
        KeyConditionExpression=Key("PK").eq(f"RESTAURANT#{restaurant_id}") & Key("SK").begins_with("TABLE#")
    )
    matching_tables = [
        t for t in tables_res.get("Items", [])
        if t.get("isActive", True)
        and int(t.get("minSeats", 0)) <= guests <= int(t.get("maxSeats", 0))
    ]

    # 3. Check locks across all 6 slots (scoped to this restaurantId!)
    requested_slots = get_interval_slots(time_str, duration_minutes=duration_minutes, step_minutes=15)
    locked_table_sks = set()
    own_locks = reservation_locks(
        (query_params or {}).get("excludeReservationId"), restaurant_id, date_str
    )

    for slot in requested_slots:
        locks_res = table.query(
            KeyConditionExpression=Key("PK").eq(f"LOCK#{restaurant_id}#{date_str}#{slot}")
        )
        for item in locks_res.get("Items", []):
            if (slot, item["SK"]) not in own_locks:
                locked_table_sks.add(item["SK"])

    # 4. Filter out locked tables
    available_tables = [
        {
            "tableId": t["SK"].replace("TABLE#", ""),
            "tableNumber": t.get("tableNumber"),
            "minSeats": t.get("minSeats"),
            "maxSeats": t.get("maxSeats"),
        }
        for t in matching_tables
        if t["SK"] not in locked_table_sks
    ]

    alternatives = []
    if not available_tables and matching_tables:
        alternatives = find_alternative_slots(
            restaurant_id=restaurant_id,
            date_str=date_str,
            requested_time=time_str,
            guests=guests,
            matching_tables=matching_tables,
            open_hour=config.get("openHour", "12:00"),
            close_hour=config.get("closeHour", "23:00"),
            duration_minutes=duration_minutes,
            own_locks=own_locks,
        )

    return _response(
        200,
        {
            "restaurantId": restaurant_id,
            "date": date_str,
            "time": time_str,
            "guests": guests,
            "availableTables": available_tables,
            "alternatives": alternatives,
        },
    )

# Implements: F-03, F-04, F-05
def create_reservation(event):
    body = json.loads(event.get("body") or "{}")
    claims = event["requestContext"]["authorizer"]["jwt"]["claims"]
    user_id = claims["sub"]
    # Email always comes from the verified JWT claim, never from the client body
    customer_email = claims.get("email", "").strip()
    if not EMAIL_PATTERN.match(customer_email):
        return _response(400, {"message": "Cognito account has no verified email address"})

    # Validate required fields
    required = ["restaurantId", "date", "timeSlot", "tableId", "guests", "customerName", "phone"]
    missing = [f for f in required if not body.get(f)]
    if missing:
        return _response(400, {"message": f"Missing required fields: {', '.join(missing)}"})

    try:
        guests = int(body["guests"])
        if guests <= 0:
            raise ValueError()
    except (ValueError, TypeError):
        return _response(400, {"message": "guests must be a positive integer"})

    restaurant_id = normalize_restaurant_id(body.get("restaurantId"))
    date_str = body["date"]
    time_slot = body["timeSlot"]
    table_id = str(body["tableId"])

    config = table.get_item(
        Key={"PK": f"RESTAURANT#{restaurant_id}", "SK": "CONFIG"}
    ).get("Item")
    if not config:
        return _response(404, {"message": f"Restaurant '{restaurant_id}' not found"})

    duration_minutes = int(config.get("slotDurationMinutes", 90))
    error_msg = validate_booking_time(
        date_str,
        time_slot,
        config.get("openHour", "12:00"),
        config.get("closeHour", "23:00"),
        duration_minutes,
    )
    if error_msg:
        return _response(400, {"message": error_msg})

    # Verify the requested table exists in this restaurant and can seat the party
    table_item = table.get_item(
        Key={"PK": f"RESTAURANT#{restaurant_id}", "SK": f"TABLE#{table_id}"}
    ).get("Item")
    if not table_item:
        return _response(404, {"message": f"Table '{table_id}' not found in restaurant '{restaurant_id}'"})
    if not table_item.get("isActive", True):
        return _response(409, {"message": f"Table '{table_id}' is not available for booking"})
    min_seats = int(table_item.get("minSeats", 0))
    max_seats = int(table_item.get("maxSeats", 0))
    if not (min_seats <= guests <= max_seats):
        return _response(400, {"message": f"Table '{table_id}' seats {min_seats}–{max_seats}, but {guests} guests were requested"})

    reservation_id = str(uuid.uuid4())[:8]
    locked_slots = get_interval_slots(time_slot, duration_minutes=duration_minutes, step_minutes=15)
    schedule_name = f"reminder-{reservation_id}"

    transact_items = [
        {
            "Put": {
                "TableName": TABLE_NAME,
                "Item": {
                    "PK": {"S": f"LOCK#{restaurant_id}#{date_str}#{slot}"},
                    "SK": {"S": f"TABLE#{table_id}"},
                },
                "ConditionExpression": "attribute_not_exists(PK)",
            }
        }
        for slot in locked_slots
    ]

    transact_items.append({
        "Put": {
            "TableName": TABLE_NAME,
            "Item": {
                "PK": {"S": f"RES#{reservation_id}"},
                "SK": {"S": "METADATA"},
                "GSI1PK": {"S": f"DATE#{restaurant_id}#{date_str}"},
                "GSI1SK": {"S": f"SLOT#{time_slot}#RES#{reservation_id}"},
                "GSI2PK": {"S": f"USER#{user_id}"},
                "GSI2SK": {"S": f"DATE#{date_str}#RES#{reservation_id}"},
                "userId": {"S": user_id},
                "createdAt": {"S": datetime.now(timezone.utc).isoformat()},
                "restaurantId": {"S": restaurant_id},
                "customerName": {"S": body["customerName"]},
                "customerEmail": {"S": customer_email},
                "phone": {"S": body["phone"]},
                "scheduleName": {"S": schedule_name},
                "date": {"S": date_str},
                "timeSlot": {"S": time_slot},
                "tableId": {"S": table_id},
                "guests": {"N": str(guests)},
                "status": {"S": "CONFIRMED"},
                "lockedSlots": {"L": [{"S": s} for s in locked_slots]},
            },
        }
    })

    try:
        dynamodb_client.transact_write_items(TransactItems=transact_items)
    except ClientError as e:
        if e.response["Error"]["Code"] == "TransactionCanceledException":
            reasons = e.response.get("CancellationReasons", [])
            if any(r.get("Code") == "ConditionalCheckFailed" for r in reasons[:len(locked_slots)]):
                return _response(409, {"message": "Table is already booked during this time window"})
        raise

    schedule_reminder(
        reservation_id,
        schedule_name,
        date_str,
        time_slot,
        int(config.get("reminderHoursBefore", 3)),
    )

    return _response(
        201,
        {
            "message": "Reservation confirmed",
            "reservationId": reservation_id,
            "restaurantId": restaurant_id,
            "date": date_str,
            "timeSlot": time_slot,
            "tableId": table_id,
            "guests": guests,
        },
    )


# Implements: F-05, F-06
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


# Implements: F-06
def get_reservation_item(reservation_id: str) -> dict | None:
    return table.get_item(
        Key={"PK": f"RES#{reservation_id}", "SK": "METADATA"},
        ConsistentRead=True,
    ).get("Item")


# Implements: F-06, F-07
def is_manager(claims: dict) -> bool:
    # HTTP API passes the groups claim as a string such as "[Managers Customers]"
    groups = claims.get("cognito:groups", "")
    if isinstance(groups, str):
        groups = re.split(r"[\s,]+", groups.strip("[]"))
    return "Managers" in groups


# Implements: F-06
def load_own_reservation(event, reservation_id: str) -> dict | None:
    """Returns the reservation if the caller owns it (or is a manager), else None."""
    claims = event["requestContext"]["authorizer"]["jwt"]["claims"]
    item = get_reservation_item(reservation_id)
    if not item:
        return None
    # GSI2PK identifies the owner on every record, including those made before userId was stored
    if item.get("GSI2PK") != f"USER#{claims['sub']}" and not is_manager(claims):
        return None
    return item


# Implements: F-06
def reservation_view(item: dict) -> dict:
    fields = ("restaurantId", "customerName", "customerEmail", "phone", "date",
              "timeSlot", "tableId", "guests", "status", "createdAt")
    return {
        "reservationId": item["PK"].removeprefix("RES#"),
        "userId": item.get("GSI2PK", "").removeprefix("USER#"),
        **{f: item[f] for f in fields if f in item},
    }


# Implements: F-06
def change_blocker(item: dict) -> str | None:
    """Why the reservation can no longer be modified or cancelled, or None."""
    if item.get("status") != "CONFIRMED":
        return f"Reservation cannot be changed from status {item.get('status')}"
    start = datetime.strptime(f"{item['date']} {item['timeSlot']}", "%Y-%m-%d %H:%M").replace(tzinfo=ISRAEL_TZ)
    if start <= datetime.now(ISRAEL_TZ):
        return "Reservation time has already started"
    return None


# Implements: F-06
def lock_key(restaurant_id: str, date_str: str, slot: str, table_id: str) -> tuple[str, str]:
    return f"LOCK#{restaurant_id}#{date_str}#{slot}", f"TABLE#{table_id}"


# Implements: F-06
def unchanged_since_read(item: dict) -> dict:
    """Condition that fails if the reservation was changed or cancelled after we read it."""
    return {
        "ConditionExpression": "#s = :confirmed AND #d = :old_date AND timeSlot = :old_time AND tableId = :old_table",
        "ExpressionAttributeNames": {"#s": "status", "#d": "date"},
        "ExpressionAttributeValues": {
            ":confirmed": {"S": "CONFIRMED"},
            ":old_date": {"S": item["date"]},
            ":old_time": {"S": item["timeSlot"]},
            ":old_table": {"S": item["tableId"]},
        },
    }


# Implements: F-06
def list_my_reservations(event):
    user_id = event["requestContext"]["authorizer"]["jwt"]["claims"]["sub"]
    query = {
        "IndexName": "UserIndex",
        "KeyConditionExpression": Key("GSI2PK").eq(f"USER#{user_id}"),
    }
    items = []
    while True:
        page = table.query(**query)
        items.extend(page.get("Items", []))
        if "LastEvaluatedKey" not in page:
            break
        query["ExclusiveStartKey"] = page["LastEvaluatedKey"]

    return _response(200, {"reservations": [reservation_view(i) for i in items]})


# Implements: F-06
def get_reservation(event, reservation_id: str):
    item = load_own_reservation(event, reservation_id)
    if not item:
        return _response(404, {"message": "Reservation not found"})
    return _response(200, reservation_view(item))


# Implements: F-05, F-06
def update_reservation(event, reservation_id: str):
    item = load_own_reservation(event, reservation_id)
    if not item:
        return _response(404, {"message": "Reservation not found"})

    try:
        body = json.loads(event.get("body") or "{}")
    except ValueError:
        body = None
    if not isinstance(body, dict):
        return _response(400, {"message": "Request body must be a JSON object"})

    editable = ("date", "timeSlot", "guests", "tableId", "customerName", "phone")
    changes = {f: body[f] for f in editable if f in body}
    if not changes:
        return _response(400, {"message": f"Nothing to update. Editable fields: {', '.join(editable)}"})
    if any(v is None or not str(v).strip() for v in changes.values()):
        return _response(400, {"message": "Updated fields must not be empty"})

    blocker = change_blocker(item)
    if blocker:
        return _response(409, {"message": blocker})

    try:
        guests = int(changes.get("guests", item["guests"]))
        if guests <= 0:
            raise ValueError()
    except (ValueError, TypeError):
        return _response(400, {"message": "guests must be a positive integer"})

    restaurant_id = item["restaurantId"]
    date_str = str(changes.get("date", item["date"]))
    time_slot = str(changes.get("timeSlot", item["timeSlot"]))
    table_id = str(changes.get("tableId", item["tableId"]))
    customer_name = str(changes.get("customerName", item["customerName"]))
    phone = str(changes.get("phone", item["phone"]))

    moved = (date_str, time_slot, table_id) != (item["date"], item["timeSlot"], item["tableId"])
    old_slots = item.get("lockedSlots", [])
    new_slots = old_slots
    config = {}

    if moved:
        config = table.get_item(
            Key={"PK": f"RESTAURANT#{restaurant_id}", "SK": "CONFIG"}
        ).get("Item")
        if not config:
            return _response(404, {"message": f"Restaurant '{restaurant_id}' not found"})
        duration_minutes = int(config.get("slotDurationMinutes", 90))
        error_msg = validate_booking_time(
            date_str,
            time_slot,
            config.get("openHour", "12:00"),
            config.get("closeHour", "23:00"),
            duration_minutes,
        )
        if error_msg:
            return _response(400, {"message": error_msg})
        new_slots = get_interval_slots(time_slot, duration_minutes=duration_minutes, step_minutes=15)

    if moved or guests != int(item["guests"]):
        table_item = table.get_item(
            Key={"PK": f"RESTAURANT#{restaurant_id}", "SK": f"TABLE#{table_id}"}
        ).get("Item")
        if not table_item:
            return _response(404, {"message": f"Table '{table_id}' not found in restaurant '{restaurant_id}'"})
        if moved and not table_item.get("isActive", True):
            return _response(409, {"message": f"Table '{table_id}' is not available for booking"})
        min_seats = int(table_item.get("minSeats", 0))
        max_seats = int(table_item.get("maxSeats", 0))
        if not (min_seats <= guests <= max_seats):
            return _response(400, {"message": f"Table '{table_id}' seats {min_seats}–{max_seats}, but {guests} guests were requested"})

    # A transaction may touch each item once, so locks kept by the new booking are left alone
    old_keys = [lock_key(restaurant_id, item["date"], s, item["tableId"]) for s in old_slots]
    new_keys = [lock_key(restaurant_id, date_str, s, table_id) for s in new_slots]
    added = [k for k in new_keys if k not in old_keys]
    removed = [k for k in old_keys if k not in new_keys]

    transact_items = [
        {
            "Put": {
                "TableName": TABLE_NAME,
                "Item": {"PK": {"S": pk}, "SK": {"S": sk}},
                "ConditionExpression": "attribute_not_exists(PK)",
            }
        }
        for pk, sk in added
    ]
    transact_items += [
        {"Delete": {"TableName": TABLE_NAME, "Key": {"PK": {"S": pk}, "SK": {"S": sk}}}}
        for pk, sk in removed
    ]

    condition = unchanged_since_read(item)
    condition["ExpressionAttributeNames"]["#n"] = "customerName"
    condition["ExpressionAttributeValues"].update({
        ":date": {"S": date_str},
        ":time": {"S": time_slot},
        ":table": {"S": table_id},
        ":guests": {"N": str(guests)},
        ":name": {"S": customer_name},
        ":phone": {"S": phone},
        ":slots": {"L": [{"S": s} for s in new_slots]},
        ":gsi1pk": {"S": f"DATE#{restaurant_id}#{date_str}"},
        ":gsi1sk": {"S": f"SLOT#{time_slot}#RES#{reservation_id}"},
        ":gsi2sk": {"S": f"DATE#{date_str}#RES#{reservation_id}"},
    })
    transact_items.append({
        "Update": {
            "TableName": TABLE_NAME,
            "Key": {"PK": {"S": f"RES#{reservation_id}"}, "SK": {"S": "METADATA"}},
            "UpdateExpression": (
                "SET #d = :date, timeSlot = :time, tableId = :table, guests = :guests, "
                "#n = :name, phone = :phone, lockedSlots = :slots, "
                "GSI1PK = :gsi1pk, GSI1SK = :gsi1sk, GSI2SK = :gsi2sk"
            ),
            **condition,
        }
    })

    try:
        dynamodb_client.transact_write_items(TransactItems=transact_items)
    except ClientError as e:
        if e.response["Error"]["Code"] == "TransactionCanceledException":
            reasons = e.response.get("CancellationReasons", [])
            if any(r.get("Code") == "ConditionalCheckFailed" for r in reasons[:len(added)]):
                return _response(409, {"message": "Table is already booked during this time window"})
            return _response(409, {"message": "Reservation was changed meanwhile, please reload"})
        raise

    if (date_str, time_slot) != (item["date"], item["timeSlot"]):
        schedule_name = item.get("scheduleName") or f"reminder-{reservation_id}"
        delete_reminder(schedule_name)
        schedule_reminder(
            reservation_id,
            schedule_name,
            date_str,
            time_slot,
            int(config.get("reminderHoursBefore", 3)),
        )

    return _response(200, reservation_view({
        **item,
        "date": date_str,
        "timeSlot": time_slot,
        "tableId": table_id,
        "guests": guests,
        "customerName": customer_name,
        "phone": phone,
    }))


# Implements: F-05, F-06
def cancel_reservation(event, reservation_id: str):
    item = load_own_reservation(event, reservation_id)
    if not item:
        return _response(404, {"message": "Reservation not found"})
    blocker = change_blocker(item)
    if blocker:
        return _response(409, {"message": blocker})

    condition = unchanged_since_read(item)
    condition["ExpressionAttributeValues"].update({
        ":cancelled": {"S": "CANCELLED"},
        ":now": {"S": datetime.now(timezone.utc).isoformat()},
    })
    transact_items = [{
        "Update": {
            "TableName": TABLE_NAME,
            "Key": {"PK": {"S": f"RES#{reservation_id}"}, "SK": {"S": "METADATA"}},
            "UpdateExpression": "SET #s = :cancelled, cancelledAt = :now",
            **condition,
        }
    }]
    for slot in item.get("lockedSlots", []):
        pk, sk = lock_key(item["restaurantId"], item["date"], slot, item["tableId"])
        transact_items.append(
            {"Delete": {"TableName": TABLE_NAME, "Key": {"PK": {"S": pk}, "SK": {"S": sk}}}}
        )

    try:
        dynamodb_client.transact_write_items(TransactItems=transact_items)
    except ClientError as e:
        if e.response["Error"]["Code"] == "TransactionCanceledException":
            return _response(409, {"message": "Reservation was changed meanwhile, please reload"})
        raise

    delete_reminder(item.get("scheduleName"))
    return _response(200, {"message": "Reservation cancelled", "reservationId": reservation_id})


# Implements: F-01, F-02, F-03, F-05, F-06
def lambda_handler(event, context):
    http_ctx = event.get("requestContext", {}).get("http", {})
    method = http_ctx.get("method", "")
    path = event.get("rawPath", "")

    if method == "OPTIONS":
        return _response(200, {"message": "OK"})
    if method == "GET" and path == "/restaurant":
        return get_restaurant(event.get("queryStringParameters"))
    if method == "GET" and path == "/availability":
        return get_availability(event.get("queryStringParameters"))
    if method == "POST" and path == "/reservations":
        return create_reservation(event)
    if method == "GET" and path == "/reservations/my":
        return list_my_reservations(event)

    reservation_id = (event.get("pathParameters") or {}).get("reservationId")
    if reservation_id and path.startswith("/reservations/"):
        if method == "GET":
            return get_reservation(event, reservation_id)
        if method == "PUT":
            return update_reservation(event, reservation_id)
        if method == "DELETE":
            return cancel_reservation(event, reservation_id)

    return _response(404, {"message": f"Route {method} {path} not found"})