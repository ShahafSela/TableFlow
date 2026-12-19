#!/bin/bash
set -e

STACK_NAME="tableflow-dev"
ZIP_KEY="booking-lambda-$(date +%Y%m%d%H%M%S).zip"

# 1. Zip the Lambda handler
zip -j "$ZIP_KEY" backend/booking_handler.py

# 2. Fetch artifacts bucket and upload
BUCKET=$(aws cloudformation describe-stacks \
  --stack-name "$STACK_NAME" \
  --query "Stacks[0].Outputs[?OutputKey=='ArtifactsBucketName'].OutputValue" \
  --output text)

aws s3 cp "$ZIP_KEY" "s3://$BUCKET/$ZIP_KEY"
rm -f "$ZIP_KEY"

# 3. Deploy CloudFormation stack
aws cloudformation deploy \
  --template-file infra/template.yaml \
  --stack-name "$STACK_NAME" \
  --capabilities CAPABILITY_NAMED_IAM \
  --parameter-overrides LambdaCodeKey="$ZIP_KEY"

# 4. Print outputs
aws cloudformation describe-stacks \
  --stack-name "$STACK_NAME" \
  --query "Stacks[0].Outputs" \
  --output table
