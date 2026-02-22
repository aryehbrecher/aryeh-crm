#!/usr/bin/env python3
"""
Test Suite for Missing Data Request Workflow

Test Cases:
1. Lead with name + email only → should request phone, referral_source, property_address
2. Lead with all fields → should NOT request anything
3. Bot receives reply with phone → should parse & update DB
4. Confirm message sent back to user
"""

import json
import sqlite3
import sys
from pathlib import Path
from datetime import datetime

# Import modules to test
from missing_data_detector import (
    identify_missing_fields,
    check_lead_completeness,
    format_missing_message,
)
from missing_data_bot import MissingDataBot

DB_PATH = Path(__file__).parent / 'crm_data.db'


def test_missing_data_detector():
    """Test missing data detection module"""
    print("\n" + "="*70)
    print("TEST 1: Missing Data Detector")
    print("="*70)
    
    # Test 1A: Lead with name + email only
    print("\nTest 1A: Lead with name + email only")
    lead1 = {
        'id': 101,
        'name': 'John Smith',
        'email': 'john@example.com',
        'phone': None,
        'referral_source': None,
        'property_address': None,
    }
    
    result1 = identify_missing_fields(lead1)
    print(f"  Lead: {lead1['name']} ({lead1['email']})")
    print(f"  Missing fields: {result1['missing']}")
    print(f"  Expected: ['phone', 'referral_source', 'property_address']")
    print(f"  [PASS]" if set(result1['missing']) == {'phone', 'referral_source', 'property_address'} else "  [FAIL]")
    
    # Test 1B: Lead with all fields
    print("\nTest 1B: Lead with all required fields")
    lead2 = {
        'id': 102,
        'name': 'Jane Doe',
        'email': 'jane@example.com',
        'phone': '555-1234',
        'referral_source': "Bob's Referral",
        'property_address': '123 Main St',
    }
    
    result2 = identify_missing_fields(lead2)
    print(f"  Lead: {lead2['name']} ({lead2['email']})")
    print(f"  Missing fields: {result2['missing']}")
    print(f"  Expected: []")
    print(f"  [PASS] PASS" if len(result2['missing']) == 0 else "  [FAIL] FAIL")
    
    # Test 1C: Check completeness
    print("\nTest 1C: Check lead completeness")
    complete1 = check_lead_completeness(lead1)
    complete2 = check_lead_completeness(lead2)
    
    print(f"  Lead1 complete: {complete1} (expected: False)")
    print(f"  Lead2 complete: {complete2} (expected: True)")
    print(f"  [PASS] PASS" if (complete1 == False and complete2 == True) else "  [FAIL] FAIL")
    
    # Test 1D: Format message
    print("\nTest 1D: Format missing message")
    msg1 = format_missing_message(result1)
    msg2 = format_missing_message(result2)
    
    print(f"  Lead1 message: {msg1}")
    print(f"  Lead2 message: {msg2}")
    print(f"  [PASS] PASS" if (msg1 is not None and msg2 is None) else "  [FAIL] FAIL")


def test_reply_parsing():
    """Test reply message parsing"""
    print("\n" + "="*70)
    print("TEST 2: Reply Message Parsing")
    print("="*70)
    
    bot = MissingDataBot("test_token", "test_chat_id")
    
    # Test 2A: Format "phone: 555-1234\nreferral: John's Referral"
    print("\nTest 2A: Format 'phone: XXX\\nreferral: YYY'")
    reply1 = "phone: 555-1234\nreferral: John's Referral"
    parsed1 = bot.parse_reply_message(reply1)
    print(f"  Reply: {reply1}")
    print(f"  Parsed phone: {parsed1['phone']}")
    print(f"  Parsed referral: {parsed1['referral_source']}")
    print(f"  [PASS] PASS" if (parsed1['phone'] == "555-1234" and parsed1['referral_source'] == "John's Referral") else "  [FAIL] FAIL")
    
    # Test 2B: Format "555-1234, John's Referral"
    print("\nTest 2B: Format 'XXX, YYY'")
    reply2 = "555-1234, John's Referral"
    parsed2 = bot.parse_reply_message(reply2)
    print(f"  Reply: {reply2}")
    print(f"  Parsed phone: {parsed2['phone']}")
    print(f"  Parsed referral: {parsed2['referral_source']}")
    print(f"  [PASS] PASS" if parsed2['phone'] == "555-1234" else "  [FAIL] FAIL")
    
    # Test 2C: Format with parentheses
    print("\nTest 2C: Format '(555) 123-4567'")
    reply3 = "phone: (555) 123-4567\nreferral_source: Marketing"
    parsed3 = bot.parse_reply_message(reply3)
    print(f"  Reply: {reply3}")
    print(f"  Parsed phone: {parsed3['phone']}")
    print(f"  [PASS] PASS" if parsed3['phone'] == "(555) 123-4567" else "  [FAIL] FAIL")
    
    # Test 2D: Format with complex referral
    print("\nTest 2D: Complex referral source")
    reply4 = "555.9876, Referred by Sarah Mitchell from ABC Company"
    parsed4 = bot.parse_reply_message(reply4)
    print(f"  Reply: {reply4}")
    print(f"  Parsed phone: {parsed4['phone']}")
    print(f"  Parsed referral: {parsed4['referral_source']}")
    print(f"  [PASS] PASS" if parsed4['phone'] is not None else "  [FAIL] FAIL")


