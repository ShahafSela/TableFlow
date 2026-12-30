#!/bin/bash
# Deploys the dev stack from macOS/Linux. Same steps as deploy.ps1.
#   scripts/deploy_MAC_OS.sh               package, upload and deploy
#   scripts/deploy_MAC_OS.sh --changeset   package, upload and create a change set without executing it
set +x # tracing would print the SMTP password
set -euo pipefail

usage() { echo "Usage: $0 [--changeset]"; }

CHANGESET_ONLY=false
for arg in "$@"; do
  case "$arg" in
    --changeset) CHANGESET_ONLY=true ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; exit 2 ;;
  esac
done

cd "$(dirname "$0")/.."
STACK_NAME="tableflow-dev"

# Load .env without executing it. Variables already set in the shell take priority.
if [ -f .env ]; then
  while IFS= read -r line || [ -n "$line" ]; do
    line="${line%$'\r'}"
    line="${line#$'\xef\xbb\xbf'}"
    [[ "$line" =~ ^[[:space:]]*([A-Za-z_][A-Za-z0-9_]*)[[:space:]]*=[[:space:]]*(.*)$ ]] || continue
    key="${BASH_REMATCH[1]}"
    value="${BASH_REMATCH[2]}"
    value="${value%"${value##*[![:space:]]}"}"
    if [[ "$value" =~ ^\"(.*)\"$ ]] || [[ "$value" =~ ^\'(.*)\'$ ]]; then
      value="${BASH_REMATCH[1]}"
    fi
    if [ -z "${!key:-}" ]; then
      export "$key=$value"
    fi
  done < .env
fi

for name in SMTP_EMAIL SMTP_APP_PASSWORD; do
  if [ -z "${!name:-}" ]; then
    echo "$name is not set. Add it to .env or export it." >&2
    exit 1
  fi
done

export AWS_PAGER=""
ACCOUNT="$(aws sts get-caller-identity --query Account --output text)"
REGION="${AWS_REGION:-${AWS_DEFAULT_REGION:-$(aws configure get region || true)}}"
echo "Account: $ACCOUNT  Region: ${REGION:-not set}  Stack: $STACK_NAME"

# A stack in REVIEW_IN_PROGRESS has only a change set and no resources yet
NEW_STACK=false
if STATUS="$(aws cloudformation describe-stacks --stack-name "$STACK_NAME" \
    --query "Stacks[0].StackStatus" --output text 2>&1)"; then
  case "$STATUS" in
    REVIEW_IN_PROGRESS) NEW_STACK=true ;;
    ROLLBACK_COMPLETE|ROLLBACK_FAILED)
      echo "Stack $STACK_NAME is in $STATUS after a failed first deploy and cannot be updated." >&2
      echo "Check its events, delete the stack, then run this script again." >&2
      exit 1 ;;
  esac
elif [[ "$STATUS" == *"does not exist"* ]]; then
  NEW_STACK=true
else
  echo "$STATUS" >&2
  exit 1
fi

TMP="$(mktemp -d)" # readable by the current user only
trap 'rm -rf "$TMP"' EXIT

TS="$(date +%Y%m%d%H%M%S)"
BOOKING_ZIP="booking-lambda-${TS}.zip"
ADMIN_ZIP="admin-lambda-${TS}.zip"
NOTIFICATION_ZIP="notification-lambda-${TS}.zip"
REMINDER_ZIP="reminder-lambda-${TS}.zip"
POST_CONFIRM_ZIP="post-confirmation-lambda-${TS}.zip"

zip -qj "$TMP/$BOOKING_ZIP" backend/booking_handler.py backend/reservation_utils.py
zip -qj "$TMP/$ADMIN_ZIP" backend/admin_handler.py backend/reservation_utils.py
zip -qj "$TMP/$NOTIFICATION_ZIP" backend/notification_handler.py backend/email_utils.py
zip -qj "$TMP/$REMINDER_ZIP" backend/reminder_handler.py backend/email_utils.py
zip -qj "$TMP/$POST_CONFIRM_ZIP" backend/post_confirmation_handler.py

if $NEW_STACK && ! $CHANGESET_ONLY; then
  echo "First deploy: creating the artifacts bucket..."
  aws cloudformation deploy \
    --template-file infra/bootstrap.yaml \
    --stack-name "$STACK_NAME"
  NEW_STACK=false
fi

if $NEW_STACK; then
  echo "The stack does not exist yet, so there is no bucket to upload to."
else
  BUCKET="$(aws cloudformation describe-stacks --stack-name "$STACK_NAME" \
    --query "Stacks[0].Outputs[?OutputKey=='ArtifactsBucketName'].OutputValue" --output text)"
  if [ -z "$BUCKET" ] || [ "$BUCKET" = "None" ]; then
    echo "Could not resolve ArtifactsBucketName from the stack outputs." >&2
    exit 1
  fi
  for zip_name in "$BOOKING_ZIP" "$ADMIN_ZIP" "$NOTIFICATION_ZIP" "$REMINDER_ZIP" "$POST_CONFIRM_ZIP"; do
    aws s3 cp "$TMP/$zip_name" "s3://$BUCKET/$zip_name"
  done
fi

# Parameters go through a file so the password never appears in the process list
python3 - "$BOOKING_ZIP" "$ADMIN_ZIP" "$NOTIFICATION_ZIP" "$REMINDER_ZIP" "$POST_CONFIRM_ZIP" \
  > "$TMP/parameters.json" <<'PY'
import json, os, sys
keys = ("LambdaCodeKey", "AdminLambdaCodeKey", "NotificationLambdaCodeKey",
        "ReminderLambdaCodeKey", "PostConfirmationLambdaCodeKey")
values = dict(zip(keys, sys.argv[1:]))
values["SmtpEmail"] = os.environ["SMTP_EMAIL"]
values["SmtpAppPassword"] = os.environ["SMTP_APP_PASSWORD"]
json.dump([{"ParameterKey": k, "ParameterValue": v} for k, v in values.items()], sys.stdout)
PY

DEPLOY_ARGS=(
  --template-file infra/template.yaml
  --stack-name "$STACK_NAME"
  --capabilities CAPABILITY_NAMED_IAM
  --parameter-overrides "file://$TMP/parameters.json"
)

if $CHANGESET_ONLY; then
  aws cloudformation deploy "${DEPLOY_ARGS[@]}" --no-execute-changeset --no-fail-on-empty-changeset
  echo "Nothing was deployed. Review the change set with the command above."
  if $NEW_STACK; then
    echo "Do NOT execute this change set: the Lambda zips were not uploaded."
    echo "Run this script without --changeset to deploy."
  fi
  exit 0
fi

aws cloudformation deploy "${DEPLOY_ARGS[@]}"

# Save outputs locally (gitignored) and print them
aws cloudformation describe-stacks --stack-name "$STACK_NAME" \
  --query "Stacks[0].Outputs" --output json > "$TMP/outputs.json"
cp "$TMP/outputs.json" outputs.json
aws cloudformation describe-stacks --stack-name "$STACK_NAME" \
  --query "Stacks[0].Outputs" --output table
