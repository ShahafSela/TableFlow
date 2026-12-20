#!/bin/bash
set -e

STACK_NAME="tableflow-dev"
TS="$(date +%Y%m%d%H%M%S)"
BOOKING_ZIP="booking-lambda-${TS}.zip"
ADMIN_ZIP="admin-lambda-${TS}.zip"

# 1. Zip both Lambda handlers
zip -j "$BOOKING_ZIP" backend/booking_handler.py
zip -j "$ADMIN_ZIP" backend/admin_handler.py

# 2. Fetch artifacts bucket and upload both zips
BUCKET=$(aws cloudformation describe-stacks \
  --stack-name "$STACK_NAME" \
  --query "Stacks[0].Outputs[?OutputKey=='ArtifactsBucketName'].OutputValue" \
  --output text)

aws s3 cp "$BOOKING_ZIP" "s3://$BUCKET/$BOOKING_ZIP"
aws s3 cp "$ADMIN_ZIP" "s3://$BUCKET/$ADMIN_ZIP"
rm -f "$BOOKING_ZIP" "$ADMIN_ZIP"

# 3. Deploy CloudFormation stack
aws cloudformation deploy \
  --template-file infra/template.yaml \
  --stack-name "$STACK_NAME" \
  --capabilities CAPABILITY_NAMED_IAM \
  --parameter-overrides LambdaCodeKey="$BOOKING_ZIP" AdminLambdaCodeKey="$ADMIN_ZIP"

# 4. Save outputs locally (gitignored) and print table
aws cloudformation describe-stacks \
  --stack-name "$STACK_NAME" \
  --query "Stacks[0].Outputs" \
  --output json > outputs.json

aws cloudformation describe-stacks \
  --stack-name "$STACK_NAME" \
  --query "Stacks[0].Outputs" \
  --output table