$TS = Get-Date -Format 'yyyyMMddHHmmss'
$BOOKING_ZIP = "booking-lambda-$TS.zip"
$ADMIN_ZIP = "admin-lambda-$TS.zip"

Compress-Archive -Path backend/booking_handler.py -DestinationPath $BOOKING_ZIP -Force
Compress-Archive -Path backend/admin_handler.py -DestinationPath $ADMIN_ZIP -Force

$BUCKET = aws cloudformation describe-stacks --stack-name tableflow-dev --query "Stacks[0].Outputs[?OutputKey=='ArtifactsBucketName'].OutputValue" --output text
aws s3 cp $BOOKING_ZIP "s3://$BUCKET/$BOOKING_ZIP"
aws s3 cp $ADMIN_ZIP "s3://$BUCKET/$ADMIN_ZIP"
Remove-Item $BOOKING_ZIP, $ADMIN_ZIP

aws cloudformation deploy `
  --template-file infra/template.yaml `
  --stack-name tableflow-dev `
  --capabilities CAPABILITY_NAMED_IAM `
  --parameter-overrides LambdaCodeKey=$BOOKING_ZIP AdminLambdaCodeKey=$ADMIN_ZIP

aws cloudformation describe-stacks --stack-name tableflow-dev --query "Stacks[0].Outputs" --output table