Set-Location $PSScriptRoot\..

# ── Load .env (do not overwrite vars already set in the session) ──────────────
$envFile = Join-Path $PSScriptRoot "..\\.env"
if (Test-Path $envFile) {
    Get-Content $envFile | ForEach-Object {
        if ($_ -match '^\s*([^#][^=]+)=(.*)$') {
            $k = $Matches[1].Trim(); $v = $Matches[2].Trim()
            if (-not [System.Environment]::GetEnvironmentVariable($k)) {
                [System.Environment]::SetEnvironmentVariable($k, $v, "Process")
            }
        }
    }
}

# ── Require SMTP credentials ──────────────────────────────────────────────────
if (-not $env:SMTP_EMAIL)        { Write-Error "SMTP_EMAIL is not set.";        exit 1 }
if (-not $env:SMTP_APP_PASSWORD) { Write-Error "SMTP_APP_PASSWORD is not set."; exit 1 }

$TS                   = Get-Date -Format 'yyyyMMddHHmmss'
$BOOKING_ZIP          = "booking-lambda-$TS.zip"
$ADMIN_ZIP            = "admin-lambda-$TS.zip"
$NOTIFICATION_ZIP     = "notification-lambda-$TS.zip"
$REMINDER_ZIP         = "reminder-lambda-$TS.zip"
$POST_CONFIRM_ZIP     = "post-confirmation-lambda-$TS.zip"

# ── Package Lambdas (delete first to avoid Compress-Archive caching) ─────────
Write-Host "Packaging Lambdas..."
Remove-Item $BOOKING_ZIP, $ADMIN_ZIP, $NOTIFICATION_ZIP, $REMINDER_ZIP, $POST_CONFIRM_ZIP -ErrorAction SilentlyContinue

python -c "
import zipfile, sys
files = sys.argv[1:]
dst   = files.pop(0)
with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED) as z:
    for f in files:
        import os; z.write(f, os.path.basename(f))
print('Created', dst)
" $BOOKING_ZIP      backend/booking_handler.py backend/reservation_utils.py
python -c "
import zipfile, sys
files = sys.argv[1:]
dst   = files.pop(0)
with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED) as z:
    for f in files:
        import os; z.write(f, os.path.basename(f))
print('Created', dst)
" $ADMIN_ZIP        backend/admin_handler.py   backend/reservation_utils.py
python -c "
import zipfile, sys
files = sys.argv[1:]
dst   = files.pop(0)
with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED) as z:
    for f in files:
        import os; z.write(f, os.path.basename(f))
print('Created', dst)
" $NOTIFICATION_ZIP backend/notification_handler.py backend/email_utils.py
python -c "
import zipfile, sys
files = sys.argv[1:]
dst   = files.pop(0)
with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED) as z:
    for f in files:
        import os; z.write(f, os.path.basename(f))
print('Created', dst)
" $REMINDER_ZIP     backend/reminder_handler.py     backend/email_utils.py
python -c "
import zipfile, sys
files = sys.argv[1:]
dst   = files.pop(0)
with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED) as z:
    for f in files:
        import os; z.write(f, os.path.basename(f))
print('Created', dst)
" $POST_CONFIRM_ZIP backend/post_confirmation_handler.py

# -- First deploy: create the artifacts bucket ----------------------------------
# A stack in REVIEW_IN_PROGRESS has only a change set and no resources yet
$STATUS = (aws cloudformation describe-stacks `
    --stack-name tableflow-dev `
    --query "Stacks[0].StackStatus" `
    --output text 2>&1 | Out-String).Trim()

if ($LASTEXITCODE -ne 0 -and $STATUS -notmatch "does not exist") { Write-Error $STATUS; exit 1 }

if ($STATUS -eq "ROLLBACK_COMPLETE" -or $STATUS -eq "ROLLBACK_FAILED") {
    Write-Error "Stack tableflow-dev is in $STATUS after a failed first deploy. Check its events, delete the stack, then run again."
    exit 1
}

if ($STATUS -match "does not exist" -or $STATUS -eq "REVIEW_IN_PROGRESS") {
    Write-Host "First deploy: creating the artifacts bucket..."
    aws cloudformation deploy `
        --template-file infra/bootstrap.yaml `
        --stack-name tableflow-dev
    if ($LASTEXITCODE -ne 0) { Write-Error "Bootstrap deploy failed."; exit 1 }
}

# ── Upload to S3 ─────────────────────────────────────────────────────────────
Write-Host "Uploading to S3..."
$BUCKET = aws cloudformation describe-stacks `
    --stack-name tableflow-dev `
    --query "Stacks[0].Outputs[?OutputKey=='ArtifactsBucketName'].OutputValue" `
    --output text

if (-not $BUCKET) { Write-Error "Could not resolve ArtifactsBucketName from stack outputs."; exit 1 }

aws s3 cp $BOOKING_ZIP      "s3://$BUCKET/$BOOKING_ZIP"
aws s3 cp $ADMIN_ZIP        "s3://$BUCKET/$ADMIN_ZIP"
aws s3 cp $NOTIFICATION_ZIP "s3://$BUCKET/$NOTIFICATION_ZIP"
aws s3 cp $REMINDER_ZIP     "s3://$BUCKET/$REMINDER_ZIP"
aws s3 cp $POST_CONFIRM_ZIP "s3://$BUCKET/$POST_CONFIRM_ZIP"
Remove-Item $BOOKING_ZIP, $ADMIN_ZIP, $NOTIFICATION_ZIP, $REMINDER_ZIP, $POST_CONFIRM_ZIP

# ── Deploy CloudFormation stack ───────────────────────────────────────────────
Write-Host "Deploying CloudFormation stack..."
aws cloudformation deploy `
    --template-file infra/template.yaml `
    --stack-name tableflow-dev `
    --capabilities CAPABILITY_NAMED_IAM `
    --parameter-overrides `
        LambdaCodeKey=$BOOKING_ZIP `
        AdminLambdaCodeKey=$ADMIN_ZIP `
        NotificationLambdaCodeKey=$NOTIFICATION_ZIP `
        ReminderLambdaCodeKey=$REMINDER_ZIP `
        PostConfirmationLambdaCodeKey=$POST_CONFIRM_ZIP `
        SmtpEmail=$env:SMTP_EMAIL `
        SmtpAppPassword=$env:SMTP_APP_PASSWORD

if ($LASTEXITCODE -ne 0) { Write-Error "CloudFormation deploy failed."; exit 1 }

# ── Print stack outputs ───────────────────────────────────────────────────────
Write-Host "`nStack outputs:"
aws cloudformation describe-stacks `
    --stack-name tableflow-dev `
    --query "Stacks[0].Outputs" `
    --output table

# ── Save outputs.json ─────────────────────────────────────────────────────────
aws cloudformation describe-stacks `
    --stack-name tableflow-dev `
    --query "Stacks[0].Outputs" `
    --output json | Out-File -Encoding utf8 outputs.json
Write-Host "outputs.json updated."
