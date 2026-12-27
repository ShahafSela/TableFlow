# Implements: F-07 — Post-Confirmation trigger
# Automatically adds every newly self-registered user to the Customers group.
# Triggered by Cognito PostConfirmation_ConfirmSignUp only.
# Admin-created users and password-reset confirmations are ignored.
import boto3

cognito = boto3.client("cognito-idp")


def lambda_handler(event, context):
    # Only act on self-registration confirmations, not password resets
    if event.get("triggerSource") != "PostConfirmation_ConfirmSignUp":
        return event

    cognito.admin_add_user_to_group(
        UserPoolId=event["userPoolId"],
        Username=event["userName"],
        GroupName="Customers",
    )

    return event
