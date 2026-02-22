#!/usr/bin/env python3
"""
Email to CRM Parser
- Searches Outlook for lead emails
- Extracts lead data (name, email, phone, loan amount, property address)
- Auto-inserts into CRM database
"""

import urllib.request
import urllib.error
import json
import sqlite3
import re
import sys
import ssl
from pathlib import Path
from datetime import datetime, timedelta

DB_PATH = Path(__file__).parent / 'crm_data.db'
MATON_API_KEY = "Bfb8xuZmZ4vpiswuh5PEJbS7GEyGyjTiUkdzZfzq7PUSFJiEE3gOW2Cb97TtY6WdPocXuMcMYN2xbhrfuJAWLP1oU3wAUnTj9dE"

ssl_context = ssl.create_default_context()
ssl_context.check_hostname = False
ssl_context.verify_mode = ssl.CERT_NONE

def search_outlook_emails(query="subject:lead OR subject:inquiry", max_results=10):
    """Search Outlook for emails matching the query."""
    try:
        print(f"Searching Outlook for: {query}")
        
        # API Gateway endpoint for Outlook mail search
        url = f"https://gateway.maton.ai/outlook/v1.0/me/messages?$search=\"{query}\"&$top={max_results}"
        
        req = urllib.request.Request(url)
        req.add_header('Authorization', f'Bearer {MATON_API_KEY}')
        
        response = urllib.request.urlopen(req, context=ssl_context)
        result = json.loads(response.read())
        
        messages = result.get('value', [])
        print(f"Found {len(messages)} messages")
        return messages
        
    except Exception as e:
        print(f"Error searching Outlook: {e}")
        return []

def get_email_body(message_id):
    """Get full email body and metadata."""
    try:
        url = f"https://gateway.maton.ai/outlook/v1.0/me/messages/{message_id}"
        
        req = urllib.request.Request(url)
        req.add_header('Authorization', f'Bearer {MATON_API_KEY}')
        
        response = urllib.request.urlopen(req, context=ssl_context)
        message = json.loads(response.read())
        return message
        
    except Exception as e:
        print(f"Error fetching email: {e}")
        return None

def extract_lead_data(email_body):
    """Extract lead information from email body."""
    
    data = {
        'name': None,
        'email': None,
        'phone': None,
        'loan_amount': None,
        'property_address': None,
        'property_city': None,
        'property_state': None,
        'source': 'Email',
    }
    
    body = email_body.lower()
    
    # Extract email from message
    email_match = re.search(r'[\w\.-]+@[\w\.-]+\.\w+', email_body)
    if email_match:
        data['email'] = email_match.group()
    
    # Extract phone number
    phone_match = re.search(r'(\d{3}[-.\s]?\d{3}[-.\s]?\d{4})', email_body)
    if phone_match:
        data['phone'] = phone_match.group(1)
    
    # Extract loan amount (look for $XXX,XXX or $XXX000)
    loan_match = re.search(r'\$[\d,]+(?:\.\d{2})?', email_body)
    if loan_match:
        amount_str = loan_match.group().replace('$', '').replace(',', '')
        try:
            data['loan_amount'] = int(float(amount_str))
        except:
            pass
    
    # Extract name (first line often contains sender info or "Hi [Name]")
    name_match = re.search(r'(?:from|re:|subject:.*?\b([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)\b)', email_body, re.IGNORECASE)
    if name_match:
        data['name'] = name_match.group(1)
    
    # Extract property address (look for patterns like "123 Main St" or "street address")
    address_match = re.search(r'(\d+\s+[A-Z][a-z\s]+(?:st|street|ave|avenue|blvd|boulevard|dr|drive|rd|road))', email_body, re.IGNORECASE)
    if address_match:
        data['property_address'] = address_match.group(1)
    
    # Extract city and state
    state_match = re.search(r'(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)', email_body, re.IGNORECASE)
    if state_match:
        data['property_state'] = state_match.group(1).upper()
    
    return data

def insert_lead_to_crm(lead_data):
    """Insert lead into CRM database."""
    try:
        # Only insert if we have at least a name or email
        if not (lead_data.get('name') or lead_data.get('email')):
            print("Skipping: No name or email found")
            return False
        
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        
        # Insert lead
        cursor.execute('''
            INSERT INTO leads (
                name, phone, email, source, status, 
                loan_amount, property_address, property_city, property_state
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', (
            lead_data['name'],
            lead_data['phone'],
            lead_data['email'],
            lead_data['source'],
            'new',
            lead_data['loan_amount'],
            lead_data['property_address'],
            lead_data['property_city'],
            lead_data['property_state']
        ))
        
        conn.commit()
        lead_id = cursor.lastrowid
        conn.close()
        
        print(f"✅ Lead inserted (ID: {lead_id}): {lead_data['name']} ({lead_data['email']})")
        return True
        
    except Exception as e:
        print(f"Error inserting lead: {e}")
        return False

def main():
    """Main parser function."""
    print("\n" + "="*60)
    print("EMAIL TO CRM PARSER - Outlook")
    print("="*60)
    
    # Search for lead emails from the last 7 days
    messages = search_outlook_emails(
        query="subject:lead OR subject:inquiry OR subject:mortgage",
        max_results=20
    )
    
    if not messages:
        print("No emails found")
        return
    
    parsed_count = 0
    inserted_count = 0
    
    for msg in messages:
        message_id = msg.get('id')
        subject = msg.get('subject', '[No Subject]')
        sender = msg.get('from', {}).get('emailAddress', {}).get('address', '[Unknown]')
        
        print(f"\nProcessing: {subject} (from {sender})")
        
        # Get full email body
        full_msg = get_email_body(message_id)
        if not full_msg:
            continue
        
        body_text = full_msg.get('bodyPreview', '') or full_msg.get('body', {}).get('content', '')
        
        # Extract lead data
        lead_data = extract_lead_data(body_text)
        lead_data['email'] = lead_data['email'] or sender  # Use sender if no email found
        parsed_count += 1
        
        print(f"  Extracted: {lead_data['name']} | {lead_data['phone']} | {lead_data['loan_amount']}")
        
        # Insert into CRM
        if insert_lead_to_crm(lead_data):
            inserted_count += 1
    
    print("\n" + "="*60)
    print(f"SUMMARY: Parsed {parsed_count}, Inserted {inserted_count}")
    print("="*60 + "\n")

if __name__ == "__main__":
    main()