def test_database_operations():
    """Test database operations"""
    print("\n" + "="*70)
    print("TEST 3: Database Operations")
    print("="*70)
    
    bot = MissingDataBot("test_token", "test_chat_id")
    
    # Test 3A: Insert and update test lead
    print("\nTest 3A: Insert test lead")
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        
        # Insert test lead
        cursor.execute('''
            INSERT INTO leads (
                name, email, source, status
            ) VALUES (?, ?, ?, ?)
        ''', (
            "Test Lead",
            "test@example.com",
            "test",
            "new"
        ))
        
        conn.commit()
        test_lead_id = cursor.lastrowid
        conn.close()
        
        print(f"  Inserted test lead ID: {test_lead_id}")
        print(f"  [PASS] PASS")
    except Exception as e:
        print(f"  [FAIL] FAIL: {e}")
        return
    
    # Test 3B: Update lead with phone
    print("\nTest 3B: Update lead with phone number")
    if bot.update_lead_from_telegram(test_lead_id, phone="555-9999"):
        # Verify update
        try:
            conn = sqlite3.connect(DB_PATH)
            cursor = conn.cursor()
            cursor.execute("SELECT phone FROM leads WHERE id = ?", (test_lead_id,))
            result = cursor.fetchone()
            conn.close()
            
            phone = result[0] if result else None
            print(f"  Updated phone: {phone}")
            print(f"  [PASS] PASS" if phone == "555-9999" else "  [FAIL] FAIL")
        except Exception as e:
            print(f"  [FAIL] FAIL: {e}")
    else:
        print(f"  [FAIL] FAIL: Update failed")
    
    # Test 3C: Update lead with referral source
    print("\nTest 3C: Update lead with referral source")
    if bot.update_lead_from_telegram(test_lead_id, referral_source="Marketing Campaign"):
        # Verify update
        try:
            conn = sqlite3.connect(DB_PATH)
            cursor = conn.cursor()
            cursor.execute("SELECT notes FROM leads WHERE id = ?", (test_lead_id,))
            result = cursor.fetchone()
            conn.close()
            
            notes = result[0] if result else None
            print(f"  Updated notes: {notes}")
            print(f"  [PASS] PASS" if notes and "Referral" in notes else "  [FAIL] FAIL")
        except Exception as e:
            print(f"  [FAIL] FAIL: {e}")
    else:
        print(f"  [FAIL] FAIL: Update failed")
    
    # Test 3D: Clean up test lead
    print("\nTest 3D: Clean up test data")
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute("DELETE FROM leads WHERE id = ?", (test_lead_id,))
        conn.commit()
        conn.close()
        print(f"  [PASS] PASS: Test lead deleted")
    except Exception as e:
        print(f"  [FAIL] FAIL: {e}")


def test_end_to_end():
    """Test complete workflow"""
    print("\n" + "="*70)
    print("TEST 4: End-to-End Workflow")
    print("="*70)
    
    print("\nTest 4A: Simulate incomplete lead")
    incomplete_lead = {
        'id': 201,
        'name': 'Alex Johnson',
        'email': 'alex@example.com',
        'phone': None,
        'referral_source': None,
        'property_address': None,
    }
    
    # Check if incomplete
    if not check_lead_completeness(incomplete_lead):
        print(f"  [PASS] Lead detected as incomplete")
        
        # Get missing fields
        missing = identify_missing_fields(incomplete_lead)
        print(f"  Missing: {missing['missing']}")
        
        # Format message
        msg = format_missing_message(missing)
        print(f"  Message: {msg}")
        print(f"  [PASS] PASS")
    else:
        print(f"  [FAIL] FAIL: Lead should be incomplete")
    
    print("\nTest 4B: Simulate Aryeh's reply")
    reply = "555-2468, Referred by David from Marketing"
    
    bot = MissingDataBot("test_token", "test_chat_id")
    parsed = bot.parse_reply_message(reply)
    
    print(f"  Reply from Aryeh: {reply}")
    print(f"  Parsed phone: {parsed['phone']}")
    print(f"  Parsed referral: {parsed['referral_source']}")
    
    if parsed['phone'] and parsed['referral_source']:
        print(f"  [PASS] PASS: Successfully parsed reply")
    else:
        print(f"  [FAIL] FAIL: Could not parse reply")


def print_summary():
    """Print test summary"""
    print("\n" + "="*70)
    print("TEST SUMMARY")
    print("="*70)
    print("""
The missing data workflow includes:

1. MISSING DATA DETECTOR
   - Identifies incomplete lead records
   - Returns list of missing required fields
   - Checks: name, email, phone, referral_source, property_address

2. MISSING DATA BOT
   - Sends formatted requests to Aryeh via Telegram
   - Listens for replies
   - Parses phone and referral source from replies
   - Updates database with new information

3. EMAIL PARSER INTEGRATION
   - Calls missing_data_detector after inserting lead
   - Queues missing data request if needed
   - Allows email parsing to continue asynchronously

4. DATABASE UPDATES
   - update_lead_from_telegram() function
   - Adds phone and referral_source to lead record
   - Updates timestamp on changes

WORKFLOW FLOW:
  Email received
    |
  Lead extracted and inserted to DB
    |
  Missing data detector checks fields
    |
  If missing required fields:
    - Queue request message
    - Bot sends to Aryeh: "MISSING FOR [Name]: phone, referral_source"
    |
  Aryeh replies: "555-1234, John's Referral"
    |
  Bot parses reply
    |
  Database updated with new fields
    |
  Confirmation sent: "[PASS] Updated [Name]"
    """)


if __name__ == "__main__":
    print("\n" + "="*70)
    print("MISSING DATA REQUEST WORKFLOW - TEST SUITE")
    print("="*70)
    
    try:
        test_missing_data_detector()
        test_reply_parsing()
        test_database_operations()
        test_end_to_end()
        print_summary()
        
        print("\n" + "="*70)
        print("ALL TESTS COMPLETED")
        print("="*70 + "\n")
        
    except Exception as e:
        print(f"\nERROR: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
