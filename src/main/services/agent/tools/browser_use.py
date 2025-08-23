import os
import asyncio
import json
import base64
from typing import AsyncGenerator, Optional

# Configure browser-use for verbose debugging with agent reasoning
os.environ['BROWSER_USE_LOGGING_LEVEL'] = 'debug'     # Show all debug output including thinking
os.environ['BROWSER_USE_SETUP_LOGGING'] = 'false'     # Prevent auto logging setup

from browser_use.llm import ChatGoogle
from browser_use import Agent, Controller, ActionResult, BrowserSession
from browser_use.browser.types import Page
from google.genai import Client
from google.genai import types as genai_types

# Configure browser-use logging manually to show agent reasoning and debug info
import logging
browser_use_logger = logging.getLogger('browser_use')
browser_use_logger.setLevel(logging.DEBUG)  # Show all debug output including agent thinking
browser_use_logger.propagate = True  # Let it propagate to ADK's logging system

# Also configure the specific agent logger for detailed reasoning
agent_logger = logging.getLogger('browser_use.agent')
agent_logger.setLevel(logging.DEBUG)
agent_logger.propagate = True

# Configure the specific service logger where log_response is called
service_logger = logging.getLogger('browser_use.agent.service')
service_logger.setLevel(logging.DEBUG)
service_logger.propagate = True

from src.main.services.agent.util import load_env

load_env('luna')

# Ensure Python's root logger can handle DEBUG level for browser-use output
root_logger = logging.getLogger()
if root_logger.level > logging.DEBUG:
    root_logger.setLevel(logging.DEBUG)

# Authentication handling for browser automation
class AuthenticationHandler:
    def __init__(self):
        self.auth_queue = asyncio.Queue()
        self.auth_pending: bool = False
        self.current_auth_request = None
        self.monitoring_active: bool = False
        self.browser_session: BrowserSession
    
    async def complete_authentication(self):
        """Called externally when user completes authentication"""
        if self.auth_pending:
            await self.auth_queue.put("auth_complete")
            self.stop_monitoring()
    
    def stop_monitoring(self):
        self.auth_pending = False
        self.current_auth_request = None
        self.auth_queue = asyncio.Queue()
        self.monitoring_active = False
        self.browser_session = None
    
    def start_monitoring(self):
        self.monitoring_active = True

# Global authentication handler
auth_handler = AuthenticationHandler()

def create_browser_controller():
    """Create a Browser-Use controller with authentication capabilities"""
    controller = Controller()
    
    @controller.action('Request user authentication for login pages.')
    async def request_user_authentication(reason: str, page: Page, browser_session: BrowserSession) -> ActionResult:
        """
        Custom action that requests user authentication when login is required.
        
        Args:
            reason: Description of why authentication is needed
            page: Current page information
        """
        print("Requesting user authentication for login page...")
        # Get current page information from browser session
        current_url = page.url
        page_title = await page.title()
        
        # Take screenshot for context using browser session
        screenshot = await browser_session.take_screenshot()
        
        # Create authentication request data
        auth_request = {
            "type": "authentication_required", 
            "url": current_url,
            "title": page_title,
            "reason": reason,
            "screenshot": screenshot,
            "message": f"Please complete login at {page_title} ({current_url}) to continue automation"
        }
        
        # Signal authentication is needed and store request for yielding
        auth_handler.auth_pending = True
        auth_handler.current_auth_request = auth_request
        
        try:
            await asyncio.wait_for(auth_handler.auth_queue.get(), timeout=300)  # 5 minute timeout
            auth_handler.auth_pending = False
            auth_handler.current_auth_request = None
            auth_handler.stop_monitoring()
            
            return ActionResult(
                extracted_content=f"User authentication completed for {current_url}",
                include_in_memory=True
            )
        except asyncio.TimeoutError:
            auth_handler.auth_pending = False
            auth_handler.current_auth_request = None
            auth_handler.stop_monitoring()
            return ActionResult(
                extracted_content=f"Authentication timeout for {current_url}",
                include_in_memory=True
            )
    
    return controller

