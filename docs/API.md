
## 3. REST API Contract

| Method | Endpoint | Auth | Feature(s) | Description |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/restaurant` | Public | `F-01` | Retrieve restaurant details & operating hours |
| `GET` | `/availability` | Public | `F-02` | Check available tables (`?date=YYYY-MM-DD&time=HH:MM&guests=N`) |
| `POST` | `/reservations` | Public | `F-03` | Create reservation atomically & schedule reminder |
| `GET` | `/reservations/{id}` | Public (`?token=`) | `F-06` | Get reservation details using management token |
| `PUT` | `/reservations/{id}` | Public (`?token=`) | `F-06` | Modify reservation date, time, or guest count |
| `DELETE` | `/reservations/{id}` | Public (`?token=`) | `F-06` | Cancel reservation and release table lock |
| `GET` | `/admin/reservations` | Cognito (`Managers`) | `F-08` | List reservations & occupancy stats (`?from=...&to=...`) |
| `PATCH` | `/admin/reservations/{id}` | Cognito (`Managers`) | `F-10` | Check-in, modify, or cancel reservation as manager |
| `GET` | `/admin/tables` | Cognito (`Managers`) | `F-09` | List all restaurant tables |
| `POST` | `/admin/tables` | Cognito (`Managers`) | `F-09` | Add a new table |
| `PUT` | `/admin/tables/{tableId}` | Cognito (`Managers`) | `F-09` | Update table capacity or active status |
| `PUT` | `/admin/restaurant` | Cognito (`Managers`) | `F-09` | Update restaurant operating hours & settings |