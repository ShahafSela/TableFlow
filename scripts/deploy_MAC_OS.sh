#!/bin/bash
set -e

STACK_NAME="tableflow-dev"
TS="$(date +%Y%m%d%H%M%S)"
BOOKING_ZIP="booking-lambda-${TS}.zip"
ADMIN_ZIP="admin-lambda-${TS}.zip"
NOTIFICATION_ZIP="notification-lambda-${TS}.zip"
REMINDER_ZIP="reminder-lambda-${TS}.zip"

# 1. Zip the Lambda handlers
zip -j "$BOOKING_ZIP" backend/booking_handler.py backend/reservation_utils.py
zip -j "$ADMIN_ZIP" backend/admin_handler.py backend/reservation_utils.py
zip -j "$NOTIFICATION_ZIP" backend/notification_handler.py backend/email_utils.py
zip -j "$REMINDER_ZIP" backend/reminder_handler.py backend/email_utils.py

# 2. Fetch artifacts bucket and upload the zips
BUCKET=$(aws cloudformation describe-stacks \
  --stack-name "$STACK_NAME" \
  --query "Stacks[0].Outputs[?OutputKey=='ArtifactsBucketName'].OutputValue" \
  --output text)

aws s3 cp "$BOOKING_ZIP" "s3://$BUCKET/$BOOKING_ZIP"
aws s3 cp "$ADMIN_ZIP" "s3://$BUCKET/$ADMIN_ZIP"
aws s3 cp "$NOTIFICATION_ZIP" "s3://$BUCKET/$NOTIFICATION_ZIP"
aws s3 cp "$REMINDER_ZIP" "s3://$BUCKET/$REMINDER_ZIP"
rm -f "$BOOKING_ZIP" "$ADMIN_ZIP" "$NOTIFICATION_ZIP" "$REMINDER_ZIP"

# 3. Deploy CloudFormation stack
aws cloudformation deploy \
  --template-file infra/template.yaml \
  --stack-name "$STACK_NAME" \
  --capabilities CAPABILITY_NAMED_IAM \
  --parameter-overrides LambdaCodeKey="$BOOKING_ZIP" AdminLambdaCodeKey="$ADMIN_ZIP" \
    NotificationLambdaCodeKey="$NOTIFICATION_ZIP" ReminderLambdaCodeKey="$REMINDER_ZIP" \
    ${SENDER_EMAIL:+SenderEmail="$SENDER_EMAIL"}

# 4. Save outputs locally (gitignored) and print table
aws cloudformation describe-stacks \
  --stack-name "$STACK_NAME" \
  --query "Stacks[0].Outputs" \
  --output json > outputs.json

aws cloudformation describe-stacks \
  --stack-name "$STACK_NAME" \
  --query "Stacks[0].Outputs" \
  --output table