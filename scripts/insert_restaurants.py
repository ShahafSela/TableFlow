import os
import boto3

REGION = os.environ.get("AWS_REGION", "eu-north-1")
TABLE_NAME = os.environ.get("TABLE_NAME", "TableFlowData-dev")

dynamodb = boto3.resource("dynamodb", region_name=REGION)
table = dynamodb.Table(TABLE_NAME)

RESTAURANTS = [
    {
        "restaurantId": "BSTLV",
        "name": "Burger Saloon Tel Aviv",
        "openHour": "12:00",
        "closeHour": "23:30",
        "slotDurationMinutes": 90,
        "tables": [
            {"tableId": "1", "tableNumber": 1, "minSeats": 2, "maxSeats": 2, "isActive": True},
            {"tableId": "2", "tableNumber": 2, "minSeats": 2, "maxSeats": 4, "isActive": True},
            {"tableId": "3", "tableNumber": 3, "minSeats": 4, "maxSeats": 6, "isActive": True},
            {"tableId": "4", "tableNumber": 4, "minSeats": 6, "maxSeats": 8, "isActive": True},
        ],
    },
    {
        "restaurantId": "BSH",
        "name": "Burger Saloon Haifa",
        "openHour": "11:00",
        "closeHour": "22:30",
        "slotDurationMinutes": 90,
        "tables": [
            {"tableId": "1", "tableNumber": 1, "minSeats": 2, "maxSeats": 2, "isActive": True},
            {"tableId": "2", "tableNumber": 2, "minSeats": 2, "maxSeats": 4, "isActive": True},
            {"tableId": "3", "tableNumber": 3, "minSeats": 4, "maxSeats": 4, "isActive": True},
            {"tableId": "4", "tableNumber": 4, "minSeats": 4, "maxSeats": 6, "isActive": True},
            {"tableId": "5", "tableNumber": 5, "minSeats": 2, "maxSeats": 4, "isActive": False},  # not active for tests
        ],
    },
]


def seed():
    for rest in RESTAURANTS:
        rid = rest["restaurantId"]

        # 1. Restaurant config
        table.put_item(
            Item={
                "PK": f"RESTAURANT#{rid}",
                "SK": "CONFIG",
                "name": rest["name"],
                "openHour": rest["openHour"],
                "closeHour": rest["closeHour"],
                "slotDurationMinutes": rest["slotDurationMinutes"],
            }
        )
        print(f"Seeded CONFIG for RESTAURANT#{rid} ({rest['name']})")

        # 2. Restaurant tables
        for t in rest["tables"]:
            table.put_item(
                Item={
                    "PK": f"RESTAURANT#{rid}",
                    "SK": f"TABLE#{t['tableId']}",
                    "tableNumber": t["tableNumber"],
                    "minSeats": t["minSeats"],
                    "maxSeats": t["maxSeats"],
                    "isActive": t["isActive"],
                }
            )
            status = "active" if t["isActive"] else "inactive"
            print(f"  - Seeded TABLE#{t['tableId']} ({t['minSeats']}-{t['maxSeats']} seats, {status})")


if __name__ == "__main__":
    seed()
    print(f"\nDone! Seeded {len(RESTAURANTS)} restaurants into {TABLE_NAME} ({REGION}).")