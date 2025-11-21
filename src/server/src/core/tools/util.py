#!/usr/bin/env python3
"""
Utility tools for Luna AI Agent
Core utility functions and tool coordination
"""

import logging
import os
from datetime import datetime, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

# Import tools from separate modules
from .memory_tools import memory_tools
from .reminder_tools import reminder_tools
from .workspace_tools import workspace_tools
from .browser_tools import browser_tools

logger = logging.getLogger(__name__)

def _resolve_local_timezone() -> ZoneInfo | timezone:
    """Resolve configured timezone, defaulting to America/New_York."""
    tz_name = os.getenv("LUNA_TIME_ZONE", "America/New_York")
    try:
        return ZoneInfo(tz_name)
    except ZoneInfoNotFoundError:
        logger.warning(
            "Falling back to UTC because timezone '%s' is unavailable.",
            tz_name,
        )
    except Exception as exc:  # pragma: no cover - defensive guard
        logger.warning(
            "Falling back to UTC because timezone '%s' could not be loaded (%s).",
            tz_name,
            exc,
        )
    return timezone.utc

LOCAL_TIMEZONE = _resolve_local_timezone()

def get_current_datetime() -> str:
    """
    Get the current date and time in the configured local timezone (defaults to EST / America/New_York).
    Use this tool whenever you need to know the current local time for conversational context,
    scheduling reminders, calculating relative times (like "in 2 hours", "tomorrow", "next week"),
    or any other task that depends on the user's local time of day.

    IMPORTANT: Reminder APIs still require UTC trigger times (ending with 'Z'). After receiving
    this local timestamp, convert it to UTC before constructing reminder payloads. Example: if the
    tool returns "2025-08-18T09:00:00-04:00", add four hours to produce "2025-08-18T13:00:00Z".
    
    Returns:
        str: Current datetime in ISO format with local timezone offset (e.g., "2025-08-18T15:30:00-04:00")
        
    Example:
        - get_current_datetime() -> "2025-08-18T19:30:00Z"
        - For "remind me in 2 hours": add 2 hours to get "2025-08-18T21:30:00Z"
        - For "remind me tomorrow at 9 AM UTC": next day at "2025-08-19T09:00:00Z"
    """
    # Get current UTC time
    current_time = datetime.now(LOCAL_TIMEZONE)
    return current_time.isoformat()

def stop_streaming(function_name: str):
    """Stop the streaming

    Args:
        function_name: The name of the streaming function to stop.
    """
    pass

def end_conversation_session():
    """End the current conversation session gracefully when the user indicates they are finished.
    
    Use this tool when you detect that the user's conversation has naturally concluded. 
    Look for these conversational cues:
    
    **Clear Ending Signals:**
    - "Thanks, that's all I needed"
    - "Perfect, goodbye" / "Bye" / "See you later"
    - "That solved my problem, thank you"
    - "I'm done for now" / "I'm all set"
    - "Great, I have everything I need"
    
    **Satisfaction & Closure:**
    - User expresses satisfaction with your help
    - Problem has been completely resolved
    - User thanks you and doesn't ask follow-up questions
    - User indicates they're leaving or ending the session
    
    **When NOT to use:**
    - User asks follow-up questions
    - User seems to want to continue the conversation
    - You're in the middle of a multi-step task
    - User hasn't expressed satisfaction or closure
    
    This will mark the session for graceful closure after you finish your current response.
    The session will end after you complete your turn (e.g., saying "You're welcome, goodbye!").
    """
    return "Session marked for graceful closure after current response completes."


# Export the core utility tools along with imported tools
util_tools = [
    get_current_datetime,
    stop_streaming,
    end_conversation_session,
] + memory_tools + reminder_tools + workspace_tools + browser_tools