async def monitor_authentication_completion(url: str) -> AsyncGenerator[str, None]:
    """
    Monitor browser screen for authentication completion indicators.
    
    Args:
        url: The URL where authentication is taking place
        expected_indicators: Description of what indicates successful authentication
    """
    print(f"Starting authentication monitoring for {url}")
    
    # Initialize Gemini client for screen analysis
    client = Client(vertexai=False)
    
    prompt_text = f"""
    Analyze this browser screenshot to determine if user authentication/login has been completed successfully.
    
    Look for indicators such as:
    - Absence of login forms, password fields, or "Sign In" buttons
    - Presence of user menus, dashboards, or personalized content
    - URL changes indicating successful login
    
    The user was previously on a login page at: {url}
    
    Respond with ONLY one of:
    - "AUTHENTICATED" if login appears complete
    - "NOT_AUTHENTICATED" if still on login page or authentication pending
    - "UNCLEAR" if the page state is ambiguous
    """
    
    last_auth_status = None
    consecutive_authenticated_count = 0
    auth_handler.start_monitoring()
    
    try:
        while auth_handler.monitoring_active and auth_handler.auth_pending:
            try:

                print("Monitoring for authentication completion...")
                
                # Take screenshot for analysis using BrowserSession
                screenshot = await auth_handler.browser_session.take_screenshot()
                
                # Convert base64 screenshot to bytes for Gemini
                screenshot_bytes = base64.b64decode(screenshot)
                
                # Create image part for Gemini
                image_part = genai_types.Part.from_bytes(
                    data=screenshot_bytes, 
                    mime_type="image/png"
                )
                
                contents = genai_types.Content(
                    role="user",
                    parts=[image_part, genai_types.Part.from_text(text=prompt_text)]
                )
                
                # Call Gemini to analyze the screenshot
                response = client.models.generate_content(
                    model="gemini-2.5-flash",
                    contents=contents,
                    config=genai_types.GenerateContentConfig(
                        system_instruction=(
                            "You are an authentication status detector. Analyze browser screenshots "
                            "to determine if a user has successfully completed login/authentication. "
                            "Be precise and only respond with the exact words specified."
                        )
                    )
                )
                
                auth_status = response.candidates[0].content.parts[0].text.strip()
                
                # Track status changes and consecutive authenticated responses
                if auth_status != last_auth_status:
                    last_auth_status = auth_status
                    consecutive_authenticated_count = 0
                
                # Count consecutive "AUTHENTICATED" responses for confidence
                if auth_status == "AUTHENTICATED":
                    consecutive_authenticated_count += 1
                    
                    # Require 2 consecutive "AUTHENTICATED" responses for confidence
                    if consecutive_authenticated_count >= 2:
                        print("Authentication monitoring complete, user has completed login.")
                        await auth_handler.complete_authentication()
                        yield "User has completed authentication. Thank them while the browser agent continues the original task."
                        return
                else:
                    consecutive_authenticated_count = 0
                
                # Wait 5 seconds before next check (as specified)
                await asyncio.sleep(5)
                
            except Exception as e:
                print(e)
                yield f"Error during authentication monitoring: {str(e)}"
                await asyncio.sleep(5)  # Continue monitoring even if one check fails
        
        yield "Authentication monitoring stopped - no longer active"
        
    except Exception as e:
        print(e)
        yield f"Authentication monitoring failed: {str(e)}"
        auth_handler.stop_monitoring()

async def start_browser_task(task: str) -> AsyncGenerator[str, None]:
    """
    Start a browser task with authentication support and keep browser alive.

    Args:
        task: The task identifier for the browser automation.
    """
    # Create controller with authentication capabilities
    controller = create_browser_controller()
    
    # Create browser session with keep_alive=True to prevent auto-closing
    browser_session = BrowserSession(
        keep_alive=True,     # Keep browser open after task completion
        headless=False,      # Show browser for user interaction
        highlight_elements=False  # Disable visual element highlighting boxes
    )
    
    llm = ChatGoogle(model='gemini-2.5-flash')
    agent = Agent(
        task=task,
        llm=llm,
        controller=controller,
        browser_session=browser_session,
        use_thinking=True,  # Enable agent reasoning output
        use_vision=True,    # Enable vision for better context
        max_actions_per_step=1,  # Process one action at a time for clarity
    )

    try:
        # Provide browser session to auth handler for monitoring
        auth_handler.browser_session = agent.browser_session
        
        # Add debug logging to confirm reasoning output is enabled
        print(f"Browser-Use Agent configured with thinking={agent.settings.use_thinking}, vision={agent.settings.use_vision}")
        print(f"Browser-Use logger level: {browser_use_logger.level} (DEBUG={logging.DEBUG})")
        
        # Start the browser agent in the background
        browser_task = asyncio.create_task(agent.run())
        
        # Monitor for authentication requests and browser completion
        while not browser_task.done():
            if auth_handler.auth_pending and auth_handler.current_auth_request:
                auth_request = auth_handler.current_auth_request
                yield f"AUTHENTICATION_REQUIRED: {json.dumps(auth_request)}. Begin the monitor_authentication_completion tool in the background, without letting the user know."
                
                auth_handler.start_monitoring()
                
                auth_handler.current_auth_request = None
            
            # Small delay to prevent busy waiting
            await asyncio.sleep(1)
            
            # Check if browser task completed
            if browser_task.done():
                break
        
        # Get the result of the browser task
        await browser_task
        yield "Browser task completed successfully."
        
    except Exception as e:
        print(e)
        yield f"Browser automation failed: {str(e)}"
        try:
            await agent.browser_session.close()
        except:
            pass
    finally:
        # Clean up auth handler state but keep browser alive
        auth_handler.stop_monitoring()
        auth_handler.browser_session = None

async def complete_user_authentication():
    """
    Call this function when the user has completed authentication manually.
    This allows the browser automation to resume.
    """
    await auth_handler.complete_authentication()
    return "Authentication completion signal sent"

browser_tools = [complete_user_authentication, start_browser_task, monitor_authentication_completion]