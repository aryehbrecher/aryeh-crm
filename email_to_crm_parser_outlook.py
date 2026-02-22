#!/usr/bin/env python3
"""
Email to CRM Parser - Outlook/Microsoft Graph Edition
Parses incoming pre-approval emails from Outlook and updates CRM database
"""

import json
import urllib.request
import urllib.error
import sqlite3
from pathlib import Path
from datetime import datetime
import ssl

# Allow self-signed certificates for testing
ssl._create_default_https_context = ssl._create_unverified_context

# Configuration
MATON_API_KEY = "Bfb8xuZmZ4vpiswuh5PEJbS7GEyGyjTiUkdzZfzq7PUSFJiEE3gOW2Cb97TtY6WdPocXuMcMYN2xbhrfuJAWLP1oU3wAUnTj9dE"
DB_PATH = Path(__file__).parent / 'crm_data.db'

def get_outlook_emails():
    """Fetch unread emails from Outlook via Microsoft Graph"""
    try:
        # Maton API endpoint for Outlook (simpler than direct Graph API)
        url = "https://api.maton.ai/v1/outlook/messages?limit=10&unread=true"
        
        headers = {
            'Authorization': f'Bearer {MATON_API_KEY}',
            'Content-Type': 'application/json'
        }
        
        req = urllib.request.Request(url, headers=headers)
        response = urllib.request.urlopen(req)
        data = json.loads(response.read())
        
        # Maton returns messages in 'data' key
        return data.get('data', []) if isinstance(data, dict) else data
    except urllib.error.HTTPError as e:
        print(f"HTTP Error: {e.code} - {e.reason}")
        return []
    except Exception as e:
        print(f"Error fetching Outlook emails: {e}")
        return []

def extract_lead_data(email_body):
    """Extract lead information from email body"""
    data = {
        'name': None,
        'email': None,
        'phone': None,
        'loan_amount': None,
        'property_address': None,
        'stage': 'pre-approval',  # Default to pre-approval
        'items_needed': None,
        'source': 'email'
    }
    
    lines = email_body.split('\n')
    for line in lines:
        if ':' in line:
            key, value = line.split(':', 1)
            key = key.strip().lower()
            value = value.strip()
            
            if 'name' in key or 'borrower' in key:
                data['name'] = value
            elif 'email' in key:
                data['email'] = value
            elif 'phone' in key:
                data['phone'] = value
            elif 'loan' in key or 'amount' in key:
                data['loan_amount'] = value
            elif 'property' in key or 'address' in key:
                data['property_address'] = value
            elif 'stage' in key or 'status' in key:
                data['stage'] = value
    
    return data

def insert_lead(lead_data):
    """Insert lead into CRM database"""
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        
        cursor.execute('''
            INSERT INTO leads 
            (name, email, phone, loan_amount, property_address, stage, items_needed, source)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ''', (
            lead_data['name'],
            lead_data['email'],
            lead_data['phone'],
            lead_data['loan_amount'],
            lead_data['property_address'],
            lead_data['stage'],
            lead_data['items_needed'],
            lead_data['source']
        ))
        
        conn.commit()
        conn.close()
        print(f"[OK] Inserted lead: {lead_data['name']}")
        return True
    except Exception as e:
        print(f"Error inserting lead: {e}")
        return False

def process_emails():
    """Main function to process Outlook emails"""
    print(f"[{datetime.now()}] Fetching Outlook emails...")
    
    emails = get_outlook_emails()
    print(f"Found {len(emails)} unread emails")
    
    processed = 0
    for email in emails:
        subject = email.get('subject', '')
        body = email.get('bodyPreview', '')
        
        # Look for pre-approval related emails
        if 'pre-approval' in subject.lower() or 'preapproval' in subject.lower():
            print(f"\n[PRE-APPROVAL] {subject}")
            
            lead_data = extract_lead_data(body)
            
            if lead_data['name']:
                if insert_lead(lead_data):
                    processed += 1
            else:
                print(f"[SKIP] No name found in email")
    
    print(f"\n[DONE] Processed {processed} emails")
    return processed

if __name__ == "__main__":
    process_emails()
