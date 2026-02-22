#!/usr/bin/env python3
"""
Email to CRM Parser - Gmail Version
- Searches Gmail for lead emails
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
import base64
from pathlib import Path
from datetime import datetime, timedelta

DB_PATH = Path(__file__).parent / 'crm_data.db'
MATON_API_KEY = "Bfb8xuZmZ4vpiswuh5PEJbS7GEyGyjTiUkdzZfzq7PUSFJiEE3gOW2Cb97TtY6WdPocXuMcMYN2xbhrfuJAWLP1oU3wAUnTj9dE"

ssl_context = ssl.create_default_context()
ssl_context.check_hostname = False
ssl_context.verify_mode = ssl.CERT_NONE

def search_gmail_emails(query="subject:lead OR subject:inquiry", max_results=10):
    """Search Gmail for emails matching the query."""
    try:
        print(f"Searching Gmail for: {query}")
        
        # API Gateway endpoint for Gmail search
        encoded_query = query.replace(' ', '%20').replace(':', '%3A')
        url = f"https://gateway.maton.ai/google-mail/gmail/v1/users/me/messages?q={encoded_query}&maxResults={max_results}"
        
        req = urllib.request.Request(url)
        req.add_header('Authorization', f'Bearer {MATON_API_KEY}')
        
        response = urllib.request.urlopen(req, context=ssl_context)
        result = json.loads(response.read())
        
        messages = result.get('messages', [])
        print(f"Found {len(messages)} messages")
        return messages
        
    except urllib.error.HTTPError as e:
        print(f"HTTP Error: {e.code}")
        print(e.read().decode())
        return []
    except Exception as e:
        print(f"Error searching Gmail: {e}")
        import traceback
        traceback.print_exc()
        return []

def get_gmail_message(message_id):
    """Get full Gmail message details."""
    try:
        url = f"https://gateway.maton.ai/google-mail/gmail/v1/users/me/messages/{message_id}"
        
        req = urllib.request.Request(url)
        req.add_header('Authorization', f'Bearer {MATON_API_KEY}')
        
        response = urllib.request.urlopen(req, context=ssl_context)
        message = json.loads(response.read())
        return message
        
    except Exception as e:
        print(f"Error fetching Gmail message: {e}")
        return None

def extract_nested_parts(part, depth=0):
    """Recursively extract text from nested message parts."""
    text = ""
    mime_type = part.get('mimeType', '')
    
    # Handle text/plain and text/html
    if mime_type in ['text/plain', 'text/html']:
        body_data = part.get('body', {}).get('data')
        if body_data:
            try:
                text += base64.urlsafe_b64decode(body_data + '==').decode('utf-8', errors='ignore')
            except:
                pass
    
    # Recursively handle nested parts (for forwarded messages)
    nested_parts = part.get('parts', [])
    if nested_parts:
        for nested_part in nested_parts:
            text += extract_nested_parts(nested_part, depth + 1)
    
    return text

def decode_gmail_body(message):
    """Extract and decode Gmail message body, including attachments and deeply nested forwarded messages."""
    try:
        payload = message.get('payload', {})
        parts = payload.get('parts', [])
        body_text = ""
        attachment_text = ""
        
        # If no parts, try main body
        if not parts:
            body_data = payload.get('body', {}).get('data')
            if body_data:
                try:
                    body_text = base64.urlsafe_b64decode(body_data + '==').decode('utf-8', errors='ignore')
                except:
                    pass
        else:
            # Process all parts recursively
            for part in parts:
                mime_type = part.get('mimeType', '')
                
                # Recursively extract from nested parts
                if part.get('parts'):
                    body_text += extract_nested_parts(part)
                
                # Handle text directly in this part
                elif mime_type in ['text/plain', 'text/html']:
                    body_data = part.get('body', {}).get('data')
                    if body_data:
                        try:
                            text = base64.urlsafe_b64decode(body_data + '==').decode('utf-8', errors='ignore')
                            body_text += text + "\n"
                        except:
                            pass
                
                # Handle nested forwarded messages (message/rfc822)
                elif mime_type == 'message/rfc822':
                    nested_body = part.get('body', {}).get('data')
                    if nested_body:
                        try:
                            nested_text = base64.urlsafe_b64decode(nested_body + '==').decode('utf-8', errors='ignore')
                            body_text += "\n--- FORWARDED MESSAGE ---\n" + nested_text + "\n"
                        except:
                            pass
                
                # Handle attachments
                elif mime_type.startswith('application/') or mime_type.startswith('image/'):
                    filename = part.get('filename', 'attachment')
                    if filename and (filename.lower().endswith('.txt') or 
                                   filename.lower().endswith('.pdf') or
                                   filename.lower().endswith('.doc') or
                                   filename.lower().endswith('.docx')):
                        attachment_text += f"\n[Attachment: {filename}]\n"
        
        # Combine body and attachment info
        full_text = body_text.strip() + attachment_text
        
        # If still empty, try to extract from subject or headers
        if not full_text.strip():
            subject = extract_header(message, 'Subject') or ''
            full_text = subject
        
        return full_text
    except Exception as e:
        print(f"Error decoding body: {e}")
        import traceback
        traceback.print_exc()
        return ""

def extract_header(message, header_name):
    """Extract a specific header from Gmail message."""
    headers = message.get('payload', {}).get('headers', [])
    for header in headers:
        if header.get('name').lower() == header_name.lower():
            return header.get('value')
    return None

def extract_lead_data(email_body, message):
    """Extract lead information from email body."""
    
    data = {
        'name': None,
        'email': None,
        'phone': None,
        'loan_amount': None,
        'property_address': None,
        'property_city': None,
        'property_state': None,
        'source': 'Gmail',
    }
    
    body_lower = email_body.lower()
    
    # Extract sender email
    from_header = extract_header(message, 'From')
    if from_header:
        email_match = re.search(r'[\w\.-]+@[\w\.-]+\.\w+', from_header)
        if email_match:
            data['email'] = email_match.group()
    
    # Extract phone number
    phone_match = re.search(r'(\d{3}[-.\s]?\d{3}[-.\s]?\d{4})', email_body)
    if phone_match:
        data['phone'] = phone_match.group(1)
    
    # Extract loan amount
    amount_match = re.search(r'[\d]+[\d,]*', email_body)
    if amount_match:
        try:
            data['loan_amount'] = int(amount_match.group().replace(',', ''))
        except:
            pass
    
    # Extract name from subject or body
    subject = extract_header(message, 'Subject') or ''
    combined = subject + ' ' + email_body
    
    name_patterns = [
        r'(?:from|name|contact|inquiry from|lead from)[\s:]+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)',
        r'Hi\s+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)',
        r'^([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)\s',
    ]
    
    for pattern in name_patterns:
        name_match = re.search(pattern, combined, re.IGNORECASE)
        if name_match:
            data['name'] = name_match.group(1)
            break
    
    # Extract property address
    address_match = re.search(r'(\d+\s+[A-Z][a-z\s]+(?:st|street|ave|avenue|blvd|boulevard|dr|drive|rd|road))', email_body, re.IGNORECASE)
    if address_match:
        data['property_address'] = address_match.group(1)
    
    # Extract state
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
        
        print(f"  OK - Lead inserted (ID: {lead_id}): {lead_data['name']} ({lead_data['email']})")
        return True
        
    except Exception as e:
        print(f"  ERROR inserting lead: {e}")
        return False

def main():
    """Main parser function."""
    print("\n" + "="*70)
    print("EMAIL TO CRM PARSER - Gmail")
    print("="*70)
    
    # Search for lead emails
    query = "subject:(lead OR inquiry OR mortgage OR preapproval)"
    messages = search_gmail_emails(query=query, max_results=20)
    
    if not messages:
        print("No emails found")
        return
    
    parsed_count = 0
    inserted_count = 0
    
    for msg in messages:
        message_id = msg.get('id')
        
        # Get full message
        full_msg = get_gmail_message(message_id)
        if not full_msg:
            continue
        
        subject = extract_header(full_msg, 'Subject') or '[No Subject]'
        from_addr = extract_header(full_msg, 'From') or '[Unknown]'
        
        print(f"\n[{parsed_count + 1}] {subject}")
        print(f"    From: {from_addr}")
        
        # Get body
        body_text = decode_gmail_body(full_msg)
        
        # Extract lead data
        lead_data = extract_lead_data(body_text, full_msg)
        parsed_count += 1
        
        print(f"    Name: {lead_data['name']} | Phone: {lead_data['phone']} | Amount: {lead_data['loan_amount']}")
        
        # Insert into CRM
        if insert_lead_to_crm(lead_data):
            inserted_count += 1
    
    print("\n" + "="*70)
    print(f"SUMMARY: Parsed {parsed_count}, Inserted {inserted_count}")
    print("="*70 + "\n")

if __name__ == "__main__":
    main()
