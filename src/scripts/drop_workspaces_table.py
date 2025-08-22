#!/usr/bin/env python3
"""
Drop workspaces table from Luna Memory Database
Since we've moved to electron-store for workspace management, 
this script removes the workspaces table from the SQLite database.
"""

import sqlite3
import sys
from pathlib import Path

def drop_workspaces_table():
    """Drop the workspaces table and related indices from the Luna memory database"""
    
    # Get the project root and construct the database path
    project_root = Path(__file__).parents[2]  # Go up 2 levels from src/scripts/
    db_path = project_root / "assets" / "data" / "luna_memory.db"
    
    if not db_path.exists():
        print(f"Database not found at: {db_path}")
        print("This might be normal if the database hasn't been created yet.")
        return True
    
    print(f"Found Luna memory database at: {db_path}")
    
    try:
        with sqlite3.connect(str(db_path)) as conn:
            cursor = conn.cursor()
            
            # Check if workspaces table exists
            cursor.execute("""
                SELECT name FROM sqlite_master 
                WHERE type='table' AND name='workspaces'
            """)
            
            if not cursor.fetchone():
                print("✓ Workspaces table does not exist - nothing to drop")
                return True
            
            # Get count of existing workspace records before dropping
            cursor.execute("SELECT COUNT(*) FROM workspaces")
            workspace_count = cursor.fetchone()[0]
            
            if workspace_count > 0:
                print(f"Found {workspace_count} workspace record(s) - will be deleted")
            
            # Drop workspaces-related indices first
            print("Dropping workspaces table indices...")
            cursor.execute("DROP INDEX IF EXISTS idx_workspaces_name")
            cursor.execute("DROP INDEX IF EXISTS idx_workspaces_last_used")
            print("✓ Dropped workspaces indices")
            
            # Drop the workspaces table
            print("Dropping workspaces table...")
            cursor.execute("DROP TABLE IF EXISTS workspaces")
            print("✓ Dropped workspaces table")
            
            # Clean up sqlite_sequence for workspaces auto-increment
            cursor.execute("DELETE FROM sqlite_sequence WHERE name='workspaces'")
            print("✓ Cleaned up auto-increment sequence")
            
            conn.commit()
            
            print(f"\n✅ Successfully removed workspaces table")
            if workspace_count > 0:
                print(f"Deleted {workspace_count} workspace records")
            print("Workspace data is now managed via electron-store")
            
            return True
            
    except sqlite3.Error as e:
        print(f"❌ SQLite error occurred: {e}")
        return False
    except Exception as e:
        print(f"❌ Unexpected error occurred: {e}")
        return False

if __name__ == "__main__":
    print("Luna AI - Drop Workspaces Table Script")
    print("=" * 50)
    print("This script will remove the workspaces table from the Luna memory database.")
    print("Workspace management has moved to electron-store.\n")
    
    # Check for force flag
    if len(sys.argv) > 1 and sys.argv[1] == "--force":
        proceed = True
    else:
        response = input("Do you want to proceed? (y/N): ").strip().lower()
        proceed = response in ['y', 'yes']
    
    if not proceed:
        print("Operation cancelled.")
        sys.exit(0)
    
    # Drop the workspaces table
    success = drop_workspaces_table()
    
    if success:
        print("\n🎉 Database cleanup completed successfully!")
    else:
        print("\n💥 Operation failed - please check the error messages above")
        sys.exit(1)
