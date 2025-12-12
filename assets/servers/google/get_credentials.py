import os
import sys
import google.oauth2.credentials
from google.auth.transport.requests import Request
from google_auth_oauthlib.flow import InstalledAppFlow

TOKEN_PATH = os.getenv("GOOGLE_TOKEN")
CLIENT_SECRETS_PATH = os.getenv("GOOGLE_CLIENT_SECRETS")
SCOPES = [
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/gmail.send',
    'https://www.googleapis.com/auth/calendar',
    'https://www.googleapis.com/auth/drive',
]

def get_credentials():
    creds = None
    if os.path.exists(TOKEN_PATH):
        try:
            print(f"Token file '{TOKEN_PATH}' already exists. Loading credentials.")
            creds = google.oauth2.credentials.Credentials.from_authorized_user_file(TOKEN_PATH, SCOPES)
        except Exception as e:
            print(f"Failed to load existing credentials: {e}")
            print("Will proceed with new authentication.")
            creds = None 

    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            print("Credentials have expired. Attempting to refresh...")
            try:
                creds.refresh(Request())
                print("Credentials successfully refreshed.")
            except Exception as e:
                print(f"Failed to refresh credentials: {e}")
                print("Starting new authorization flow...")
                flow = InstalledAppFlow.from_client_secrets_file(CLIENT_SECRETS_PATH, SCOPES)
                try:
                    creds = flow.run_local_server(port=0, prompt='consent', timeout_seconds=300)
                except Exception as auth_error:
                    print(f"Authorization failed: {auth_error}")
                    sys.exit(1)
        else:
            print("No valid credentials found. Starting authorization flow...")
            flow = InstalledAppFlow.from_client_secrets_file(CLIENT_SECRETS_PATH, SCOPES) # This can be static.
            try:
                creds = flow.run_local_server(port=0, prompt='consent', timeout_seconds=300)
            except Exception as auth_error:
                print(f"Authorization failed: {auth_error}")
                sys.exit(1)

        os.makedirs(os.path.dirname(TOKEN_PATH), exist_ok=True)
        
        with open(TOKEN_PATH, 'w') as token_file:
            token_file.write(creds.to_json())
        print(f"Credentials successfully saved to '{TOKEN_PATH}'")
    else:
        print("Credentials are valid and ready to use.")

if __name__ == "__main__":
    get_credentials()