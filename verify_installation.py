#!/usr/bin/env python3
"""
Verify Missing Data Request Workflow Installation
- Check all required files exist
- Verify imports work
- Test basic functionality
- Report status
"""

import os
import sys
from pathlib import Path

def check_file_exists(filepath, description):
    """Check if a file exists"""
    if Path(filepath).exists():
        size = os.path.getsize(filepath)
        print(f"  [OK] {description} ({size:,} bytes)")
        return True
    else:
        print(f"  [FAIL] {description} - FILE NOT FOUND")
        return False

def check_import(module_name, description):
    """Check if a module can be imported"""
    try:
        __import__(module_name)
        print(f"  [OK] {description}")
        return True
    except ImportError as e:
        print(f"  [FAIL] {description} - {e}")
        return False

def main():
    """Run verification checks"""
    print("\n" + "="*70)
    print("MISSING DATA REQUEST WORKFLOW - INSTALLATION VERIFICATION")
    print("="*70 + "\n")
    
    all_checks_passed = True
    
    # Check 1: Required Files
    print("1. Checking Required Files")
    print("-" * 70)
    
    required_files = [
        ("missing_data_detector.py", "Missing Data Detector Module"),
        ("missing_data_bot.py", "Missing Data Bot Module"),
        ("missing_data_workflow_service.py", "Workflow Service Module"),
        ("test_missing_data_workflow.py", "Test Suite"),
        ("email_to_crm_parser_gmail.py", "Email Parser (Modified)"),
        ("crm_data.db", "CRM Database"),
        ("MISSING_DATA_WORKFLOW.md", "Workflow Documentation"),
        ("IMPLEMENTATION_SUMMARY.md", "Implementation Summary"),
    ]
    
    for filename, description in required_files:
        filepath = Path(__file__).parent / filename
        if not check_file_exists(filepath, description):
            all_checks_passed = False
    
    # Check 2: Import Tests
    print("\n2. Checking Module Imports")
    print("-" * 70)
    
    imports_to_check = [
        ("missing_data_detector", "Missing Data Detector"),
        ("missing_data_bot", "Missing Data Bot"),
        ("missing_data_workflow_service", "Workflow Service"),
    ]
    
    for module_name, description in imports_to_check:
        if not check_import(module_name, description):
            all_checks_passed = False
    
    # Check 3: Email Parser Integration
    print("\n3. Checking Email Parser Integration")
    print("-" * 70)
    
    try:
        from email_to_crm_parser_gmail import (
            queue_missing_data_request,
            get_missing_data_requests,
            mark_request_sent
        )
        print("  [OK] queue_missing_data_request() function exists")
        print("  [OK] get_missing_data_requests() function exists")
        print("  [OK] mark_request_sent() function exists")
    except ImportError as e:
        print(f"  [FAIL] Email parser integration - {e}")
        all_checks_passed = False
    
    # Check 4: Database Connectivity
    print("\n4. Checking Database Connectivity")
    print("-" * 70)
    
    try:
        import sqlite3
        db_path = Path(__file__).parent / "crm_data.db"
        conn = sqlite3.connect(db_path)
        cursor = conn.cursor()
        
        # Check tables exist
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table'")
        tables = cursor.fetchall()
        table_names = [t[0] for t in tables]
        
        required_tables = ['leads', 'users', 'deals']
        for table in required_tables:
            if table in table_names:
                print(f"  [OK] Table '{table}' exists")
            else:
                print(f"  [FAIL] Table '{table}' not found")
                all_checks_passed = False
        
        conn.close()
        
    except Exception as e:
        print(f"  [FAIL] Database connectivity - {e}")
        all_checks_passed = False
    
    # Check 5: Functionality Tests
    print("\n5. Running Basic Functionality Tests")
    print("-" * 70)
    
    try:
        from missing_data_detector import identify_missing_fields, check_lead_completeness
        
        # Test with incomplete lead
        test_lead = {
            'id': 999,
            'name': 'Test User',
            'email': 'test@example.com',
            'phone': None,
            'referral_source': None,
            'property_address': None,
        }
        
        result = identify_missing_fields(test_lead)
        if result['has_critical_missing'] and len(result['missing']) > 0:
            print(f"  [OK] Missing data detection works (found {len(result['missing'])} missing fields)")
        else:
            print("  [FAIL] Missing data detection - unexpected result")
            all_checks_passed = False
        
        # Test completeness check
        if not check_lead_completeness(test_lead):
            print("  [OK] Lead completeness check works")
        else:
            print("  [FAIL] Lead completeness check - unexpected result")
            all_checks_passed = False
            
    except Exception as e:
        print(f"  [FAIL] Functionality test - {e}")
        all_checks_passed = False
    
    # Check 6: Reply Parsing
    print("\n6. Checking Reply Message Parsing")
    print("-" * 70)
    
    try:
        from missing_data_bot import MissingDataBot
        
        bot = MissingDataBot("test_token", "test_chat_id")
        
        test_replies = [
            ("555-1234, John's Referral", "comma-separated format"),
            ("phone: 555-1234\nreferral: John", "labeled format"),
            ("(555) 123-4567, Referred by Sarah", "parentheses format"),
        ]
        
        all_parsed = True
        for reply, format_name in test_replies:
            result = bot.parse_reply_message(reply)
            if result['phone'] and result['referral_source']:
                print(f"  [OK] Parses {format_name}")
            else:
                print(f"  [FAIL] Could not parse {format_name}")
                all_parsed = False
        
        if not all_parsed:
            all_checks_passed = False
            
    except Exception as e:
        print(f"  [FAIL] Reply parsing test - {e}")
        all_checks_passed = False
    
    # Final Report
    print("\n" + "="*70)
    if all_checks_passed:
        print("STATUS: ALL CHECKS PASSED [OK]")
        print("\nSystem is ready for production use!")
        print("\nNext steps:")
        print("1. Get Telegram bot token from @BotFather")
        print("2. Get your chat ID from @GetMyID_bot")
        print("3. Run: python missing_data_workflow_service.py <TOKEN> <CHAT_ID>")
        print("4. Test: python test_missing_data_workflow.py")
        print("="*70 + "\n")
        return 0
    else:
        print("STATUS: SOME CHECKS FAILED [FAILED]")
        print("\nPlease review errors above and fix issues.")
        print("="*70 + "\n")
        return 1

if __name__ == "__main__":
    sys.exit(main())
