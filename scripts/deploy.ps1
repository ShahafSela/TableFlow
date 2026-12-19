$ZIP_KEY = "booking-lambda-$(Get-Date -Format 'yyyyMMddHHmmss').zip"
Compress-Archive -Path backend/booking_handler.py -DestinationPath $ZIP_KEY -Force

$BUCKET = aws cloudformation describe-stacks --stack-name tableflow-dev --query "Stacks[0].Outputs[?OutputKey=='ArtifactsBucketName'].OutputValue" --output text
aws s3 cp $ZIP_KEY "s3://$BUCKET/$ZIP_KEY"
Remove-Item $ZIP_KEY

aws cloudformation deploy `
  --template-file infra/template.yaml `
  --stack-name tableflow-dev `
  --capabilities CAPABILITY_NAMED_IAM `
  --parameter-overrides LambdaCodeKey=$ZIP_KEY

aws cloudformation describe-stacks --stack-name tableflow-dev --query "Stacks[0].Outputs" --output table