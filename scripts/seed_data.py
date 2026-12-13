import boto3

dynamodb = boto3.resource("dynamodb")
table = dynamodb.Table("TableFlowData-dev")

# 1. Restaurant Configuration (F-01)
table.put_item(
    Item={
        "PK": "RESTAURANT#MAIN",
        "SK": "CONFIG",
        "name": "Cafe Lin",
        "openHour": "12:00",
        "closeHour": "23:00",
        "slotDurationMinutes": 90,
    }
)

# 2. Sample Restaurant Tables (F-02, F-09)
sample_tables = [
    {"tableId": "1", "tableNumber": 1, "minSeats": 1, "maxSeats": 2},
    {"tableId": "2", "tableNumber": 2, "minSeats": 1, "maxSeats": 2},
    {"tableId": "3", "tableNumber": 3, "minSeats": 2, "maxSeats": 4},
    {"tableId": "4", "tableNumber": 4, "minSeats": 2, "maxSeats": 4},
    {"tableId": "5", "tableNumber": 5, "minSeats": 4, "maxSeats": 6},
    {"tableId": "6", "tableNumber": 6, "minSeats": 4, "maxSeats": 8},
]

for t in sample_tables:
    table.put_item(
        Item={
            "PK": "RESTAURANT#MAIN",
            "SK": f"TABLE#{t['tableId']}",
            "tableNumber": t["tableNumber"],
            "minSeats": t["minSeats"],
            "maxSeats": t["maxSeats"],
            "isActive": True,
        }
    )

print("Seeded restaurant config and 6 tables into TableFlowData-dev successfully!")