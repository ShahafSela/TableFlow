# Amazon SES Setup Guide (`docs/SES-Setup.md`)

This guide explains how to configure Amazon Simple Email Service (SES) for **TableFlow** in a clean AWS account or for local/dev testing. All resources run in **`eu-north-1`**.

## 1. Verify a Sender Email Identity (`eu-north-1`)
Before deploying the stack, you must verify the email address that TableFlow will send confirmations (`F-04`) and reminders (`F-05`) from.

> **Important:** You must use a **real email address with an active inbox** (fictitious addresses cannot receive the verification link).

Run the following AWS CLI command:
```bash
aws sesv2 create-email-identity \
  --region eu-north-1 \
  --email-identity <your-verified-email>
```

1. Open the inbox of `<your-verified-email>` and click the AWS verification link.
2. Confirm the status is verified:
```bash
aws sesv2 get-email-identity \
  --region eu-north-1 \
  --email-identity <your-verified-email> \
  --query "VerifiedForSendingStatus"
```
Expected output: `true`

## 2. Sandbox Mode (Current Project Decision)
By default, new AWS accounts in `eu-north-1` start in the **Amazon SES Sandbox**:
- **Sending quota:** 200 emails per 24 hours.
- **Rate limit:** 1 email per second.
- **Recipient restriction:** You can **only send emails to verified email addresses**.

For course grading and development testing, **TableFlow remains in Sandbox mode**. To test receiving reservation confirmations or reminders on a test customer email, verify that recipient address as well using the same command:
```bash
aws sesv2 create-email-identity \
  --region eu-north-1 \
  --email-identity <test-recipient-email>
```

## 3. Pass `SENDER_EMAIL` During Deployment
The CloudFormation template (`infra/template.yaml`) has no default value for `SenderEmail`. It is injected into both Lambda workers (`NotificationWorkerFunction` and `ReminderWorkerFunction`) and enforced in IAM via `ses:FromAddress`.

Set the environment variable before running the deployment script:

**Windows (PowerShell):**
```powershell
$env:SENDER_EMAIL = "<your-verified-email>"
.\scripts\deploy.ps1
```

**macOS / Linux (Bash):**
```bash
export SENDER_EMAIL="<your-verified-email>"
./scripts/deploy.sh
```

> **Note for teammates sharing `tableflow-dev`:** Use the already-verified sender email in the shared dev account so you do not need to re-verify a new identity.

## 4. Configuration Set, Tracking & Suppression Policy
Every email sent by `backend/email_utils.py` passes the `ConfigurationSetName` (`tableflow-<EnvironmentName>`, configured via the `SES_CONFIG_SET` environment variable):
- **Event tracking:** `bounce`, `complaint`, `delivery`, and `reject` events are published to the SNS topic `TableFlowSesEvents-<EnvironmentName>`.
- **Automatic suppression:** SES automatically adds hard-bounced and complaint addresses to the account-level **Suppression List** to protect sender reputation and avoid repeated failed retries.
- **Verify delivery in AWS Console:** Open **SES Console (`eu-north-1`) → Configuration sets → `tableflow-dev`** or check **Account dashboard** for bounce/complaint metrics.

## 5. (Optional) Requesting Production Access
If you ever need to send emails to **unverified** customer addresses:
1. Open **AWS Console (`eu-north-1`) → Amazon SES → Account dashboard**.
2. Click **Request production access**.
3. Select **Transactional** as the mail type, describe the TableFlow reservation confirmation/reminder use case, and submit the form.
4. Note: AWS approval is not instant and can take up to **96 hours**.