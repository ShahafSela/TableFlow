$TS = Get-Date -Format 'yyyyMMddHHmmss'
$BOOKING_ZIP = "booking-lambda-$TS.zip"
$ADMIN_ZIP = "admin-lambda-$TS.zip"
$NOTIFICATION_ZIP = "notification-lambda-$TS.zip"
$REMINDER_ZIP = "reminder-lambda-$TS.zip"

Compress-Archive -Path backend/booking_handler.py -DestinationPath $BOOKING_ZIP -Force
Compress-Archive -Path backend/admin_handler.py -DestinationPath $ADMIN_ZIP -Force
Compress-Archive -Path backend/notification_handler.py, backend/email_utils.py -DestinationPath $NOTIFICATION_ZIP -Force
Compress-Archive -Path backend/reminder_handler.py, backend/email_utils.py -DestinationPath $REMINDER_ZIP -Force

$BUCKET = aws cloudformation describe-stacks --stack-name tableflow-dev --query "Stacks[0].Outputs[?OutputKey=='ArtifactsBucketName'].OutputValue" --output text
aws s3 cp $BOOKING_ZIP "s3://$BUCKET/$BOOKING_ZIP"
aws s3 cp $ADMIN_ZIP "s3://$BUCKET/$ADMIN_ZIP"
aws s3 cp $NOTIFICATION_ZIP "s3://$BUCKET/$NOTIFICATION_ZIP"
aws s3 cp $REMINDER_ZIP "s3://$BUCKET/$REMINDER_ZIP"
Remove-Item $BOOKING_ZIP, $ADMIN_ZIP, $NOTIFICATION_ZIP, $REMINDER_ZIP

$PARAMS = @("LambdaCodeKey=$BOOKING_ZIP", "AdminLambdaCodeKey=$ADMIN_ZIP", "NotificationLambdaCodeKey=$NOTIFICATION_ZIP", "ReminderLambdaCodeKey=$REMINDER_ZIP")
if ($env:SENDER_EMAIL) { $PARAMS += "SenderEmail=$env:SENDER_EMAIL" }

aws cloudformation deploy `
  --template-file infra/template.yaml `
  --stack-name tableflow-dev `
  --capabilities CAPABILITY_NAMED_IAM `
  --parameter-overrides $PARAMS

aws cloudformation describe-stacks --stack-name tableflow-dev --query "Stacks[0].Outputs" --output table